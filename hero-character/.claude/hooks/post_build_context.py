"""PostToolUse フック（Bash）: パイプライン実行の直後に、判定の要点と次の行動を Claude の文脈に注入する。

画像そのものは注入できないため、「review.png を Read で見てから報告する」ことを毎回思い出させる。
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
    cmd = (data.get("tool_input") or {}).get("command", "")
    if not any(k in cmd.replace("\\", "/") for k in ("pipeline/run.py", "pipeline/check.py")):
        sys.exit(0)
    root = Path(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd())
    latest = root / "renders" / "LATEST.json"
    if not latest.exists():
        sys.exit(0)
    info = json.loads(latest.read_text(encoding="utf-8"))
    check_path = root / "renders" / info["version"] / "check.json"
    fails = []
    if check_path.exists():
        chk = json.loads(check_path.read_text(encoding="utf-8"))
        fails = [f"{i['label']}: {i['actual']}（目標 {i['target']}） {i['note']}".strip()
                 for i in chk["items"] if i["status"] == "FAIL"]
    lines = [
        f"[パイプライン結果] {info['version']} 判定 {info['status']}",
        f"- レビューシート: {info['review_png']}（報告前に必ず Read で画像を確認する）",
        f"- 詳細表: {info['review_md']}",
    ]
    if fails:
        lines.append("- 不合格項目: " + " / ".join(fails[:8]))
    lines += [
        "- 報告では「実測値・目標値・差」を数値で示す。見た目の印象だけで「一致した」と言わない。",
        "- 顔・髪・衣装の形は VRoid 側（ユーザー）の担当。Claude は spec/character.toml の [adjust] と予算対応のみ。",
    ]
    out = {"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": "\n".join(lines)[:9000]}}
    print(json.dumps(out, ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()
