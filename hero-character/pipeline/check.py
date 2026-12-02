"""計測値を仕様書と照合し、合否・回帰（ロック領域の変化）・調整値の提案を出す。

使い方:
  uv run python pipeline/check.py v003                 # renders/v003 を判定
  uv run python pipeline/check.py v003 --allow face    # 今回だけ face の変化を許可（ユーザー了承済みのとき）

出力: renders/vNNN/check.json と diff_*.png。不合格なら終了コード 1。
"""

from __future__ import annotations

import argparse
import datetime as dt
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import proj  # noqa: E402

LABELS = {
    "height_m": "身長（髪なし）[m]",
    "head_count": "頭身",
    "eye_center": "目の高さ（顎0〜頭頂1）",
    "hip_joint": "股関節の高さ÷身長",
    "shoulder_width_heads": "肩幅÷頭の高さ",
    "symmetry_mm": "左右対称のずれ [mm]",
    "tris_total": "三角形数",
    "materials": "マテリアル数",
    "texture_max_px": "テクスチャ最大辺 [px]",
    "bones": "ボーン数",
    "file_mb": "ファイルサイズ [MB]",
    "expressions": "必須の表情",
    "vrm_spec_version": "VRM バージョン",
    "floor": "足裏が z=0",
}
BUDGET_KEYS = [("tris_total", "tris_max"), ("materials", "materials_max"),
               ("texture_max_px", "texture_max_px"), ("bones", "bones_max"), ("file_mb", "file_mb_max")]
PIXEL_THRESHOLD = 0.08  # この差（0〜1）を超えた画素を「変化した」と数える


def item(key, actual, target=None, tol=None, status="PASS", note=""):
    return {"key": key, "label": LABELS.get(key, key), "actual": actual, "target": target,
            "tol": tol, "status": status, "note": note}


def face_row_limit(vdir: Path, view: str) -> int | None:
    """顔ビューで顎より下（首・肩・服）を比較から外すための行番号。"""
    try:
        layout = proj.load_json(vdir / "layout.json")["views"][view]
        chin = proj.load_json(vdir / "metrics.json")["points"]["chin"][2]
    except (KeyError, FileNotFoundError):
        return None
    if layout.get("kind") != "face":
        return None
    row = layout["h"] / 2 - (chin - layout["center_z"]) / layout["m_per_px"]
    return int(min(layout["h"], row + 0.03 * layout["h"]))


def image_diff(a_path: Path, b_path: Path, out_path: Path | None, max_row: int | None = None) -> float | None:
    """変化した画素の割合（どちらかに何か写っている画素のうち）。サイズ違いは None。"""
    if not (a_path.exists() and b_path.exists()):
        return None
    a = np.asarray(Image.open(a_path).convert("RGBA"), dtype=np.float32) / 255
    b = np.asarray(Image.open(b_path).convert("RGBA"), dtype=np.float32) / 255
    if a.shape != b.shape:
        return None
    occupied = (a[..., 3] > 0.05) | (b[..., 3] > 0.05)
    if max_row is not None:
        occupied[max_row:] = False
    rgb_a = a[..., :3] * a[..., 3:4]
    rgb_b = b[..., :3] * b[..., 3:4]
    changed = (np.abs(rgb_a - rgb_b).max(axis=2) > PIXEL_THRESHOLD) | (np.abs(a[..., 3] - b[..., 3]) > 0.5)
    changed &= occupied
    frac = float(changed.sum() / max(1, occupied.sum()))
    if out_path is not None:
        base = (0.35 * rgb_b.mean(axis=2) + 0.65) * 255  # 承認版を薄いグレーで
        vis = np.stack([base] * 3, axis=2)
        vis[~occupied] = 255
        vis[changed] = [230, 40, 40]
        Image.fromarray(vis.astype(np.uint8)).save(out_path)
    return round(frac, 5)


