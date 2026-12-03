"""描画結果・計測値・判定結果から 1 枚のレビューシート（review.png）と review.md を作る。

シートの構成:
  上段: 正面/側面/背面/3/4（頭身グリッド・計測線・目標線・部位番号）
  下段: 顔アップ正面/3/4（目・顎・頭頂の線）、表情、計測パネル、前回/承認版との差分

使い方: uv run python pipeline/compose_sheet.py v003
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import proj  # noqa: E402

SHEET_W = 2400
M = 16
GAP = 12
BG = (236, 236, 236, 255)
PANEL = (250, 250, 250, 255)
INK = (30, 30, 30, 255)
COL = {
    "grid": (70, 120, 220, 255), "top": (210, 40, 40, 255), "chin": (210, 40, 40, 255),
    "eye": (235, 140, 20, 255), "hip": (30, 150, 70, 255), "floor": (40, 40, 40, 255),
    "PASS": (30, 150, 70, 255), "FAIL": (210, 40, 40, 255), "WARN": (200, 140, 0, 255),
    "ALLOWED": (120, 90, 200, 255),
}
SHORT = {
    "height_m": "height m", "head_count": "head count", "eye_center": "eye (chin0-top1)",
    "hip_joint": "hip / height", "shoulder_width_heads": "shoulder / head", "symmetry_mm": "symmetry mm",
    "tris_total": "triangles", "materials": "materials", "texture_max_px": "texture px", "bones": "bones",
    "file_mb": "file MB", "expressions": "expressions", "vrm_spec_version": "VRM version", "floor": "floor z",
}
FONT_CANDIDATES = [
    "C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf",
]


def font(size: int):
    for f in FONT_CANDIDATES:
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


F_S, F_M, F_L = font(15), font(19), font(26)


def dashed(d: ImageDraw.ImageDraw, x0, y, x1, color, width=2, dash=10, gap=7):
    x = x0
    while x < x1:
        d.line([(x, y), (min(x + dash, x1), y)], fill=color, width=width)
        x += dash + gap


def project(p, v: dict, s: float):
    right = v["right"]
    u = v["w"] / 2 + (p[0] * right[0] + p[1] * right[1] + p[2] * right[2]) / v["m_per_px"]
    w = v["h"] / 2 - (p[2] - v["center_z"]) / v["m_per_px"]
    return u * s, w * s


def zrow(z: float, v: dict, s: float) -> float:
    return (v["h"] / 2 - (z - v["center_z"]) / v["m_per_px"]) * s


def load_view(vdir: Path, v: dict, s: float) -> Image.Image:
    im = Image.open(vdir / v["file"]).convert("RGBA")
    size = (max(1, round(v["w"] * s)), max(1, round(v["h"] * s)))
    canvas = Image.new("RGBA", size, PANEL)
    canvas.alpha_composite(im.resize(size, Image.LANCZOS))
    return canvas


def lines_for(metrics: dict, spec: dict) -> list[tuple[str, float, str, bool]]:
    """(名前, z, 色キー, 破線か)。実測は実線、目標は破線。"""
    pts = metrics["points"]
    top, chin, floor = pts["head_top"][2], pts["chin"][2], metrics["floor_z_m"]
    head_h, body_h = top - chin, top - floor
    t = spec.get("target", {})
    out = [("TOP", top, "top", False), ("CHIN", chin, "chin", False), ("FLOOR", floor, "floor", False)]
    if "eye_left" in pts:
        out.append(("EYE", (pts["eye_left"][2] + pts["eye_right"][2]) / 2, "eye", False))
    if t.get("eye_center") is not None:
        out.append(("eye*", chin + t["eye_center"] * head_h, "eye", True))
    hip_z = metrics["_internal"].get("hip_z")
    if hip_z is not None:
        out.append(("HIP", hip_z, "hip", False))
    if t.get("hip_joint") is not None:
        out.append(("hip*", floor + t["hip_joint"] * body_h, "hip", True))
    return out


def draw_body(img: Image.Image, v: dict, s: float, metrics: dict, spec: dict, title: str, markers: bool, parts):
    d = ImageDraw.Draw(img)
    W = img.width
    t = spec.get("target", {})
    floor = metrics["floor_z_m"]
    if t.get("height_m") and t.get("head_count"):
        unit = t["height_m"] / t["head_count"]
        for k in range(0, int(math.ceil(t["head_count"])) + 1):
            y = zrow(floor + k * unit, v, s)
            if 0 <= y <= img.height:
                dashed(d, 0, y, W, COL["grid"], width=1, dash=6, gap=6)
                d.text((4, y - 17), str(k), fill=COL["grid"], font=F_S)
    for name, z, ck, is_dash in lines_for(metrics, spec):
        y = zrow(z, v, s)
        if is_dash:
            dashed(d, W * 0.55, y, W, COL[ck], width=2)
            d.text((W - 100, y + 2), name, fill=COL[ck], font=F_S)
        else:
            d.line([(W * 0.25, y), (W, y)], fill=COL[ck], width=2)
            d.text((W - 52, y - 18), name, fill=COL[ck], font=F_S)
    if markers:
        for part in parts:
            p = metrics["points"].get(f"part_{part['id']}")
            if not p:
                continue
            x, y = project(p, v, s)
            r = 13
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 235), outline=INK, width=2)
            d.text((x, y), str(part["id"]), fill=INK, font=F_S, anchor="mm")
    d.rectangle([0, 0, W - 1, img.height - 1], outline=(180, 180, 180, 255))
    d.text((8, 6), title, fill=INK, font=F_M)


def draw_face(img: Image.Image, v: dict, s: float, metrics: dict, spec: dict, title: str):
    d = ImageDraw.Draw(img)
    W = img.width
    for name, z, ck, is_dash in lines_for(metrics, spec):
        if name in ("FLOOR", "HIP", "hip*"):
            continue
        y = zrow(z, v, s)
        if is_dash:
            dashed(d, 0, y, W, COL[ck], width=2)
            d.text((6, y + 2), name, fill=COL[ck], font=F_S)
        else:
            d.line([(0, y), (W * 0.18, y)], fill=COL[ck], width=3)
            d.line([(W * 0.82, y), (W, y)], fill=COL[ck], width=3)
            d.text((W - 52, y - 18), name, fill=COL[ck], font=F_S)
    d.rectangle([0, 0, W - 1, img.height - 1], outline=(180, 180, 180, 255))
    d.text((8, 6), title, fill=INK, font=F_M)


def fmt(x) -> str:
    if isinstance(x, float):
        return f"{x:.3f}".rstrip("0").rstrip(".") if abs(x) < 1000 else f"{x:.0f}"
    return str(x)


def draw_metrics(w: int, h: int, check: dict) -> Image.Image:
    img = Image.new("RGBA", (w, h), PANEL)
    d = ImageDraw.Draw(img)
    st = check["status"]
    d.text((10, 8), f"CHECK {st}", fill=COL.get(st, INK), font=F_L)
    y = 46
    for it in check["items"]:
        key = it["key"]
        label = SHORT.get(key, key.replace("locked:", "lock "))
        c = COL.get(it["status"], INK)
        d.rectangle([10, y + 4, 22, y + 16], fill=c)
        d.text((30, y), label, fill=INK, font=F_S)
        val = fmt(it["actual"]) if it["actual"] is not None else "-"
        if key.startswith("locked:") and isinstance(it["actual"], float):
            val = f"{it['actual']:.2%}"
        d.text((w * 0.47, y), val, fill=c, font=F_S)
        tgt = "" if it["target"] is None else fmt(it["target"]) + (f" ±{fmt(it['tol'])}" if it["tol"] else "")
        d.text((w * 0.68, y), tgt, fill=(110, 110, 110, 255), font=F_S)
        y += 22
        if y > h - 24:
            break
    return img


def thumb(path: Path, size: int, label: str) -> Image.Image:
    img = Image.new("RGBA", (size, size + 24), PANEL)
    d = ImageDraw.Draw(img)
    if path.exists():
        im = Image.open(path).convert("RGBA")
        im.thumbnail((size, size), Image.LANCZOS)
        img.alpha_composite(im, ((size - im.width) // 2, 24 + (size - im.height) // 2))
    else:
        d.text((size / 2, size / 2), "no data", fill=(150, 150, 150, 255), font=F_S, anchor="mm")
    d.text((6, 3), label, fill=INK, font=F_S)
    return img


def draw_web_row(sheet: Image.Image, y: int, h: int, body: list[Path], faces: list[Path]) -> None:
    """three.js（three-vrm の MToon）で撮った実際の見た目。Web テストのスクリーンショットを並べる。"""
    d = ImageDraw.Draw(sheet)
    d.text((M, y), "7 WEB VIEW (three.js + MToon = actual in-game look)", fill=INK, font=F_M)
    y += 30
    bh = h - 30
    x = M
    for f in body:  # 720x960 の中央を切り出す
        im = Image.open(f).convert("RGBA")
        im = im.crop((60, 20, im.width - 60, im.height - 20))
        im = im.resize((round(im.width * bh / im.height), bh))
        sheet.alpha_composite(im, (x, y))
        x += im.width + GAP // 2
    fs = min(bh, (SHEET_W - M - x - GAP * 2) // max(len(faces), 1))
    for f in faces:  # 顔の周りを切り出す
        im = Image.open(f).convert("RGBA")
        im = im.crop((220, 40, 500, 320)).resize((fs, fs))
        sheet.alpha_composite(im, (x, y))
        d.text((x + 6, y + 4), f.stem.replace("web_expr_", ""), fill=INK, font=F_S)
        x += fs + GAP // 2


def compose(version: str, spec_path: Path = proj.SPEC) -> Path:
    vdir = proj.RENDERS / version
    layout = proj.load_json(vdir / "layout.json")
    metrics = proj.load_json(vdir / "metrics.json")
    check = proj.load_json(vdir / "check.json") if (vdir / "check.json").exists() else {"status": "?", "items": []}
    spec = proj.load_toml(spec_path)
    views = layout["views"]
    parts = spec.get("parts", [])

    # 上段: 全身 4 面
    body = ["front", "side", "back", "three_quarter"]
    total_w = sum(views[b]["w"] for b in body)
    s = (SHEET_W - 2 * M - GAP * (len(body) - 1)) / total_w
    body_h = round(views["front"]["h"] * s)
    titles = {"front": "1 FRONT", "side": "2 SIDE (left)", "back": "3 BACK", "three_quarter": "4 THREE-QUARTER"}

    face_sz = 470
    row2_h = face_sz + 4
    header_h = 54
    web_body = [vdir / f"web_{n}.png" for n in ("front", "three_quarter", "side", "back")]
    web_face = [vdir / f"web_{n}.png" for n in ("expr_happy", "expr_aa", "expr_blink")]
    has_web = all(f.exists() for f in web_body)
    web_h = 560 if has_web else 0
    H = M + header_h + body_h + GAP + row2_h + M + (GAP + web_h if has_web else 0)
    sheet = Image.new("RGBA", (SHEET_W, H), BG)
    d = ImageDraw.Draw(sheet)
    st = check.get("status", "?")
    d.text((M, M), f"{spec.get('meta', {}).get('id', 'char').upper()} {version}", fill=INK, font=F_L)
    info = (f"check {st}   engine {layout.get('engine')}   previous {check.get('previous_version') or '-'}   "
            f"approved {check.get('approved_version') or '-'}   grid = target head units (blue dashed), "
            f"solid = measured, dashed = target")
    d.text((M + 230, M + 6), info, fill=(80, 80, 80, 255), font=F_S)
    d.rectangle([SHEET_W - M - 120, M, SHEET_W - M, M + 34], fill=COL.get(st, (150, 150, 150, 255)))
    d.text((SHEET_W - M - 60, M + 17), st, fill=(255, 255, 255, 255), font=F_L, anchor="mm")

    x, y = M, M + header_h
    for b in body:
        v = views[b]
        img = load_view(vdir, v, s)
        if b in ("front", "side", "back"):
            draw_body(img, v, s, metrics, spec, titles[b], markers=(b == "front"), parts=parts)
        else:
            ImageDraw.Draw(img).text((8, 6), titles[b], fill=INK, font=F_M)
        sheet.alpha_composite(img, (round(x), y))
        x += img.width + GAP

    # 下段
    y2 = y + body_h + GAP
    x = M
    for name, title in (("face_front", "5 FACE FRONT"), ("face_three_quarter", "6 FACE 3/4")):
        v = views[name]
        fs = face_sz / v["h"]
        img = load_view(vdir, v, fs)
        if name == "face_front":
            draw_face(img, v, fs, metrics, spec, title)
        else:
            ImageDraw.Draw(img).text((8, 6), title, fill=INK, font=F_M)
        sheet.alpha_composite(img, (x, y2))
        x += img.width + GAP

    ex = [k for k in views if k.startswith("expr_")]
    if ex:
        esz = (face_sz - 24 * len(ex)) // len(ex)
        ey = y2
        for k in ex:
            t = thumb(vdir / views[k]["file"], esz, k.replace("expr_", "expr "))
            sheet.alpha_composite(t, (x, ey))
            ey += t.height
        x += esz + GAP

    diff_sz = 210
    mw = SHEET_W - M - x - (diff_sz + GAP)
    sheet.alpha_composite(draw_metrics(mw, face_sz, check), (x, y2))
    x += mw + GAP
    src = "golden" if check.get("approved_version") else "prev"
    label = f"vs {check.get('approved_version')}" if src == "golden" else f"vs {check.get('previous_version') or '-'}"
    ty = y2
    for view, name in (("view_front", "body"), ("face_front", "face")):
        t = thumb(vdir / f"diff_{src}_{view}.png", diff_sz - 24, f"diff {name} {label}")
        sheet.alpha_composite(t, (x, ty))
        ty += t.height + 6

    if has_web:
        draw_web_row(sheet, y2 + row2_h + GAP, web_h, web_body, [f for f in web_face if f.exists()])

    out = vdir / "review.png"
    sheet.convert("RGB").save(out, optimize=True)
    write_md(vdir, version, metrics, check)
    return out


def write_md(vdir: Path, version: str, metrics: dict, check: dict) -> None:
    lines = [f"# レビュー {version}（判定: {check.get('status')}）", "",
             "![review](review.png)", "",
             "| 判定 | 項目 | 実測 | 目標 | 備考 |", "|---|---|---|---|---|"]
    for it in check.get("items", []):
        tgt = "" if it["target"] is None else f"{it['target']}" + (f" ±{it['tol']}" if it["tol"] else "")
        lines.append(f"| {it['status']} | {it['label']} | {it['actual']} | {tgt} | {it['note']} |")
    sug = check.get("suggestion", {})
    if sug and sug.get("needed", True):
        lines += ["", "## [adjust] の提案値（近似）", "", "```toml", sug.get("toml", ""), "```"]
    lines += ["", "## 修正依頼の書き方", "",
              "```", "【修正依頼】対象: 番号（例 ②目）／視点: 正面・3/4", "現状: ", "目標: ", "量: ",
              "変えないもの: ", f"参考: renders/{version}/review.png に赤線", "```"]
    (vdir / "review.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("version", nargs="?")
    p.add_argument("--spec", default=str(proj.SPEC))
    a = p.parse_args()
    version = a.version or (proj.versions() or [None])[-1]
    out = compose(version, Path(a.spec))
    print(f"[sheet] {proj.rel(out)}")


if __name__ == "__main__":
    main()
