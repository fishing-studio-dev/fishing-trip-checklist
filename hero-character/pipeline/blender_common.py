"""Blender 内で動くスクリプトの共通処理。

Blender 本体（blender.exe -b -P script.py -- 引数）でも、
PyPI の bpy モジュール（python script.py 引数）でも動くように書いている。
標準ライブラリ＋Blender 同梱モジュール（bpy, mathutils, numpy）だけを使う。
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tomllib
from pathlib import Path

import bpy  # type: ignore
import numpy as np
from mathutils import Vector  # type: ignore

PROJECT_ROOT = Path(__file__).resolve().parent.parent

# VRM ヒューマノイドの左右ペア（左右対称チェック用）
LR_PAIRS = [
    "shoulder", "upper_arm", "lower_arm", "hand",
    "upper_leg", "lower_leg", "foot", "toes", "eye",
]


# ---------------------------------------------------------------------
# 引数・設定
# ---------------------------------------------------------------------
def script_argv() -> list[str]:
    """blender -P のときは "--" 以降、python 直接実行のときは argv[1:]。"""
    if "--" in sys.argv:
        return sys.argv[sys.argv.index("--") + 1:]
    return sys.argv[1:]


def make_parser(description: str) -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description=description)
    p.add_argument("--spec", default=str(PROJECT_ROOT / "spec" / "character.toml"))
    return p


def load_spec(path: str | Path) -> dict:
    with open(path, "rb") as f:
        return tomllib.load(f)


def resolve(path: str | Path) -> Path:
    p = Path(path)
    return p if p.is_absolute() else (PROJECT_ROOT / p)


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def fail(msg: str) -> None:
    print(f"[ERROR] {msg}", file=sys.stderr)
    sys.exit(1)


# ---------------------------------------------------------------------
# シーンと VRM アドオン
# ---------------------------------------------------------------------
def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _vrm_ops_available() -> bool:
    try:
        bpy.ops.import_scene.vrm.get_rna_type()
        bpy.ops.export_scene.vrm.get_rna_type()
        return True
    except Exception:
        return False


def ensure_vrm_addon() -> str:
    """VRM Add-on for Blender を有効化する。

    探す順番:
      1. 環境変数 VRM_ADDON_DIR（io_scene_vrm フォルダの親ディレクトリ）
      2. プロジェクトの tools/vendor（`uv pip install --target tools/vendor bpy-vrm-format`）
      3. すでに import 可能な io_scene_vrm（pip の bpy-vrm-format など）
      4. Blender の拡張機能として入れたもの（bl_ext.*.vrm）
    """
    import addon_utils  # type: ignore

    for d in [os.environ.get("VRM_ADDON_DIR"), str(PROJECT_ROOT / "tools" / "vendor")]:
        if d and (Path(d) / "io_scene_vrm").is_dir() and d not in sys.path:
            sys.path.insert(0, d)

    candidates = ["io_scene_vrm"]
    try:
        for mod in addon_utils.modules(refresh=True):
            name = mod.__name__
            if name.startswith("bl_ext.") and name.endswith(".vrm"):
                candidates.append(name)
    except Exception:
        pass

    errors = []
    for name in candidates:
        try:
            addon_utils.enable(name, default_set=True, handle_error=None)
            if _vrm_ops_available():
                return name
        except Exception as e:  # noqa: BLE001
            errors.append(f"{name}: {e}")
    fail(
        "VRM Add-on が見つかりません。README の「VRM Add-on の配置」を参照し、\n"
        "  uv pip install --target tools/vendor --no-deps bpy-vrm-format==4.10.5\n"
        "を実行するか、環境変数 VRM_ADDON_DIR を設定してください。\n  " + "\n  ".join(errors)
    )
    return ""


def import_vrm(path: Path):
    if not path.exists():
        fail(f"VRM ファイルがありません: {path}")
    res = bpy.ops.import_scene.vrm(filepath=str(path))
    if "FINISHED" not in res:
        fail(f"VRM の読み込みに失敗: {path} ({res})")
    arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    if len(arms) != 1:
        fail(f"アーマチュアが {len(arms)} 個あります（1 個を想定）")
    return arms[0]


def vrm_spec_version(arm) -> str:
    return str(arm.data.vrm_addon_extension.spec_version)


# ---------------------------------------------------------------------
# ヒューマノイド
# ---------------------------------------------------------------------
def humanoid_map(arm) -> dict[str, str]:
    """VRM 1.0 のヒューマノイド名（snake_case）→ Blender のボーン名。"""
    hb = arm.data.vrm_addon_extension.vrm1.humanoid.human_bones
    out: dict[str, str] = {}
    for name in dir(hb):
        if name.startswith("_"):
            continue
        try:
            v = getattr(hb, name)
        except Exception:
            continue
        node = getattr(v, "node", None)
        bone_name = getattr(node, "bone_name", "") if node is not None else ""
        if bone_name and bone_name in arm.data.bones:
            out[name] = bone_name
    return out


def bone_head_world(arm, bone_name: str) -> Vector:
    return arm.matrix_world @ arm.data.bones[bone_name].head_local


def bone_tail_world(arm, bone_name: str) -> Vector:
    return arm.matrix_world @ arm.data.bones[bone_name].tail_local


def skinned_meshes(arm) -> list:
    out = []
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        for m in o.modifiers:
            if m.type == "ARMATURE" and m.object == arm:
                out.append(o)
                break
    return out


def matches(name: str, patterns: list[str]) -> bool:
    low = name.lower()
    return any(p.lower() in low for p in patterns)


# ---------------------------------------------------------------------
# 頂点データ
# ---------------------------------------------------------------------
def mesh_rest_coords_world(obj) -> np.ndarray:
    """シェイプキー 0・アーマチュアのみ適用の頂点座標（ワールド）。"""
    me = obj.data
    n = len(me.vertices)
    co = np.empty(n * 3, dtype=np.float64)
    me.vertices.foreach_get("co", co)
    co = co.reshape(n, 3)
    mw = np.array(obj.matrix_world, dtype=np.float64)
    return co @ mw[:3, :3].T + mw[:3, 3]


def dominant_groups(obj) -> list[str | None]:
    """各頂点で最も重みの大きい頂点グループ名（なければ None）。"""
    names = {g.index: g.name for g in obj.vertex_groups}
    out: list[str | None] = []
    for v in obj.data.vertices:
        best, bw = None, 0.0
        for g in v.groups:
            if g.weight > bw:
                best, bw = names.get(g.group), g.weight
        out.append(best)
    return out


def triangles(obj) -> int:
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def material_vertex_mask(obj, patterns: list[str], exclude: list[str]) -> np.ndarray:
    me = obj.data
    mats = [m.name if m else "" for m in me.materials]
    ok = [bool(n) and matches(n, patterns) and not matches(n, exclude) for n in mats]
    mask = np.zeros(len(me.vertices), dtype=bool)
    if not any(ok):
        return mask
    for p in me.polygons:
        if p.material_index < len(ok) and ok[p.material_index]:
            mask[list(p.vertices)] = True
    return mask


def set_non_armature_modifiers(objs, enabled: bool | dict) -> dict:
    """アウトライン用ジオメトリノードなどアーマチュア以外のモディファイアを一時停止/復元する。"""
    saved = {}
    for o in objs:
        for m in o.modifiers:
            if m.type == "ARMATURE":
                continue
            key = (o.name, m.name)
            if isinstance(enabled, dict):
                if key in enabled:
                    m.show_viewport, m.show_render = enabled[key]
            else:
                saved[key] = (m.show_viewport, m.show_render)
                m.show_viewport = enabled
                m.show_render = enabled
    return saved


def to_list(v) -> list[float]:
    return [round(float(x), 5) for x in v]
