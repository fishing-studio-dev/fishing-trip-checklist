"""顔: 目・眉・口を絵（アトラス画像）で描き、顔の表面に貼る板（デカール）とその表情を定義する。

- 絵は距離関数で描くので、線の太さや形を数値で直せる
- 表情はシェイプキーで「板を出す／隠す（一点に縮める）／動かす」ことで作る
"""

from __future__ import annotations

import math

import numpy as np

from .png import hex_rgb

CELL = 256          # 書き出し時の 1 マスの画素数
GRID = 4            # 4×4 マス
SS = 2              # 描くときの拡大率（あとで縮小してなめらかにする）

FACE_DEFAULTS = {
    "eye_spacing": 0.37,     # 両目の中心の間隔（頭の高さ比）
    "eye_width": 0.25,       # 目の板の幅
    "eye_height": 0.30,      # 目の板の高さ
    "brow_raise": 0.17,      # 目の中心から眉の中心まで
    "mouth_height": 0.15,    # 顎から口の中心まで
    "nose_height": 0.29,     # 顎から鼻まで
}

CELLS = ["eye_open", "eye_closed", "eye_happy", "brow",
         "mouth_neutral", "mouth_aa", "mouth_ih", "mouth_ou",
         "mouth_ee", "mouth_oh", "mouth_happy", "mouth_sad",
         "mouth_angry", "nose", "blush", "spare"]


# ---------------------------------------------------------------------
# 描画の道具（u: 右へ 0→1、v: 上へ 0→1）
# ---------------------------------------------------------------------
def cov(d, px):
    return np.clip(0.5 - d / (1.6 / px), 0.0, 1.0)


