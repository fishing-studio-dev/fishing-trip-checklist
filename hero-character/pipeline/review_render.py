"""書き出した VRM を読み直して「計測」と「固定カメラ描画」を行う。

出力（--outdir に書く）:
  metrics.json   … 身長・頭身・目の高さ・股関節・肩幅・左右対称・三角形数・材質・テクスチャ・表情など
  layout.json    … 各ビューの画素⇔ワールド座標の対応（レビューシート合成用）
  view_*.png     … 正面/側面/背面/3/4（正射影・透明背景）
  face_*.png     … 顔アップ（頭の高さで正規化した正射影）
  expr_*.png     … 表情プレビュー（顔正面）

使い方（通常は pipeline/run.py から呼ばれる）:
  blender -b --factory-startup --python-exit-code 1 -P pipeline/review_render.py -- \
      --vrm export/hero_v001.vrm --outdir renders/v001
"""

from __future__ import annotations

import math
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # type: ignore  # noqa: E402
import numpy as np  # noqa: E402

import blender_common as bc  # noqa: E402

BODY_VIEWS = {  # 名前: (方位角[度], 幅/高さ)
    "front": (0.0, 1.0),
    "side": (90.0, 0.625),
    "back": (180.0, 1.0),
    "three_quarter": (35.0, 1.0),
}
FACE_VIEWS = {"face_front": 0.0, "face_three_quarter": 35.0}
EXPRESSION_PREVIEWS = ["happy", "aa", "blink"]


