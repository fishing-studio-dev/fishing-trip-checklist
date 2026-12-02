"""PreToolUse フック: 承認済み・生成物・元データへの直接編集を物理的に止める（終了コード 2 = 拒否）。

守る理由:
  source/      … VRoid の書き出し（顔・髪・衣装の正本）。変更はユーザーが VRoid で行う
  golden/      … 承認済みの基準画像。approve.py だけが更新する
  spec/locked.toml … ロック状態。approve.py だけが更新する
  renders/, export/ … パイプラインの出力。手で書き換えると「合格」を偽装できてしまう
  parts/locked/ … 承認済みの部品スクリプト（純 bpy ルート用）
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

PROTECTED = ["source/", "golden/", "spec/locked.toml", "renders/", "export/", "parts/locked/"]
WRITE_TOKENS = re.compile(
    r"(^|[\s;&|(])(rm|mv|cp|del|rmdir|rd|move|copy|tee|truncate|touch|ln|chmod|"
    r"remove-item|move-item|copy-item|set-content|add-content|out-file|new-item|rename-item)(\s|$)"
    r"|sed\s+-i|>>?|git\s+(checkout|restore|reset|clean|rm|mv)\b",
    re.IGNORECASE,
)
REASON = (
    "このパスは保護されています: {path}\n"
    "- source/ の VRM はユーザーが VRoid Studio で直します（顔・髪・衣装は Claude が触らない）。\n"
    "- golden/ と spec/locked.toml は `uv run python pipeline/approve.py`（/approve）だけが更新します。\n"
    "- renders/ と export/ はパイプラインの出力です。`uv run python pipeline/run.py` で作り直してください。\n"
    "変更が本当に必要なら、作業を止めてユーザーに理由を説明し、判断を仰いでください。"
)


def project_dir(data: dict) -> Path:
    return Path(os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()).resolve()


def protected_hit(path_str: str, root: Path, cwd: Path) -> str | None:
    p = Path(path_str)
    if not p.is_absolute():
        p = cwd / p
    try:
        rel = p.resolve().relative_to(root).as_posix()
    except ValueError:
        return None
    for prot in PROTECTED:
        if rel == prot.rstrip("/") or rel.startswith(prot):
            return rel
    return None


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except Exception:
        sys.exit(0)
    tool = data.get("tool_name", "")
    ti = data.get("tool_input", {}) or {}
    root = project_dir(data)
    cwd = Path(data.get("cwd") or root)

    if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
        path = ti.get("file_path") or ti.get("notebook_path") or ""
        hit = protected_hit(path, root, cwd) if path else None
        if hit:
            print(REASON.format(path=hit), file=sys.stderr)
            sys.exit(2)
    elif tool == "Bash":
        cmd = ti.get("command", "")
        norm = cmd.replace("\\", "/")
        norm = re.sub(r"\d?>&\d|\d?>\s*(/dev/null|nul)\b", " ", norm, flags=re.IGNORECASE)  # 2>&1 等は無害
        mentions = [p for p in PROTECTED if re.search(r"(^|[\s\"'=/])" + re.escape(p.rstrip("/")) + r"(/|\b)", norm)]
        if mentions and WRITE_TOKENS.search(norm):
            print(REASON.format(path=", ".join(mentions)) +
                  "\n（Bash で保護パスを書き換える操作を検出しました。読むだけなら cat/ls/Read を使ってください）",
                  file=sys.stderr)
            sys.exit(2)
    sys.exit(0)


if __name__ == "__main__":
    main()
