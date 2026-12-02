"""Blender の外で動くスクリプト（run / check / compose / approve）の共通処理。標準ライブラリのみ。"""

from __future__ import annotations

import json
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RENDERS = ROOT / "renders"
GOLDEN = ROOT / "golden"
EXPORT = ROOT / "export"
SPEC = ROOT / "spec" / "character.toml"
LOCKED = ROOT / "spec" / "locked.toml"
LATEST = RENDERS / "LATEST.json"

VERSION_RE = re.compile(r"^v(\d{3,})$")


def load_toml(path: Path) -> dict:
    with open(path, "rb") as f:
        return tomllib.load(f)


def load_json(path: Path) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def versions() -> list[str]:
    if not RENDERS.exists():
        return []
    vs = [p.name for p in RENDERS.iterdir() if p.is_dir() and VERSION_RE.match(p.name)]
    return sorted(vs, key=lambda v: int(v[1:]))


def next_version() -> str:
    vs = versions()
    n = int(vs[-1][1:]) + 1 if vs else 1
    return f"v{n:03d}"


def previous_version(v: str) -> str | None:
    earlier = [x for x in versions() if int(x[1:]) < int(v[1:]) and (RENDERS / x / "metrics.json").exists()]
    return earlier[-1] if earlier else None


def rel(p: Path) -> str:
    try:
        return Path(p).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(p)
