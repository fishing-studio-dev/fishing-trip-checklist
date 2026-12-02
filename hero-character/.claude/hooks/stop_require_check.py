"""Stop フック: 仕様書やパイプラインを変更したのに、再ビルド・判定をせずに作業を終えようとしたら止める。

- 最後のパイプライン実行（renders/LATEST.json）より後に spec/character.toml か pipeline/*.py が
  更新されていれば、終了コード 2 で Claude を作業に戻す。
- 2 回目（stop_hook_active が true）は止めない。理由をユーザーに説明して終われるようにするため。
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except Exception:
        sys.exit(0)
    if data.get("stop_hook_active"):
        sys.exit(0)
    root = Path(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd())
    latest = root / "renders" / "LATEST.json"
    if not latest.exists():
        sys.exit(0)
    t_check = latest.stat().st_mtime
    watched = [root / "spec" / "character.toml", *sorted((root / "pipeline").glob("*.py"))]
    changed = [p.relative_to(root).as_posix() for p in watched if p.exists() and p.stat().st_mtime > t_check + 1]
    if changed:
        print(
            "最後の判定より後に次のファイルが変更されています: " + ", ".join(changed) + "\n"
            "`uv run python pipeline/run.py` で再ビルド・判定し、review.png を確認してから報告してください。"
            "実行できない事情があるなら、その理由と未検証であることをユーザーに明記して終えてください。",
            file=sys.stderr,
        )
        sys.exit(2)
    sys.exit(0)


if __name__ == "__main__":
    main()
