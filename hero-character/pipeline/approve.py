"""ユーザーが承認した版を golden/ に固定し、ロックする領域を記録する。

  uv run python pipeline/approve.py v007 --lock face,body_front,body_side,body_back --git

- renders/vNNN の固定カメラ画像と計測値を golden/ にコピーする
- spec/locked.toml の approved_version と locked を更新する
- --git を付けると、承認版をコミットしてタグ <id>-vNNN-approved を付ける

/approve スキル（ユーザーが自分で打ったときだけ動く）から呼ぶ想定。
"""

from __future__ import annotations

import argparse
import datetime as dt
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import proj  # noqa: E402

GOLDEN_FILES = ["view_front.png", "view_side.png", "view_back.png", "view_three_quarter.png",
                "face_front.png", "face_three_quarter.png", "metrics.json", "spec.toml", "review.png"]


def update_locked(version: str, lock: list[str]) -> None:
    text = proj.LOCKED.read_text(encoding="utf-8")
    text = re.sub(r'^approved_version = ".*"$', f'approved_version = "{version}"', text, flags=re.M)
    current = None
    out = []
    for line in text.splitlines():
        m = re.match(r"^\[regions\.(\w+)\]$", line)
        if m:
            current = m.group(1)
        if current and line.startswith("locked = "):
            line = f"locked = {'true' if current in lock else 'false'}"
        out.append(line)
    proj.LOCKED.write_text("\n".join(out) + "\n", encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("version")
    ap.add_argument("--lock", default="", help="ロックする領域（face, body_front, body_side, body_back）")
    ap.add_argument("--git", action="store_true", help="コミットとタグ付けも行う")
    ap.add_argument("--force", action="store_true", help="判定が FAIL でも承認する（ユーザーが明示したときのみ）")
    a = ap.parse_args()

    vdir = proj.RENDERS / a.version
    chk = vdir / "check.json"
    if not chk.exists():
        sys.exit(f"[ERROR] {proj.rel(chk)} がありません。先に run.py を実行してください。")
    status = proj.load_json(chk)["status"]
    if status != "PASS" and not a.force:
        sys.exit(f"[ERROR] {a.version} の判定は {status} です。承認するならユーザーの明示のうえ --force。")

    locked = proj.load_toml(proj.LOCKED)
    names = set(locked.get("regions", {}))
    lock = [x.strip() for x in a.lock.split(",") if x.strip()]
    unknown = [x for x in lock if x not in names]
    if unknown:
        sys.exit(f"[ERROR] 未知の領域: {unknown}（選べるもの: {sorted(names)}）")

    proj.GOLDEN.mkdir(exist_ok=True)
    for f in GOLDEN_FILES:
        if (vdir / f).exists():
            shutil.copy2(vdir / f, proj.GOLDEN / f)
    proj.write_json(proj.GOLDEN / "approved.json", {
        "version": a.version, "approved_at": dt.datetime.now().isoformat(timespec="seconds"),
        "locked": lock, "check_status": status,
    })
    update_locked(a.version, lock)
    print(f"[approve] {a.version} を golden/ に固定。ロック: {lock or 'なし'}")

    if a.git:
        cid = proj.load_toml(proj.SPEC).get("meta", {}).get("id", "hero")
        tag = f"{cid}-{a.version}-approved"
        # source/ を含めないと、タグから同じ VRM を再生成できない（VRM は Git LFS 推奨）
        paths = [p for p in ["spec", "golden", "source", "reference", "docs", "pipeline", ".claude", "CLAUDE.md"]
                 if (proj.ROOT / p).exists()]
        cmds = [["git", "add", "-A", *paths],
                ["git", "commit", "-m", f"Approve {cid} {a.version} (locked: {', '.join(lock) or 'none'})"],
                ["git", "tag", tag]]
        for c in cmds:
            r = subprocess.run(c, cwd=proj.ROOT, capture_output=True, text=True)
            if r.returncode != 0 and "nothing to commit" not in (r.stdout + r.stderr):
                sys.exit(f"[ERROR] {' '.join(c)}: {r.stderr.strip()}")
        print(f"[approve] コミットしてタグ {tag} を付けました")


if __name__ == "__main__":
    main()
