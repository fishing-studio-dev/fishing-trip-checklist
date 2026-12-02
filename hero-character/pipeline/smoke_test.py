"""S0 煙テスト: Blender がヘッドレスで動き、VRM Add-on が使え、画像を書き出せるかを確かめる。

  "%BLENDER_EXE%" -b --factory-startup --python-exit-code 1 -P pipeline/smoke_test.py
  （PyPI の bpy なら: python pipeline/smoke_test.py）

成功すると renders/smoke.png（猿の頭）を書き出し、[smoke] OK と表示する。
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # type: ignore  # noqa: E402

import blender_common as bc  # noqa: E402


def main() -> None:
    bc.reset_scene()
    addon = bc.ensure_vrm_addon()
    bpy.ops.mesh.primitive_monkey_add()
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.scene.collection.objects.link(cam)
    cam.location = (0, -4, 0)
    cam.rotation_euler = (1.5708, 0, 0)
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.render.resolution_x = sc.render.resolution_y = 256
    out = bc.PROJECT_ROOT / "renders" / "smoke.png"
    out.parent.mkdir(exist_ok=True)
    sc.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    if not out.exists():
        bc.fail("smoke.png が書き出されていません")
    print(f"[smoke] OK  Blender {bpy.app.version_string}  VRM Add-on: {addon}  -> {out}")


if __name__ == "__main__":
    main()