def sd_ellipse(u, v, cx, cy, rx, ry):
    return (np.sqrt(((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2) - 1.0) * min(rx, ry)


def sd_arc(u, v, cx, cy, r, thick, u0, u1):
    """円 (cx, cy, r) の u0〜u1 の範囲の線。中心より上なら上側、下なら下側の弧だけを使う。"""
    d = np.abs(np.hypot(u - cx, v - cy) - r) - thick / 2.0
    end = np.maximum(u0 - u, u - u1)
    half = (cy - v) if cy < 0.5 else (v - cy)
    return np.maximum.reduce([d, end, half])


class Canvas:
    def __init__(self, n: int, bg: np.ndarray):
        self.n = n
        self.rgb = np.broadcast_to(bg, (n, n, 3)).copy()
        self.a = np.zeros((n, n))
        g = (np.arange(n) + 0.5) / n
        self.u, self.v = np.meshgrid(g, g[::-1])

    def paint(self, alpha, color) -> None:
        alpha = np.clip(alpha, 0, 1)[..., None]
        col = np.broadcast_to(np.asarray(color, dtype=np.float64), self.rgb.shape) if np.ndim(color) == 1 \
            else np.asarray(color)
        a0 = self.a[..., None]
        out_a = alpha + a0 * (1 - alpha)
        self.rgb = np.where(out_a > 1e-6, (col * alpha + self.rgb * a0 * (1 - alpha)) / np.maximum(out_a, 1e-6),
                            self.rgb)
        self.a = out_a[..., 0]

    def shade(self, factor_alpha, mult) -> None:
        """すでに塗った部分だけを暗くする（まぶたの影など）。"""
        f = np.clip(factor_alpha, 0, 1)[..., None]
        self.rgb = self.rgb * (1 - f + f * np.asarray(mult))


def draw_cell(name: str, c: Canvas, col: dict) -> None:
    u, v, px = c.u, c.v, c.n
    if name == "eye_open":
        top = np.hypot(u - 0.5, v + 0.05) - 0.86           # 上まぶたの円の内側 < 0
        bottom = np.hypot(u - 0.5, v - 1.02) - 0.84        # 下まぶたの円の内側 < 0
        side = sd_ellipse(u, v, 0.5, 0.47, 0.40, 0.45)
        white = np.maximum.reduce([top, bottom, side])
        wa = cov(white, px)
        c.paint(wa, col["eye_white"])
        iris = sd_ellipse(u, v, 0.5, 0.42, 0.225, 0.315)
        ia = cov(iris, px) * wa
        g = np.clip((v - 0.12) / 0.62, 0, 1)[..., None]
        iris_col = col["eye_dark"] * (g ** 1.2) + col["eye_light"] * (1 - g ** 1.2)
        c.paint(ia, iris_col)
        c.paint(cov(np.abs(iris) - 0.012, px) * wa, col["eye_dark"] * 0.8)        # 虹彩の縁
        c.paint(cov(sd_ellipse(u, v, 0.5, 0.46, 0.10, 0.16), px) * wa, col["eye_dark"] * 0.55)  # 瞳孔
        c.shade(np.clip(1.0 - (-top) / 0.16, 0, 1) * wa * 0.55, col["lid_shadow"])  # 上まぶたの影
        c.paint(cov(sd_ellipse(u, v, 0.39, 0.57, 0.075, 0.095), px) * wa, np.ones(3))
        c.paint(cov(sd_ellipse(u, v, 0.60, 0.29, 0.04, 0.035), px) * wa * 0.9, np.ones(3))
        thick = 0.055 + 0.04 * np.clip((u - 0.45) / 0.45, 0, 1)
        lash = sd_arc(u, v, 0.5, -0.05, 0.86 + 0.01, thick, 0.10, 0.92)
        c.paint(cov(lash, px), col["lash"])
        flick = sd_ellipse(u, v, 0.89, 0.70, 0.065, 0.024)
        c.paint(cov(flick, px), col["lash"])
        low = sd_arc(u, v, 0.5, 1.02, 0.845, 0.022, 0.58, 0.86)
        c.paint(cov(low, px) * 0.85, col["lash"])
    elif name == "eye_closed":
        c.paint(cov(sd_arc(u, v, 0.5, 0.80, 0.42, 0.06, 0.13, 0.87), px), col["lash"])
        c.paint(cov(sd_ellipse(u, v, 0.86, 0.47, 0.06, 0.022), px), col["lash"])
    elif name == "eye_happy":
        c.paint(cov(sd_arc(u, v, 0.5, 0.12, 0.40, 0.07, 0.16, 0.84), px), col["lash"])
    elif name == "brow":
        thick = 0.13 - 0.07 * u
        c.paint(cov(sd_arc(u, v, 0.5, -0.75, 1.20, thick, 0.10, 0.90), px), col["brow"])
    elif name == "mouth_neutral":
        c.paint(cov(sd_arc(u, v, 0.5, 0.92, 0.42, 0.07, 0.33, 0.67), px), col["mouth_line"])
    elif name in ("mouth_aa", "mouth_happy", "mouth_ih", "mouth_ee", "mouth_ou", "mouth_oh", "mouth_angry"):
        shapes = {
            "mouth_aa": (0.5, 0.48, 0.22, 0.24, 0.62, 0.0),
            "mouth_happy": (0.5, 0.52, 0.27, 0.26, 0.56, 0.0),
            "mouth_ih": (0.5, 0.5, 0.24, 0.09, 1.0, 0.45),
            "mouth_ee": (0.5, 0.5, 0.27, 0.12, 1.0, 0.45),
            "mouth_ou": (0.5, 0.5, 0.11, 0.11, 1.0, 0.0),
            "mouth_oh": (0.5, 0.5, 0.15, 0.20, 1.0, 0.0),
            "mouth_angry": (0.5, 0.46, 0.22, 0.12, 1.0, 0.5),
        }
        cx, cy, rx, ry, flat_top, teeth = shapes[name]
        d = sd_ellipse(u, v, cx, cy, rx, ry)
        if flat_top < 1.0:
            d = np.maximum(d, v - flat_top)
        a = cov(d, px)
        c.paint(a, col["mouth_in"])
        if name in ("mouth_aa", "mouth_happy"):
            c.paint(cov(sd_ellipse(u, v, cx, cy - ry * 0.75, rx * 0.6, ry * 0.45), px) * a, col["tongue"])
        if teeth:
            c.paint(a * cov((cy + teeth * ry * 0.5) - v, px), col["teeth"])
        c.paint(cov(np.abs(d) - 0.012, px), col["mouth_line"])
    elif name == "mouth_sad":
        c.paint(cov(sd_arc(u, v, 0.5, 0.10, 0.40, 0.07, 0.35, 0.65), px), col["mouth_line"])
    elif name == "nose":
        c.paint(cov(sd_ellipse(u, v, 0.5, 0.5, 0.16, 0.10), px) * 0.75, col["nose"])
    elif name == "blush":
        r = np.sqrt(((u - 0.5) / 0.46) ** 2 + ((v - 0.5) / 0.32) ** 2)
        c.paint(np.clip(1 - r, 0, 1) ** 0.8 * 0.55, col["blush"])
        for k in range(3):
            x0 = 0.32 + 0.16 * k
            line = np.abs((u - x0) + 0.5 * (v - 0.5)) - 0.012
            line = np.maximum(line, np.abs(v - 0.5) - 0.13)
            c.paint(cov(line, px) * 0.5, col["blush_line"])


def palette(design: dict) -> dict:
    col = design.get("colors", {})

    def h(key, default):
        return hex_rgb(col.get(key, default))

    eye = h("eye", "#7a4a2a")
    hair = h("hair", "#3b2a24")
    skin = h("skin", "#ffe3cf")
    return {
        "skin": skin, "eye_white": np.array([0.98, 0.98, 1.0]),
        "eye_dark": np.clip(eye * 0.42, 0, 1), "eye_light": np.clip(eye * 1.25 + 0.08, 0, 1),
        "lid_shadow": np.array([0.82, 0.80, 0.90]),
        "lash": np.clip(hair * 0.45, 0, 1), "brow": np.clip(hair * 0.8, 0, 1),
        "mouth_line": np.array([0.42, 0.18, 0.16]), "mouth_in": np.array([0.45, 0.12, 0.14]),
        "tongue": np.array([0.90, 0.47, 0.48]), "teeth": np.array([1.0, 1.0, 1.0]),
        "nose": np.clip(skin * np.array([0.88, 0.74, 0.68]), 0, 1),
        "blush": np.array([1.0, 0.55, 0.55]), "blush_line": np.array([0.95, 0.45, 0.45]),
    }


def draw_atlas(design: dict) -> tuple[np.ndarray, dict]:
    """アトラス画像 (h, w, 4)（上の行が画像の上）と、各マスの UV 範囲 {名前: (u0, v0, u1, v1)}。"""
    col = palette(design)
    n = CELL * SS
    big = np.zeros((GRID * n, GRID * n, 4))
    uvs = {}
    for k, name in enumerate(CELLS):
        r, cidx = divmod(k, GRID)
        c = Canvas(n, col["skin"])
        draw_cell(name, c, col)
        y0 = r * n
        big[y0:y0 + n, cidx * n:(cidx + 1) * n, :3] = c.rgb
        big[y0:y0 + n, cidx * n:(cidx + 1) * n, 3] = c.a
        # UV は下から上。行 r は画像の上から数えるので反転する。半画素内側に寄せてにじみを防ぐ
        e = 1.0 / (GRID * CELL)
        uvs[name] = (cidx / GRID + e, 1.0 - (r + 1) / GRID + e, (cidx + 1) / GRID - e, 1.0 - r / GRID - e)
    small = big.reshape(GRID * CELL, SS, GRID * CELL, SS, 4).mean(axis=(1, 3))
    # 透明な画素の色は肌色にしておく（縮小・ミップマップで縁が暗くにじむのを防ぐ）
    rgb = np.where(small[..., 3:4] > 1e-4, small[..., :3], col["skin"])
    return np.concatenate([np.clip(rgb, 0, 1), small[..., 3:4]], axis=2), uvs


# ---------------------------------------------------------------------
# デカールの配置と表情
# ---------------------------------------------------------------------
def decal_layout(L: dict, design: dict) -> list[dict]:
    """左側（+X）の部品と中央の部品。right=True のものは X を反転して右側にも置く。"""
    f = dict(FACE_DEFAULTS)
    f.update({k: float(v) for k, v in design.get("face", {}).items() if k in f})
    H, chin, ez = L["H"], L["chin"], L["eye_z"]
    ex = f["eye_spacing"] / 2 * H
    ew, eh = f["eye_width"] * H, f["eye_height"] * H
    return [
        {"name": "nose", "cell": "nose", "c": (0.0, chin + f["nose_height"] * H), "size": (0.06 * H, 0.04 * H),
         "pair": False, "show": True},
        {"name": "blush", "cell": "blush", "c": (ex + 0.03 * H, ez - 0.14 * H), "size": (0.17 * H, 0.08 * H),
         "pair": True, "show": False},
        {"name": "brow", "cell": "brow", "c": (ex - 0.005 * H, ez + f["brow_raise"] * H), "size": (0.21 * H, 0.10 * H),
         "pair": True, "show": True},
        {"name": "eye", "cell": "eye_open", "c": (ex, ez), "size": (ew, eh), "pair": True, "show": True},
        {"name": "eye_closed", "cell": "eye_closed", "c": (ex, ez - 0.05 * eh), "size": (ew, eh * 0.6),
         "pair": True, "show": False},
        {"name": "eye_happy", "cell": "eye_happy", "c": (ex, ez - 0.02 * eh), "size": (ew * 0.95, eh * 0.6),
         "pair": True, "show": False},
        {"name": "mouth", "cell": "mouth_neutral", "c": (0.0, chin + f["mouth_height"] * H),
         "size": (0.20 * H, 0.12 * H), "pair": False, "show": True},
        *[{"name": m, "cell": m, "c": (0.0, chin + f["mouth_height"] * H - 0.01 * H), "size": (0.20 * H, 0.14 * H),
           "pair": False, "show": False}
          for m in ["mouth_aa", "mouth_ih", "mouth_ou", "mouth_ee", "mouth_oh", "mouth_happy", "mouth_sad",
                    "mouth_angry"]],
    ]


# 表情 → {デカール名: 変形}。変形: ("show",) / ("hide",) / ("squash", 残す割合) /
#   ("scale", 倍率) / ("move", dx[頭の高さ比], dz) / ("rotate", 度（内側が下がる向きが正）)
EXPRESSIONS = {
    "blink": {"eye": [("squash", 0.0)], "eye_closed": [("show",)]},
    "happy": {"eye": [("squash", 0.0)], "eye_happy": [("show",)], "mouth": [("hide",)],
              "mouth_happy": [("show",)], "brow": [("move", 0.0, 0.02)], "blush": [("show",)]},
    "angry": {"brow": [("rotate", 16.0), ("move", 0.0, -0.025)], "eye": [("squash", 0.82)],
              "mouth": [("hide",)], "mouth_angry": [("show",)]},
    "sad": {"brow": [("rotate", -14.0), ("move", 0.0, 0.015)], "eye": [("squash", 0.85)],
            "mouth": [("hide",)], "mouth_sad": [("show",)]},
    "relaxed": {"eye": [("squash", 0.55)], "brow": [("move", 0.0, -0.005)]},
    "surprised": {"eye": [("scale", 1.1)], "brow": [("move", 0.0, 0.05)], "mouth": [("hide",)],
                  "mouth_ou": [("show",)]},
    "aa": {"mouth": [("hide",)], "mouth_aa": [("show",)]},
    "ih": {"mouth": [("hide",)], "mouth_ih": [("show",)]},
    "ou": {"mouth": [("hide",)], "mouth_ou": [("show",)]},
    "ee": {"mouth": [("hide",)], "mouth_ee": [("show",)]},
    "oh": {"mouth": [("hide",)], "mouth_oh": [("show",)]},
}
OVERRIDES = {  # VRM の override 設定（感情表情はまばたき・口を止める）
    "happy": ("block", "block"), "angry": ("block", "block"), "sad": ("block", "block"),
    "relaxed": ("block", "none"), "surprised": ("block", "block"),
}


def decal_grid(d: dict, nx: int = 7, nz: int = 7):
    """板の格子: 局所座標 (s, t)[m] と UV（右側用は左右反転を呼び出し側で行う）。"""
    w, h = d["size"]
    s = np.linspace(-w / 2, w / 2, nx)
    t = np.linspace(-h / 2, h / 2, nz)
    S, T = np.meshgrid(s, t)
    faces = []
    for j in range(nz - 1):
        for i in range(nx - 1):
            a = j * nx + i
            faces.append((a, a + 1, a + nx + 1, a + nx))
    return np.stack([S.ravel(), T.ravel()], axis=1), faces


def apply_ops(st: np.ndarray, d: dict, ops: list, H: float) -> np.ndarray:
    st = st.copy()
    h = d["size"][1]
    for op in ops:
        kind = op[0]
        if kind == "hide":
            st[:] = 0.0
        elif kind == "squash":
            base = -0.30 * h
            st[:, 1] = base + (st[:, 1] - base) * op[1]
        elif kind == "scale":
            st *= op[1]
        elif kind == "move":
            st[:, 0] += op[1] * H
            st[:, 1] += op[2] * H
        elif kind == "rotate":
            a = math.radians(op[1])
            c, s = math.cos(a), math.sin(a)
            st = st @ np.array([[c, s], [-s, c]])
    return st


def all_states(L: dict, design: dict):
    """全デカールの平面座標（基本形と各表情）を返す。

    戻り値: decals（並び順）, faces, uvs, base(n,2), {表情: (n,2)}
    平面座標は (x, z)[m]。右側の部品は X を反転し、局所の変形も鏡像になる。
    """
    H = L["H"]
    layout = decal_layout(L, design)
    order = []
    for d in layout:
        order.append((d, 1.0))
        if d["pair"]:
            order.append((d, -1.0))
    pts_base, faces, uv_cells, keys = [], [], [], {e: [] for e in EXPRESSIONS}
    n0 = 0
    for d, side in order:
        st, fc = decal_grid(d)
        faces.extend(tuple(i + n0 for i in f) for f in fc)
        n0 += len(st)
        w, h = d["size"]
        uu = (st[:, 0] / w + 0.5)
        vv = (st[:, 1] / h + 0.5)
        if side < 0:
            uu = 1.0 - uu
        uv_cells.append((d["cell"], np.stack([uu, vv], axis=1)))
        cx, cz = d["c"]

        def place(local, _cx=cx, _cz=cz, _side=side):
            return np.stack([_side * (_cx + local[:, 0]), _cz + local[:, 1]], axis=1)

        base_local = st if d["show"] else apply_ops(st, d, [("hide",)], H)
        pts_base.append(place(base_local))
        for e, table in EXPRESSIONS.items():
            ops = table.get(d["name"])
            if ops is None:
                keys[e].append(place(base_local))
            else:
                start = st if (d["show"] or ops[0][0] == "show") else base_local
                ops2 = [o for o in ops if o[0] != "show"]
                keys[e].append(place(apply_ops(start, d, ops2, H)))
    return order, faces, uv_cells, np.vstack(pts_base), {e: np.vstack(v) for e, v in keys.items()}
