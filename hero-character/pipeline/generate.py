"""仕様書（spec/character.toml）から主人公をゼロから組み立て、VRM 1.0 で書き出す。

  blender -b --factory-startup --python-exit-code 1 -P pipeline/generate.py -- \
      --out export/hero_v001_base.vrm --texdir renders/v001

組み立ての流れ:
  1. 目標値（身長・頭身・目の高さ・股関節・肩幅）から骨格の位置を計算する
  2. 頭・体・服・髪の部品を数式で作る（genlib/）。ウェイトも部品の作りから決める
  3. 目・眉・口は絵（アトラス）を描き、顔の表面に貼る板にする。表情はシェイプキー
  4. MToon（トゥーン）材質、ヒューマノイド、表情、利用条件を設定して書き出す
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # type: ignore  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # type: ignore  # noqa: E402
from mathutils.bvhtree import BVHTree  # type: ignore  # noqa: E402

import blender_common as bc  # noqa: E402
from genlib import face as facelib  # noqa: E402
from genlib.character import HeadShape, build_body, build_layout  # noqa: E402
from genlib.hair import build_hair  # noqa: E402
from genlib.png import hex_rgb, write_png  # noqa: E402

HUMANOID = {  # VRM の名前: Blender のボーン名
    "hips": "Hips", "spine": "Spine", "chest": "Chest", "neck": "Neck", "head": "Head",
    "left_eye": "LeftEye", "right_eye": "RightEye",
    "left_shoulder": "LeftShoulder", "left_upper_arm": "LeftUpperArm", "left_lower_arm": "LeftLowerArm",
    "left_hand": "LeftHand", "right_shoulder": "RightShoulder", "right_upper_arm": "RightUpperArm",
    "right_lower_arm": "RightLowerArm", "right_hand": "RightHand",
    "left_upper_leg": "LeftUpperLeg", "left_lower_leg": "LeftLowerLeg", "left_foot": "LeftFoot",
    "left_toes": "LeftToes", "right_upper_leg": "RightUpperLeg", "right_lower_leg": "RightLowerLeg",
    "right_foot": "RightFoot", "right_toes": "RightToes",
}

COLOR_DEFAULTS = {
    "skin": "#ffe3cf", "hair": "#3b2a24", "eye": "#7a4a2a", "shirt": "#f7f6f0", "trim": "#3c8dd9",
    "shorts": "#33507a", "shoe": "#e04b3a", "sole": "#fbfbf7", "sock": "#fbfbf7",
}
# 影の色（ベース色に掛ける）。肌は赤み、服は青み寄りにするとアニメらしくなる
SHADE_MULT = {"skin": (0.96, 0.76, 0.72), "hair": (0.62, 0.56, 0.68)}
SHADE_DEFAULT = (0.80, 0.80, 0.90)
PALETTE_ORDER = ["skin", "hair", "shirt", "trim", "shorts", "shoe", "sole", "sock"]
PAL_N = 8     # パレットは 8×8 マス
PAL_CELL = 8  # 1 マス 8 画素


# ---------------------------------------------------------------------
# テクスチャ
# ---------------------------------------------------------------------
def palette_images(colors: dict, texdir: Path) -> tuple[Path, Path, dict]:
    img = np.zeros((PAL_N * PAL_CELL, PAL_N * PAL_CELL, 4))
    shade = np.zeros_like(img)
    uv = {}
    for k, name in enumerate(PALETTE_ORDER):
        r, c = divmod(k, PAL_N)
        base = hex_rgb(colors[name])
        mult = np.array(SHADE_MULT.get(name, SHADE_DEFAULT))
        sl = (slice(r * PAL_CELL, (r + 1) * PAL_CELL), slice(c * PAL_CELL, (c + 1) * PAL_CELL))
        img[sl[0], sl[1], :3] = base
        shade[sl[0], sl[1], :3] = np.clip(base * mult, 0, 1)
        uv[name] = ((c + 0.5) / PAL_N, 1.0 - (r + 0.5) / PAL_N)
    img[..., 3] = 1.0
    shade[..., 3] = 1.0
    p1, p2 = texdir / "tex_palette.png", texdir / "tex_palette_shade.png"
    write_png(p1, img)
    write_png(p2, shade)
    return p1, p2, uv


def load_image(path: Path, non_color: bool = False):
    img = bpy.data.images.load(str(path))
    img.pack()
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    return img


# ---------------------------------------------------------------------
# 骨格とメッシュ
# ---------------------------------------------------------------------
def make_armature(L: dict, eye_pos: dict):
    data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = data.edit_bones
    bones = dict(L["bones"])
    head_h, _, _ = bones["Head"]
    for side, pos in eye_pos.items():
        bones[f"{side}Eye"] = (pos, pos + np.array([0, -0.02, 0]), "Head")
    for name, (h, t, _) in bones.items():
        b = eb.new(name)
        b.head, b.tail = Vector(h), Vector(t)
        b.roll = 0.0
    for name, (_, _, parent) in bones.items():
        if parent:
            eb[name].parent = eb[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def make_mesh(part, arm, material, uv_fn):
    verts = part.array()
    me = bpy.data.meshes.new(part.name)
    me.from_pydata(verts.tolist(), [], [list(f) for f in part.faces])
    me.validate(clean_customdata=False)
    me.materials.append(material)
    uvl = me.uv_layers.new(name="UVMap")
    loop_v = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get("vertex_index", loop_v)
    uvs = uv_fn(loop_v)
    uvl.data.foreach_set("uv", uvs.astype(np.float32).ravel())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool))
    obj = bpy.data.objects.new(part.name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = arm
    groups = {}
    for i, w in enumerate(part.weights):
        for bone, val in w.items():
            g = groups.get(bone)
            if g is None:
                g = groups[bone] = obj.vertex_groups.new(name=bone)
            g.add([i], float(val), "REPLACE")
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def project_decals(head_part, plane: np.ndarray, offsets: np.ndarray) -> np.ndarray:
    """平面座標 (x, z) を正面から頭の表面へ投影し、法線方向に offsets[m] 浮かせる。"""
    verts = [Vector(v) for v in head_part.array()]
    tree = BVHTree.FromPolygons(verts, [list(f) for f in head_part.faces])
    out = np.empty((len(plane), 3))
    for i, (x, z) in enumerate(plane):
        hit, nrm, _, _ = tree.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
        if hit is None:
            hit, nrm, _, _ = tree.find_nearest(Vector((x, -1.0, z)))
        out[i] = np.array(hit) + np.array(nrm) * offsets[i]
    return out


LAYER_OFFSET = {"nose": 0.0006, "blush": 0.0008, "brow": 0.0010, "eye": 0.0012, "eye_closed": 0.0016,
                "eye_happy": 0.0016, "mouth": 0.0012}


def make_face(L, design, head_part, arm, material):
    order, faces, uv_cells, base, keys = facelib.all_states(L, design)
    offsets = []
    uv = []
    for (d, _), (cell, cuv) in zip(order, uv_cells, strict=True):
        n = len(cuv)
        offsets += [LAYER_OFFSET.get(d["name"], 0.0016)] * n
        u0, v0, u1, v1 = make_face.cell_uv[cell]
        uv.append(np.stack([u0 + cuv[:, 0] * (u1 - u0), v0 + cuv[:, 1] * (v1 - v0)], axis=1))
    offsets = np.array(offsets)
    uv = np.vstack(uv)
    from genlib.geom import Part
    part = Part("Face", "Face")
    part.add(project_decals(head_part, base, offsets), {"Head": 1.0})
    part.faces = faces
    obj = make_mesh(part, arm, material, lambda lv: uv[lv])
    obj.shape_key_add(name="Basis", from_mix=False)
    for name, plane in keys.items():
        sk = obj.shape_key_add(name=name, from_mix=False)
        sk.data.foreach_set("co", project_decals(head_part, plane, offsets).astype(np.float32).ravel())
    return obj


# ---------------------------------------------------------------------
# 材質（MToon）
# ---------------------------------------------------------------------
def mtoon(name: str, base_img, shade_img, outline: float, blend: bool = False, shift: float = -0.05,
          shade_factor=(1.0, 1.0, 1.0)):
    mat = bpy.data.materials.new(name)
    m1 = mat.vrm_addon_extension.mtoon1
    m1.enabled = True
    m1.pbr_metallic_roughness.base_color_texture.index.source = base_img
    mt = m1.extensions.vrmc_materials_mtoon
    if shade_img is not None:
        mt.shade_multiply_texture.index.source = shade_img
    mt.shade_color_factor = shade_factor
    mt.shading_toony_factor = 0.95
    mt.shading_shift_factor = shift
    if blend:
        m1.alpha_mode = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        mt.transparent_with_z_write = False
        mt.render_queue_offset_number = 1
        mt.outline_width_mode = "none"
    elif outline > 0:
        mt.outline_width_mode = "worldCoordinates"
        mt.outline_width_factor = outline
        mt.outline_color_factor = (0.22, 0.16, 0.15)
        mt.outline_lighting_mix_factor = 0.0
    return mat


# ---------------------------------------------------------------------
# VRM の設定
# ---------------------------------------------------------------------
def setup_vrm(arm, spec: dict, face_obj) -> None:
    ext = arm.data.vrm_addon_extension
    ext.spec_version = "1.0"
    v1 = ext.vrm1
    hb = v1.humanoid.human_bones
    for vrm_name, bone in HUMANOID.items():
        getattr(hb, vrm_name).node.bone_name = bone
    meta = v1.meta
    m = spec.get("meta", {})
    lic = spec.get("license", {})
    meta.vrm_name = str(m.get("display_name", m.get("id", "hero")))
    meta.version = str(m.get("version", ""))
    a = meta.authors.add()
    a.value = str(lic.get("author", "hero-character pipeline"))
    meta.avatar_permission = lic.get("avatar_permission", "onlyAuthor")
    meta.commercial_usage = lic.get("commercial_usage", "personalNonProfit")
    meta.credit_notation = lic.get("credit_notation", "required")
    meta.allow_redistribution = bool(lic.get("allow_redistribution", False))
    meta.modification = lic.get("modification", "prohibited")
    meta.allow_excessively_violent_usage = False
    meta.allow_excessively_sexual_usage = False
    meta.allow_political_or_religious_usage = False
    meta.allow_antisocial_or_hate_usage = False
    v1.look_at.type = "expression"

    preset = v1.expressions.preset
    for name in facelib.EXPRESSIONS:
        e = getattr(preset, name)
        b = e.morph_target_binds.add()
        b.node.mesh_object_name = face_obj.name
        b.index = name
        b.weight = 1.0
        blink, mouth = facelib.OVERRIDES.get(name, ("none", "none"))
        e.override_blink = blink
        e.override_mouth = mouth


# ---------------------------------------------------------------------
def main() -> None:
    p = bc.make_parser(__doc__)
    p.add_argument("--out", required=True, help="書き出す VRM のパス")
    p.add_argument("--texdir", required=True, help="テクスチャ画像の保存先（確認用にも残す）")
    p.add_argument("--report", help="生成結果 JSON の出力先")
    p.add_argument("--save-blend", help="確認用 .blend の保存先（任意）")
    args = p.parse_args(bc.script_argv())
    t0 = time.time()

    spec = bc.load_spec(args.spec)
    design = spec.get("design", {})
    colors = dict(COLOR_DEFAULTS)
    colors.update(design.get("colors", {}))
    texdir = bc.resolve(args.texdir)
    texdir.mkdir(parents=True, exist_ok=True)

    bc.reset_scene()
    addon = bc.ensure_vrm_addon()

    L = build_layout(spec)
    head = HeadShape(L, design.get("head"))
    parts = build_body(L, head)
    parts.append(build_hair(head, design.get("hair", {}).get("style", "boy_short")))
    head_part = next(p for p in parts if p.name == "Head")

    # 目のボーンは目の板の中心（顔の表面の少し内側）に置く
    lay = {d["name"]: d for d in facelib.decal_layout(L, design)}
    ec = lay["eye"]["c"]
    surf = project_decals(head_part, np.array([[ec[0], ec[1]], [-ec[0], ec[1]]]), np.array([-0.01, -0.01]))
    arm = make_armature(L, {"Left": surf[0], "Right": surf[1]})

    pal, pal_shade, pal_uv = palette_images(colors, texdir)
    atlas, cell_uv = facelib.draw_atlas({**design, "colors": colors})
    write_png(texdir / "tex_face.png", atlas)
    img_pal, img_shade = load_image(pal), load_image(pal_shade)
    img_face = load_image(texdir / "tex_face.png")
    outline = float(design.get("outline_m", 0.0022))
    mats = {
        "Body": mtoon("Body", img_pal, img_shade, outline),
        "Hair": mtoon("Hair", img_pal, img_shade, outline),
        # 顔の肌は影を弱くする（アニメ調の顔は斜めの影を嫌う）
        "Skin": mtoon("Skin", img_pal, img_shade, outline, shift=0.55),
        # 目や口の線は影の中でも同じ色に見えるよう、影色にも同じ絵を使う
        "Face": mtoon("Face", img_face, img_face, 0.0, blend=True, shift=0.55, shade_factor=(0.92, 0.9, 0.95)),
    }
    for part in parts:
        u, v = pal_uv[part.color]
        mat = mats["Skin"] if part.name in ("Head", "Ears") else mats[part.material]
        make_mesh(part, arm, mat, lambda lv, _u=u, _v=v: np.tile([_u, _v], (len(lv), 1)))
    make_face.cell_uv = cell_uv
    face_obj = make_face(L, design, head_part, arm, mats["Face"])
    setup_vrm(arm, spec, face_obj)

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

    tris = {pt.name: pt.tris() for pt in parts}
    face_tris = sum(len(p.vertices) - 2 for p in face_obj.data.polygons)
    report = {"output": str(out), "vrm_addon": addon, "blender": bpy.app.version_string,
              "tris_by_part": tris, "tris_total": sum(tris.values()) + face_tris,
              "layout": {k: round(float(v), 4) for k, v in L.items() if isinstance(v, (int, float))},
              "seconds": round(time.time() - t0, 2)}
    if args.report:
        bc.write_json(bc.resolve(args.report), report)
    print(f"[generate] OK -> {out.name} tris={report['tris_total']} ({report['seconds']}s)")


if __name__ == "__main__":
    main()
