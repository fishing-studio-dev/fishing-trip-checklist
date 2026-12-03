"""パイプライン一式を 1 コマンドで実行する: 生成 → ビルド → 計測・描画 → 判定 → Web 撮影 → レビューシート。

spec の [source] mode が "generate" なら、Claude の生成スクリプト（generate.py）で主人公をゼロから作る。
"vrm" なら [source] vrm のファイル（VRoid などの書き出し）を土台にする。

  uv run python pipeline/run.py                  # 次の番号（v001, v002, ...）で実行
  uv run python pipeline/run.py --allow face     # ロック中の face の変化を今回だけ許可（ユーザー了承済みのとき）
  uv run python pipeline/run.py --version v004 --skip-build   # 既存の書き出しを撮り直す

Blender の呼び方（どちらか）:
  環境変数 BLENDER_EXE = blender.exe のフルパス     … 通常はこちら
  環境変数 BPY_PYTHON  = PyPI の bpy を入れた python  … Blender 本体なしで動かす場合
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check as check_mod  # noqa: E402
import compose_sheet  # noqa: E402
import proj  # noqa: E402

PIPE = Path(__file__).resolve().parent
SHOW_PREFIXES = ("[generate]", "[build]", "[review]", "[ERROR]", "Traceback", "  File ", "Error", "[VRM Add-on:ERROR]")


def blender_cmd(script: Path, script_args: list[str], blender: str | None) -> list[str]:
    exe = blender or os.environ.get("BLENDER_EXE")
    if exe:
        return [exe, "-b", "--factory-startup", "--python-exit-code", "1", "-P", str(script), "--", *script_args]
    py = os.environ.get("BPY_PYTHON")
    if py:
        return [py, str(script), *script_args]
    sys.exit("[ERROR] 環境変数 BLENDER_EXE（blender.exe のパス）か BPY_PYTHON を設定してください。README 参照。")


def run_blender(step: str, script: str, script_args: list[str], log: Path, blender: str | None) -> None:
    cmd = blender_cmd(PIPE / script, script_args, blender)
    t0 = time.time()
    p = subprocess.run(cmd, cwd=proj.ROOT, capture_output=True)
    out = (p.stdout + b"\n" + p.stderr).decode("utf-8", errors="replace")
    log.write_text(out, encoding="utf-8")
    for line in out.splitlines():
        if line.startswith(SHOW_PREFIXES) or (p.returncode and "rror" in line):
            print(line)
    if p.returncode != 0:
        sys.exit(f"[ERROR] {step} が失敗しました（終了コード {p.returncode}）。全ログ: {proj.rel(log)}")
    print(f"[run] {step} 完了 ({time.time() - t0:.1f}s)")


def web_shots(vdir: Path) -> None:
    """three.js（three-vrm）で読み込み、実際の見た目を撮ってレビューシートに載せる。"""
    web = proj.ROOT / "web"
    npx = shutil.which("npx")
    if not npx or not (web / "node_modules").exists():
        print("[run] Web 撮影を省略（web で npm install が未実行）")
        return
    t0 = time.time()
    shots = web / "test-results" / "screens"
    shutil.rmtree(shots, ignore_errors=True)  # 前回の画像を混ぜない
    p = subprocess.run([npx, "playwright", "test", "--trace", "off"], cwd=web, capture_output=True)
    (vdir / "web.log").write_bytes(p.stdout + b"\n" + p.stderr)
    n = 0
    for f in shots.glob("*.png") if shots.exists() else []:
        shutil.copy2(f, vdir / f"web_{f.name}")
        n += 1
    status = "OK" if p.returncode == 0 else f"テスト失敗（{proj.rel(vdir / 'web.log')}）"
    print(f"[run] Web 撮影 {status}: {n} 枚 ({time.time() - t0:.1f}s)")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--version", help="vNNN（省略時は次の番号）")
    ap.add_argument("--allow", default="", help="今回だけ変化を許可するロック領域（カンマ区切り）")
    ap.add_argument("--skip-build", action="store_true", help="ビルドを省略し既存の export/<id>_vNNN.vrm を撮り直す")
    ap.add_argument("--spec", default=str(proj.SPEC))
    ap.add_argument("--blender", help="blender 実行ファイル（BLENDER_EXE より優先）")
    ap.add_argument("--save-blend", action="store_true", help="確認用 .blend も保存する")
    ap.add_argument("--no-web", action="store_true", help="Web（three.js）での撮影を省略する")
    a = ap.parse_args()

    spec_path = Path(a.spec)
    spec = proj.load_toml(spec_path)
    cid = spec.get("meta", {}).get("id", "hero")
    version = a.version or proj.next_version()
    vdir = proj.RENDERS / version
    vdir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(spec_path, vdir / "spec.toml")
    vrm = proj.EXPORT / f"{cid}_{version}.vrm"
    print(f"[run] {version} を開始（spec: {proj.rel(spec_path)}）")

    mode = spec.get("source", {}).get("mode", "vrm")
    if not a.skip_build:
        bargs = ["--spec", str(spec_path), "--out", str(vrm), "--report", str(vdir / "build.json")]
        if mode == "generate":
            base = proj.EXPORT / f"{cid}_{version}_base.vrm"
            gargs = ["--spec", str(spec_path), "--out", str(base), "--texdir", str(vdir),
                     "--report", str(vdir / "generate.json")]
            run_blender("生成", "generate.py", gargs, vdir / "generate.log", a.blender)
            bargs += ["--source", str(base)]
        if a.save_blend:
            bargs += ["--save-blend", str(vdir / f"{cid}_{version}.blend")]
        run_blender("ビルド", "build.py", bargs, vdir / "build.log", a.blender)
    elif not vrm.exists():
        sys.exit(f"[ERROR] {proj.rel(vrm)} がありません")

    run_blender("計測・描画", "review_render.py",
                ["--spec", str(spec_path), "--vrm", str(vrm), "--outdir", str(vdir)], vdir / "review.log", a.blender)

    web_models = proj.ROOT / "web" / "public" / "models"
    if (proj.ROOT / "web").exists():
        web_models.mkdir(parents=True, exist_ok=True)
        shutil.copy2(vrm, web_models / f"{cid}.vrm")
        if not a.no_web:
            web_shots(vdir)

    allow = [x.strip() for x in a.allow.split(",") if x.strip()]
    result = check_mod.run_check(version, allow, spec_path)
    sheet = compose_sheet.compose(version, spec_path)
    check_mod.print_report(result)

    proj.write_json(proj.LATEST, {
        "version": version, "status": result["status"], "checked": result["created"],
        "vrm": proj.rel(vrm), "review_png": proj.rel(sheet), "review_md": proj.rel(vdir / "review.md"),
        "allow": allow,
    })
    print(f"\n[run] レビューシート: {proj.rel(sheet)}")
    print(f"[run] 詳細: {proj.rel(vdir / 'review.md')}   VRM: {proj.rel(vrm)}")
    sys.exit(0 if result["status"] == "PASS" else 1)


if __name__ == "__main__":
    main()