# ---------------------------------------------------------------------
# 計測
# ---------------------------------------------------------------------
def measure(arm, spec: dict, vrm_path: Path) -> dict:
    mcfg = spec.get("measure", {})
    hair_pat = mcfg.get("hair_mesh_patterns", ["hair"])
    eye_pat = mcfg.get("eye_material_patterns", ["eyeiris", "eye"])
    eye_ex = mcfg.get("eye_material_exclude", [])
    hmap = bc.humanoid_map(arm)
    if "head" not in hmap:
        bc.fail("ヒューマノイドの head ボーンが見つかりません")
    head_bone = hmap["head"]
    meshes = bc.skinned_meshes(arm)

    all_z_min, all_z_max = math.inf, -math.inf
    head_pts = []
    for o in meshes:
        co = bc.mesh_rest_coords_world(o)
        if not len(co):
            continue
        all_z_min = min(all_z_min, float(co[:, 2].min()))
        all_z_max = max(all_z_max, float(co[:, 2].max()))
        if bc.matches(o.name, hair_pat):
            continue
        dom = bc.dominant_groups(o)
        mask = np.array([d == head_bone for d in dom], dtype=bool)
        if mask.any():
            head_pts.append(co[mask])
    if not head_pts:
        bc.fail("頭ボーンに主に追従する頂点が見つかりません（ウェイトを確認）")
    hp = np.vstack(head_pts)
    head_top = float(hp[:, 2].max())
    head_bone_pos = bc.bone_head_world(arm, head_bone)
    width = all_z_max - all_z_min
    mid = hp[(np.abs(hp[:, 0]) < 0.02 * width) & (hp[:, 1] < head_bone_pos.y)]
    chin = float((mid if len(mid) else hp)[:, 2].min())
    head_h = head_top - chin
    floor = all_z_min
    body_h = head_top - floor

    # 目: ヒューマノイドの目ボーン → なければ目のマテリアルの頂点
    eye_source, eye_l, eye_r = None, None, None
    if "left_eye" in hmap and "right_eye" in hmap:
        eye_l = np.array(bc.bone_head_world(arm, hmap["left_eye"]))
        eye_r = np.array(bc.bone_head_world(arm, hmap["right_eye"]))
        eye_source = "humanoid eye bones"
    else:
        for pat in eye_pat:
            pts = []
            for o in meshes:
                mask = bc.material_vertex_mask(o, [pat], eye_ex)
                if mask.any():
                    pts.append(bc.mesh_rest_coords_world(o)[mask])
            if pts:
                pts = np.vstack(pts)
                left, right = pts[pts[:, 0] > 0], pts[pts[:, 0] < 0]
                if len(left) and len(right):
                    eye_l, eye_r = left.mean(axis=0), right.mean(axis=0)
                    eye_source = f"material '{pat}'"
                    break
    eye_z = float((eye_l[2] + eye_r[2]) / 2) if eye_source else None

    def hpos(name):
        return np.array(bc.bone_head_world(arm, hmap[name])) if name in hmap else None

    ul, ur = hpos("left_upper_leg"), hpos("right_upper_leg")
    al, ar = hpos("left_upper_arm"), hpos("right_upper_arm")
    hip_z = float((ul[2] + ur[2]) / 2) if ul is not None and ur is not None else None
    shoulder_w = float(np.linalg.norm(al - ar)) if al is not None and ar is not None else None

    sym = []
    for base in bc.LR_PAIRS:
        lp, rp = hpos(f"left_{base}"), hpos(f"right_{base}")
        if lp is not None and rp is not None:
            sym.append((base, float(np.linalg.norm(lp - rp * np.array([-1, 1, 1])) * 1000)))
    sym_worst = max(sym, key=lambda t: t[1]) if sym else (None, 0.0)

    # 予算
    tris = {o.name: bc.triangles(o) for o in meshes}
    used_mats = sorted({m.name for o in meshes for m in o.data.materials if m})
    textures = sorted(
        {(img.name, int(img.size[0]), int(img.size[1])) for img in bpy.data.images if img.size[0] > 0},
        key=lambda t: -max(t[1], t[2]),
    )
    shape_keys = sum(len(o.data.shape_keys.key_blocks) - 1 for o in meshes if o.data.shape_keys)

    ex = arm.data.vrm_addon_extension.vrm1.expressions
    expressions = {}
    for name in [n for n in dir(ex.preset) if not n.startswith("_")]:
        e = getattr(ex.preset, name, None)
        if e is None or not hasattr(e, "morph_target_binds"):
            continue
        n = len(e.morph_target_binds) + len(e.material_color_binds) + len(e.texture_transform_binds)
        expressions[name] = n
    custom = [c.custom_name for c in ex.custom]

    points = {
        "head_top": [0.0, 0.0, head_top],
        "chin": [0.0, 0.0, chin],
        "floor": [0.0, 0.0, floor],
        "top_with_hair": [0.0, 0.0, all_z_max],
    }
    if eye_source:
        points["eye_left"] = bc.to_list(eye_l)
        points["eye_right"] = bc.to_list(eye_r)
    for part in spec.get("parts", []):
        b = part.get("bone")
        if b == "eyes" and eye_source:
            points[f"part_{part['id']}"] = bc.to_list((eye_l + eye_r) / 2)
        elif b in hmap:
            bone = arm.data.bones[hmap[b]]
            mid_pt = (bone.head_local + bone.tail_local) / 2
            points[f"part_{part['id']}"] = bc.to_list(arm.matrix_world @ mid_pt)

    m = {
        "height_m": round(body_h, 4),
        "height_with_hair_m": round(all_z_max - floor, 4),
        "head_height_m": round(head_h, 4),
        "head_count": round(body_h / head_h, 3),
        "eye_center": round((eye_z - chin) / head_h, 3) if eye_z is not None else None,
        "hip_joint": round((hip_z - floor) / body_h, 3) if hip_z is not None else None,
        "shoulder_width_heads": round(shoulder_w / head_h, 3) if shoulder_w else None,
        "symmetry_mm": round(sym_worst[1], 2),
        "symmetry_worst_pair": sym_worst[0],
        "floor_z_m": round(floor, 5),
        "tris_total": int(sum(tris.values())),
        "tris_by_mesh": tris,
        "materials": len(used_mats),
        "material_names": used_mats,
        "texture_max_px": max([max(t[1], t[2]) for t in textures], default=0),
        "textures": [{"name": t[0], "w": t[1], "h": t[2]} for t in textures],
        "bones": len(arm.data.bones),
        "shape_keys": shape_keys,
        "expressions_bound": {k: v for k, v in expressions.items() if v > 0},
        "expressions_custom": custom,
        "file_mb": round(os.path.getsize(vrm_path) / 1e6, 2),
        "vrm_spec_version": bc.vrm_spec_version(arm),
        "eye_source": eye_source,
        "_internal": {
            "hip_z": hip_z, "foot_z": float(hpos("left_foot")[2]) if hpos("left_foot") is not None else None,
            "head_bone_z": float(head_bone_pos.z), "body_h": body_h, "head_h": head_h,
        },
        "points": points,
    }
    return m


# ---------------------------------------------------------------------
# 描画
# ---------------------------------------------------------------------
def setup_render(spec: dict) -> None:
    sc = bpy.context.scene
    rv = spec.get("review", {})
    sc.render.engine = rv.get("engine", "BLENDER_WORKBENCH")
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_percentage = 100
    if sc.render.engine == "BLENDER_WORKBENCH":
        sh = sc.display.shading
        sh.light = "STUDIO"
        sh.color_type = "TEXTURE"
        sh.show_object_outline = True
        sh.object_outline_color = (0.1, 0.1, 0.1)
    elif sc.render.engine == "CYCLES":
        sc.cycles.samples = 16
        sc.cycles.device = "CPU"
    if sc.world is None:
        sc.world = bpy.data.worlds.new("ReviewWorld")
    sc.world.color = (0.8, 0.8, 0.8)