def suggest(metrics: dict, spec: dict) -> dict:
    """1 回の再ビルドで目標値に近づく [adjust] の提案値（近似）。"""
    t = spec.get("target", {})
    adj = spec.get("adjust", {})
    i = metrics["_internal"]
    H, h = i["body_h"], i["head_h"]
    head_top = metrics["points"]["head_top"][2]
    floor = metrics["floor_z_m"]
    out = {}
    notes = []

    # 身長 H = 足首まで f + 脚 L + 胴（股関節〜頭の付け根）T + 頭の付け根より上 a
    # head_scale s_h は a と頭の高さ h を、leg_length_scale s_l は L を伸縮する（T と f は不変）
    a = head_top - i["head_bone_z"]
    has_legs = i.get("hip_z") is not None and i.get("foot_z") is not None
    f = (i["foot_z"] - floor) if has_legs else 0.0
    L = (i["hip_z"] - i["foot_z"]) if has_legs else 0.0
    T = H - a - L - f
    n = float(t["head_count"]) if t.get("head_count") else None
    r = float(t["hip_joint"]) if (t.get("hip_joint") and has_legs and L > 0) else None
    s_h, s_l = 1.0, 1.0
    if n and r is not None:          # 頭身と股関節を同時に満たす（連立）
        denom = n * h * (1 - r) - a
        if denom > 0:
            s_h = T / denom
            s_l = (r * n * s_h * h - f) / L
    elif n:                           # 頭身だけ
        if n * h - a > 0:
            s_h = (H - a) / (n * h - a)
    elif r is not None:               # 股関節だけ
        s_l = (r * (H - L) - f) / (L * (1 - r))
    H_new = f + s_l * L + T + s_h * a
    out["head_scale"] = round(adj.get("head_scale", 1.0) * s_h, 4)
    out["leg_length_scale"] = round(adj.get("leg_length_scale", 1.0) * s_l, 4)
    if t.get("height_m"):
        out["height_scale"] = round(adj.get("height_scale", 1.0) * float(t["height_m"]) / H_new, 4)

    out["arm_length_scale"] = adj.get("arm_length_scale", 1.0)
    if metrics.get("eye_center") is not None and t.get("eye_center") is not None:
        notes.append("目の高さ・肩幅は [adjust] では変えない（目は VRoid で、肩幅は将来の調整項目）")
    return {"adjust": out, "notes": notes,
            "toml": "\n".join(f"{k} = {v}" for k, v in out.items())}


