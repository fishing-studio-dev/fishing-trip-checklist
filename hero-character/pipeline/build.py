"""VRoid 書き出し VRM を読み込み、仕様書の [adjust] を毎回ゼロから適用して VRM 1.0 で書き出す。

使い方（通常は pipeline/run.py から呼ばれる）:
  blender -b --factory-startup --python-exit-code 1 -P pipeline/build.py -- --out export/hero_v001.vrm
  python pipeline/build.py --out export/hero_v001.vrm        # PyPI の bpy を使う場合

調整の仕組み:
  1. ポーズモードでボーンにスケールを与える（頭=一様、脚・腕=長さ方向のみ）
  2. 各メッシュの頂点と「全シェイプキー（表情）」に同じ変形を numpy で焼き込む
     （Blender の「アーマチュアを適用」はシェイプキー付きメッシュで使えないため自前で行う）
  3. ポーズをレストポーズとして確定し、足裏が z=0 になるよう全体を平行移動
  4. 焼き込み結果が Blender の評価結果と一致することを検査してから書き出す
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # type: ignore  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # type: ignore  # noqa: E402

import blender_common as bc  # noqa: E402

TOL_BAKE = 1e-4  # 焼き込み検査の許容誤差 [m]


# ---------------------------------------------------------------------
# 線形ブレンドスキニング（Blender の Armature モディファイアと同じ計算）
# ---------------------------------------------------------------------
def skin_matrices(arm) -> dict[str, np.ndarray]:
    out = {}
    for pb in arm.pose.bones:
        if not pb.bone.use_deform:
            continue
        m = pb.matrix @ pb.bone.matrix_local.inverted()
        out[pb.name] = np.array(m, dtype=np.float64)
    return out


def weight_matrix(obj, bone_names: list[str]) -> np.ndarray:
    idx = {name: i for i, name in enumerate(bone_names)}
    gmap = {g.index: idx.get(g.name) for g in obj.vertex_groups}
    w = np.zeros((len(obj.data.vertices), len(bone_names)), dtype=np.float64)
    for v in obj.data.vertices:
        for g in v.groups:
            j = gmap.get(g.group)
            if j is not None:
                w[v.index, j] += g.weight
    return w


def lbs(co_obj: np.ndarray, obj, arm, mats: dict[str, np.ndarray], w: np.ndarray, names: list[str]) -> np.ndarray:
    """オブジェクト空間の座標 → 変形後のオブジェクト空間の座標。"""
    to_arm = np.array(arm.matrix_world.inverted() @ obj.matrix_world, dtype=np.float64)
    from_arm = np.linalg.inv(to_arm)
    n = co_obj.shape[0]
    h = np.hstack([co_obj, np.ones((n, 1))]) @ to_arm.T  # 4 列
    acc = np.zeros((n, 4))
    total = w.sum(axis=1)
    for j, name in enumerate(names):
        col = w[:, j]
        nz = col > 0
        if not nz.any():
            continue
        acc[nz] += col[nz, None] * (h[nz] @ mats[name].T)
    out = h.copy()
    moved = total > 1e-4
    out[moved] = acc[moved] / total[moved, None]
    out[:, 3] = 1.0
    return (out @ from_arm.T)[:, :3]


def get_co(collection, n: int) -> np.ndarray:
    a = np.empty(n * 3, dtype=np.float64)
    collection.foreach_get("co", a)
    return a.reshape(n, 3)


def set_co(collection, co: np.ndarray) -> None:
    collection.foreach_set("co", co.astype(np.float32).ravel())


def evaluated_co(obj) -> np.ndarray:
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    try:
        return get_co(me.vertices, len(me.vertices))
    finally:
        ev.to_mesh_clear()


def bake_pose_into_rest(arm, meshes: list) -> dict:
    """現在のポーズを、メッシュ（全シェイプキー含む）とレストポーズに焼き込む。"""
    bpy.context.view_layer.update()
    saved_mods = bc.set_non_armature_modifiers(meshes, False)
    mats = skin_matrices(arm)
    names = list(mats.keys())
    report = {}
    try:
        for obj in meshes:
            me = obj.data
            n = len(me.vertices)
            keys = me.shape_keys.key_blocks if me.shape_keys else []
            saved_vals = [(k.value, k.mute) for k in keys]
            for k in keys:
                k.value = 0.0
            obj.show_only_shape_key = False
            bpy.context.view_layer.update()

            w = weight_matrix(obj, names)
            if len(keys):
                basis_src = get_co(keys[0].data, n)
            else:
                basis_src = get_co(me.vertices, n)
            basis_def = lbs(basis_src, obj, arm, mats, w, names)

            # 検査: 自前の変形 == Blender の評価結果
            ev = evaluated_co(obj)
            if ev.shape != basis_def.shape:
                bc.fail(f"{obj.name}: 頂点数が評価結果と一致しません（他のモディファイアが頂点を増減?）")
            err = float(np.abs(ev - basis_def).max()) if n else 0.0
            if err > TOL_BAKE:
                bc.fail(f"{obj.name}: 焼き込み検査の誤差 {err:.6f} m（Preserve Volume 等が有効?）")

            for k in keys:
                set_co(k.data, lbs(get_co(k.data, n), obj, arm, mats, w, names))
            set_co(me.vertices, basis_def)
            me.update()
            for k, (v, mu) in zip(keys, saved_vals, strict=True):
                k.value, k.mute = v, mu
            report[obj.name] = {"verts": n, "shape_keys": len(keys), "check_err_m": err}

        bpy.context.view_layer.objects.active = arm
        for o in bpy.context.view_layer.objects:
            o.select_set(o == arm)
        bpy.ops.object.mode_set(mode="POSE")
        bpy.ops.pose.armature_apply(selected=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        bpy.context.view_layer.update()

        # 検査: ポーズ確定後、評価結果が焼き込んだ座標と一致する
        for obj in meshes:
            me = obj.data
            n = len(me.vertices)
            keys = me.shape_keys.key_blocks if me.shape_keys else []
            saved_vals = [k.value for k in keys]
            for k in keys:
                k.value = 0.0
            bpy.context.view_layer.update()
            base = get_co(keys[0].data, n) if len(keys) else get_co(me.vertices, n)
            err = float(np.abs(evaluated_co(obj) - base).max()) if n else 0.0
            for k, v in zip(keys, saved_vals, strict=True):
                k.value = v
            if err > TOL_BAKE:
                bc.fail(f"{obj.name}: レストポーズ確定後の検査誤差 {err:.6f} m")
            report[obj.name]["post_err_m"] = err
    finally:
        bc.set_non_armature_modifiers(meshes, saved_mods)
    return report


# ---------------------------------------------------------------------
# 調整
# ---------------------------------------------------------------------
def apply_adjustments(arm, hmap: dict[str, str], adj: dict) -> tuple[list[str], dict]:
    applied = []
    pose = arm.pose.bones
    inherit_backup = {}

    def no_inherit(hname: str):
        bn = hmap.get(hname)
        if bn:
            b = arm.data.bones[bn]
            inherit_backup.setdefault(bn, b.inherit_scale)
            b.inherit_scale = "NONE"

    def scale(hname: str, s):
        bn = hmap.get(hname)
        if not bn:
            bc.fail(f"ヒューマノイドボーン {hname} が割り当てられていません")
        cur = pose[bn].scale
        pose[bn].scale = Vector((cur.x * s[0], cur.y * s[1], cur.z * s[2]))

    hs = float(adj.get("height_scale", 1.0))
    if abs(hs - 1) > 1e-6:
        scale("hips", (hs, hs, hs))
        applied.append(f"height_scale={hs}")

    s = float(adj.get("head_scale", 1.0))
    if abs(s - 1) > 1e-6:
        scale("head", (s, s, s))
        applied.append(f"head_scale={s}")

    s = float(adj.get("leg_length_scale", 1.0))
    if abs(s - 1) > 1e-6:
        for side in ("left", "right"):
            scale(f"{side}_upper_leg", (1.0, s, 1.0))  # Y = ボーンの長さ方向
            no_inherit(f"{side}_foot")                 # 足首から先は形を保つ
        applied.append(f"leg_length_scale={s}")

    s = float(adj.get("arm_length_scale", 1.0))
    if abs(s - 1) > 1e-6:
        for side in ("left", "right"):
            scale(f"{side}_upper_arm", (1.0, s, 1.0))
            no_inherit(f"{side}_hand")
        applied.append(f"arm_length_scale={s}")

    return applied, inherit_backup


def restore_inherit(arm, backup: dict) -> None:
    for bn, v in backup.items():
        arm.data.bones[bn].inherit_scale = v


def floor_to_zero(arm, meshes: list) -> float:
    min_z = min(float(bc.mesh_rest_coords_world(o)[:, 2].min()) for o in meshes if len(o.data.vertices))
    dz = -min_z
    if abs(dz) < 1e-6:
        return 0.0
    off = np.array([0.0, 0.0, dz])
    for o in meshes:
        me = o.data
        n = len(me.vertices)
        if me.shape_keys:
            for k in me.shape_keys.key_blocks:
                set_co(k.data, get_co(k.data, n) + off)
        set_co(me.vertices, get_co(me.vertices, n) + off)
        me.update()
    # 注意: エディットボーンを 1 本ずつ動かすと、つながった親子の head/tail が連動して二重に動く。
    # Armature.transform() で全ボーンを一括で平行移動する。
    before = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones}
    arm.data.transform(Matrix.Translation((0.0, 0.0, dz)))
    bpy.context.view_layer.update()
    for b in arm.data.bones:
        h0, t0 = before[b.name]
        if abs((b.head_local - h0).z - dz) > 1e-5 or abs((b.tail_local - t0).z - dz) > 1e-5 \
                or abs((b.head_local - h0).x) > 1e-5 or abs((b.head_local - h0).y) > 1e-5:
            bc.fail(f"床合わせでボーン {b.name} の移動量が不正です")
    return dz


def verify_consistency(arm, meshes: list, expected_heads: dict, expected_co: dict, dz: float) -> None:
    """骨格とメッシュがずれずに確定したかを検査する（ずれたまま書き出すとアニメで崩れる）。"""
    off = Vector((0.0, 0.0, dz))
    worst_bone = max(((b.head_local - (expected_heads[b.name] + off)).length, b.name) for b in arm.data.bones)
    if worst_bone[0] > 1e-4:
        bc.fail(f"骨格の整合性検査に失敗: {worst_bone[1]} が {worst_bone[0] * 1000:.2f} mm ずれています")
    for o in meshes:
        err = float(np.abs(bc.mesh_rest_coords_world(o) - (expected_co[o.name] + np.array([0, 0, dz]))).max())
        if err > 1e-4:
            bc.fail(f"メッシュの整合性検査に失敗: {o.name} が {err * 1000:.2f} mm ずれています")


def main() -> None:
    p = bc.make_parser(__doc__)
    p.add_argument("--out", required=True, help="書き出す VRM のパス")
    p.add_argument("--report", help="ビルド結果 JSON の出力先")
    p.add_argument("--source", help="読み込む VRM（省略時は spec の [source] vrm）")
    p.add_argument("--save-blend", help="確認用 .blend の保存先（任意）")
    args = p.parse_args(bc.script_argv())
    t0 = time.time()

    spec = bc.load_spec(args.spec)
    src = bc.resolve(args.source or spec["source"]["vrm"])
    bc.reset_scene()
    addon = bc.ensure_vrm_addon()
    arm = bc.import_vrm(src)
    ver = bc.vrm_spec_version(arm)
    if ver != "1.0":
        bc.fail(f"VRM {ver} が読み込まれました。VRM 1.0 で書き出し直してください。")

    for o in [arm, *bc.skinned_meshes(arm)]:
        m = o.matrix_world
        if any(abs(m[i][j] - (1.0 if i == j else 0.0)) > 1e-6 for i in range(4) for j in range(4)):
            bc.fail(f"{o.name} のトランスフォームが未適用です（位置0・回転0・スケール1 を想定）")

    hmap = bc.humanoid_map(arm)
    meshes = bc.skinned_meshes(arm)
    applied, backup = apply_adjustments(arm, hmap, spec.get("adjust", {}))
    bpy.context.view_layer.update()
    # 整合性検査の基準: 調整ポーズでの各ボーンの付け根位置（アーマチュア空間）
    expected_heads = {pb.name: pb.head.copy() for pb in arm.pose.bones}
    bake = {}
    if applied:
        bake = bake_pose_into_rest(arm, meshes)
    restore_inherit(arm, backup)
    expected_co = {o.name: bc.mesh_rest_coords_world(o) for o in meshes}
    dz = floor_to_zero(arm, meshes)
    verify_consistency(arm, meshes, expected_heads, expected_co, dz)

    out = bc.resolve(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.view_layer.objects.active = arm
    for o in bpy.context.view_layer.objects:
        o.select_set(o == arm)
    res = bpy.ops.export_scene.vrm(filepath=str(out))
    if "FINISHED" not in res or not out.exists():
        bc.fail(f"VRM の書き出しに失敗: {res}")

    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(bc.resolve(args.save_blend)))

    report = {
        "source": str(src.relative_to(bc.PROJECT_ROOT)) if src.is_relative_to(bc.PROJECT_ROOT) else str(src),
        "output": str(out.relative_to(bc.PROJECT_ROOT)) if out.is_relative_to(bc.PROJECT_ROOT) else str(out),
        "vrm_addon": addon,
        "blender": bpy.app.version_string,
        "adjust_applied": applied,
        "floor_shift_m": round(dz, 6),
        "bake": bake,
        "seconds": round(time.time() - t0, 2),
    }
    if args.report:
        bc.write_json(bc.resolve(args.report), report)
    print(f"[build] OK -> {report['output']} ({report['seconds']}s) adjust={applied or 'none'}")


if __name__ == "__main__":
    main()