def ortho_camera(name: str, azimuth_deg: float, center_z: float, ortho_scale: float):
    cam = bpy.data.cameras.new(name)
    cam.type = "ORTHO"
    cam.ortho_scale = ortho_scale
    cam.sensor_fit = "VERTICAL"
    cam.clip_start, cam.clip_end = 0.01, 100.0
    obj = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(obj)
    a = math.radians(azimuth_deg)
    d = 10.0
    obj.location = (d * math.sin(a), -d * math.cos(a), center_z)
    obj.rotation_euler = (math.pi / 2, 0.0, a)
    right = [math.cos(a), math.sin(a), 0.0]  # 画像の右方向（ワールド）
    return obj, right


def render(cam, path: Path, w: int, h: int) -> None:
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def set_expression(arm, name: str | None) -> None:
    ex = arm.data.vrm_addon_extension.vrm1.expressions
    for n in [n for n in dir(ex.preset) if not n.startswith("_")]:
        e = getattr(ex.preset, n, None)
        if e is not None and hasattr(e, "preview"):
            e.preview = 1.0 if n == name else 0.0
    bpy.context.view_layer.update()


def main() -> None:
    p = bc.make_parser(__doc__)
    p.add_argument("--vrm", required=True)
    p.add_argument("--outdir", required=True)
    p.add_argument("--no-render", action="store_true", help="計測だけ行う")
    args = p.parse_args(bc.script_argv())
    t0 = time.time()

    spec = bc.load_spec(args.spec)
    outdir = bc.resolve(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    vrm = bc.resolve(args.vrm)

    bc.reset_scene()
    bc.ensure_vrm_addon()
    arm = bc.import_vrm(vrm)
    metrics = measure(arm, spec, vrm)
    bc.write_json(outdir / "metrics.json", metrics)
    print(f"[review] metrics: height={metrics['height_m']} head_count={metrics['head_count']} "
          f"eye_center={metrics['eye_center']} tris={metrics['tris_total']}")
    if args.no_render:
        return

    rv = spec.get("review", {})
    H = int(rv.get("view_height_px", 1024))
    frame_h = float(rv.get("frame_height_m", 1.75))
    face_px = int(rv.get("face_px", 640))
    face_frame = float(rv.get("face_frame_heads", 1.6)) * metrics["head_height_m"]
    head_center_z = (metrics["points"]["head_top"][2] + metrics["points"]["chin"][2]) / 2

    setup_render(spec)
    set_expression(arm, None)
    layout = {"views": {}, "engine": bpy.context.scene.render.engine}
    body_cz = metrics["floor_z_m"] + frame_h / 2 - 0.02
    for name, (az, aspect) in BODY_VIEWS.items():
        w = int(round(H * aspect))
        cam, right = ortho_camera(f"cam_{name}", az, body_cz, frame_h)
        f = outdir / f"view_{name}.png"
        render(cam, f, w, H)
        layout["views"][name] = {"file": f.name, "w": w, "h": H, "center_z": body_cz,
                                 "m_per_px": frame_h / H, "right": right, "kind": "body"}
    for name, az in FACE_VIEWS.items():
        cam, right = ortho_camera(f"cam_{name}", az, head_center_z, face_frame)
        f = outdir / f"{name}.png"
        render(cam, f, face_px, face_px)
        layout["views"][name] = {"file": f.name, "w": face_px, "h": face_px, "center_z": head_center_z,
                                 "m_per_px": face_frame / face_px, "right": right, "kind": "face"}
    cam, right = ortho_camera("cam_expr", 0.0, head_center_z, face_frame)
    small = max(256, face_px // 2)
    for e in EXPRESSION_PREVIEWS:
        if e not in metrics["expressions_bound"]:
            continue
        set_expression(arm, e)
        f = outdir / f"expr_{e}.png"
        render(cam, f, small, small)
        layout["views"][f"expr_{e}"] = {"file": f.name, "w": small, "h": small, "center_z": head_center_z,
                                        "m_per_px": face_frame / small, "right": right, "kind": "expr"}
    set_expression(arm, None)
    layout["seconds"] = round(time.time() - t0, 2)
    bc.write_json(outdir / "layout.json", layout)
    print(f"[review] OK -> {outdir} ({layout['seconds']}s)")


if __name__ == "__main__":
    main()