def run_check(version: str, allow: list[str], spec_path: Path = proj.SPEC) -> dict:
    vdir = proj.RENDERS / version
    metrics = proj.load_json(vdir / "metrics.json")
    spec = proj.load_toml(spec_path)
    locked = proj.load_toml(proj.LOCKED) if proj.LOCKED.exists() else {"regions": {}}
    t, tol, budget = spec.get("target", {}), spec.get("tolerance", {}), spec.get("budget", {})
    items = []

    for key in ["height_m", "head_count", "eye_center", "hip_joint", "shoulder_width_heads"]:
        if key not in t:
            continue
        a = metrics.get(key)
        if a is None:
            items.append(item(key, None, t[key], tol.get(key), "WARN", "計測できませんでした"))
            continue
        d = a - t[key]
        ok = abs(d) <= tol.get(key, 0)
        items.append(item(key, a, t[key], tol.get(key), "PASS" if ok else "FAIL", f"差 {d:+.3f}"))

    sym_tol = tol.get("symmetry_mm", 2.0)
    items.append(item("symmetry_mm", metrics["symmetry_mm"], 0, sym_tol,
                      "PASS" if metrics["symmetry_mm"] <= sym_tol else "FAIL",
                      f"最大: {metrics.get('symmetry_worst_pair')}"))
    for mkey, bkey in BUDGET_KEYS:
        if bkey in budget:
            a = metrics[mkey]
            items.append(item(mkey, a, f"≤ {budget[bkey]}", None, "PASS" if a <= budget[bkey] else "FAIL"))
    req = spec.get("expressions", {}).get("required", [])
    missing = [e for e in req if e not in metrics.get("expressions_bound", {})]
    items.append(item("expressions", f"{len(req) - len(missing)}/{len(req)}", "all", None,
                      "PASS" if not missing else "FAIL", ("不足: " + ", ".join(missing)) if missing else ""))
    items.append(item("vrm_spec_version", metrics["vrm_spec_version"], "1.0", None,
                      "PASS" if metrics["vrm_spec_version"] == "1.0" else "FAIL"))
    items.append(item("floor", metrics["floor_z_m"], 0, 0.001,
                      "PASS" if abs(metrics["floor_z_m"]) <= 0.001 else "FAIL"))

    # 回帰: ロック領域 vs golden、参考: 前回版との差
    diffs = {"golden": {}, "previous": {}}
    approved = locked.get("approved_version") or ""
    for name, reg in locked.get("regions", {}).items():
        for view in reg.get("views", []):
            g = image_diff(vdir / f"{view}.png", proj.GOLDEN / f"{view}.png", vdir / f"diff_golden_{view}.png",
                           face_row_limit(vdir, view))
            diffs["golden"][view] = g
        if not reg.get("locked"):
            continue
        worst = max([diffs["golden"].get(v) or 0 for v in reg.get("views", [])], default=0)
        missing_golden = any(diffs["golden"].get(v) is None for v in reg.get("views", []))
        if missing_golden:
            st, note = "WARN", "golden 画像がない/サイズ違い（レビュー設定を変えた?）"
        elif worst <= reg.get("max_changed", 0.01):
            st, note = "PASS", f"{approved} から変化 {worst:.2%}"
        elif name in allow:
            st, note = "ALLOWED", f"変化 {worst:.2%}（今回はユーザー了承で許可）"
        else:
            st, note = "FAIL", f"ロック中の領域が {worst:.2%} 変化（上限 {reg.get('max_changed'):.2%}）"
        items.append(item(f"locked:{name}", worst, f"≤ {reg.get('max_changed')}", None, st, note))
    prev = proj.previous_version(version)
    if prev:
        for view in ["view_front", "view_side", "view_back", "view_three_quarter", "face_front", "face_three_quarter"]:
            diffs["previous"][view] = image_diff(vdir / f"{view}.png", proj.RENDERS / prev / f"{view}.png",
                                                 vdir / f"diff_prev_{view}.png", face_row_limit(vdir, view))

    status = "FAIL" if any(i["status"] == "FAIL" for i in items) else "PASS"
    sug = suggest(metrics, spec)
    sug["needed"] = any(i["status"] == "FAIL" for i in items if i["key"] in ("height_m", "head_count", "hip_joint"))
    result = {
        "version": version,
        "status": status,
        "created": dt.datetime.now().isoformat(timespec="seconds"),
        "allow": allow,
        "approved_version": approved,
        "previous_version": prev,
        "items": items,
        "diffs": diffs,
        "suggestion": sug,
    }
    proj.write_json(vdir / "check.json", result)
    return result


def print_report(r: dict) -> None:
    mark = {"PASS": "OK ", "FAIL": "NG ", "WARN": "?? ", "ALLOWED": "許可"}
    print(f"\n=== check {r['version']}: {r['status']} ===")
    for i in r["items"]:
        tgt = "" if i["target"] is None else f" / 目標 {i['target']}" + (f" ±{i['tol']}" if i["tol"] else "")
        print(f"[{mark.get(i['status'], i['status'])}] {i['label']}: {i['actual']}{tgt}  {i['note']}")
    prev = r["diffs"].get("previous") or {}
    if prev:
        moved = ", ".join(f"{k} {v:.1%}" for k, v in prev.items() if v)
        print(f"前回 {r['previous_version']} からの変化: {moved or 'なし'}")
    s = r["suggestion"]
    if not s.get("needed", True):
        print("\n[adjust] 身長・頭身・股関節は目標範囲内のため、調整は不要です。")
        return
    print("\n[adjust] の提案値（目標に近づく近似。採用するならユーザー承認のうえ spec を編集）:")
    print(s["toml"])
    for n in s["notes"]:
        print(f"  * {n}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("version", nargs="?", help="vNNN（省略時は最新）")
    p.add_argument("--allow", default="", help="今回だけ変化を許可する領域（カンマ区切り）")
    p.add_argument("--spec", default=str(proj.SPEC))
    args = p.parse_args()
    version = args.version or (proj.versions() or [None])[-1]
    if not version:
        sys.exit("renders/ にバージョンがありません")
    allow = [a.strip() for a in args.allow.split(",") if a.strip()]
    r = run_check(version, allow, Path(args.spec))
    print_report(r)
    sys.exit(0 if r["status"] == "PASS" else 1)


if __name__ == "__main__":
    main()
