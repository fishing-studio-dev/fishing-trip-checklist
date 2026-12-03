"""髪: 頭を覆う帽子状の土台と、毛束（先の尖ったレンズ断面の筒）の組み合わせ。

毛束は頭の表面上の (経度, 緯度) で根元と毛先を指定する。経度 0 = 正面、+90 = キャラの左。
"""

from __future__ import annotations

import numpy as np

from .character import HeadShape
from .geom import Part, frame_ring, loft, normalize, path_frames, uv_sphere

# 毛束: (根元の経度, 根元の緯度, 毛先の経度, 毛先の緯度, 幅[頭の高さ比], 毛先の浮き[頭の高さ比], 左右対称に複製)
STYLES = {
    "boy_short": {
        "cap_offset": 0.035,           # 土台の厚み（頭の高さ比）
        "hairline_front": 18.0,        # 生え際の緯度（正面）
        "hairline_side": -12.0,        # 生え際の緯度（横）
        "hairline_back": -38.0,        # 生え際の緯度（後ろ）
        "clumps": [
            # 前髪
            (0, 62, 0, -2, 0.30, 0.05, False),
            (14, 60, 20, 2, 0.28, 0.05, True),
            (30, 55, 40, 6, 0.27, 0.05, True),
            (6, 66, 8, 8, 0.22, 0.06, True),
            # 横（もみあげ）
            (60, 40, 70, -22, 0.30, 0.04, True),
            (78, 30, 90, -16, 0.30, 0.05, True),
            (100, 32, 112, -22, 0.30, 0.06, True),
            # 後ろ
            (130, 40, 140, -42, 0.34, 0.07, True),
            (155, 42, 160, -50, 0.36, 0.06, True),
            (180, 45, 180, -52, 0.36, 0.06, False),
            # 頭頂・つむじ（外向きに跳ねる）
            (90, 70, 125, 22, 0.32, 0.14, True),
            (160, 72, 175, 18, 0.34, 0.12, True),
            (40, 78, 70, 40, 0.30, 0.12, True),
            # アホ毛
            (10, 86, -25, 90, 0.07, 0.25, False),
        ],
    },
}


def hairline_lat(lon_deg: np.ndarray, style: dict) -> np.ndarray:
    """経度ごとの生え際の緯度（正面→横→後ろを滑らかにつなぐ）。"""
    a = np.radians(np.abs(((np.asarray(lon_deg) + 180.0) % 360.0) - 180.0))
    f, s, b = style["hairline_front"], style["hairline_side"], style["hairline_back"]
    t = a / np.pi  # 0=正面, 0.5=横, 1=後ろ
    front_side = f + (s - f) * np.clip(t / 0.5, 0, 1) ** 1.5
    side_back = s + (b - s) * np.clip((t - 0.5) / 0.5, 0, 1) ** 1.2
    return np.where(t < 0.5, front_side, side_back)


def build_cap(head: HeadShape, style: dict) -> Part:
    H = head.H
    p = Part("HairCap", "Hair", "hair")
    nlat, nlon = 18, 40
    lons = np.linspace(0, 360, nlon, endpoint=False)
    edge = hairline_lat(lons, style)
    rings = []
    for i in range(nlat + 1):
        t = i / nlat
        lat = edge + (89.0 - edge) * t
        d = HeadShape.direction(lons, lat)
        rings.append(head.point(d, style["cap_offset"] * H * (0.4 + 0.6 * np.sqrt(t))))
    loft(p, rings, [{"Head": 1.0}] * len(rings), cap_end=head.point(np.array([[0, 0, 1.0]]),
                                                                    style["cap_offset"] * H)[0])
    # 帽子の縁を内側に折り返して厚みを見せる
    inner = head.point(HeadShape.direction(lons, edge + 2.0), -0.004 * H)
    base_outer = 0
    n = nlon
    b_in = p.add(inner, {"Head": 1.0})
    for i in range(n):
        j = (i + 1) % n
        p.faces.append((b_in + i, b_in + j, base_outer + j, base_outer + i))
    return p


def clump(head: HeadShape, lon0, lat0, lon1, lat1, width, lift, H, rings_n: int = 11, seg: int = 10) -> Part:
    """根元 (lon0, lat0) から毛先 (lon1, lat1) へ、頭の表面に沿って伸びる毛束。"""
    p = Part("Clump", "Hair", "hair")
    t = np.linspace(0.0, 1.0, rings_n)
    lon = lon0 + (lon1 - lon0) * t
    lat = lat0 + (lat1 - lat0) * t
    base_off = 0.03 * H
    off = base_off + lift * H * t ** 1.6 + 0.012 * H * np.sin(np.pi * t)
    d = HeadShape.direction(lon, lat)
    pts = head.point(d, off)
    nrm = head.normal(d)
    tan, _, _ = path_frames(pts, np.array([0, 0, 1.0]))
    w = width * H * (1.0 - t) ** 0.75 * (0.75 + 0.5 * np.sin(np.pi * np.minimum(t * 1.4, 1.0)))
    th_out = w * 0.42
    th_in = w * 0.12
    rings = []
    for i in range(rings_n):
        n_i = normalize(nrm[i] - tan[i] * float(nrm[i] @ tan[i]))
        b_i = np.cross(tan[i], n_i)
        rings.append(frame_ring(pts[i], b_i, n_i, max(w[i], 1e-4), max(w[i], 1e-4),
                                max(th_out[i], 1e-4), max(th_in[i], 1e-4), seg))
    tip = pts[-1] + tan[-1] * 0.06 * H * width / 0.3
    loft(p, rings[:-1], [{"Head": 1.0}] * (rings_n - 1), cap_start=pts[0] - tan[0] * 0.01 * H, cap_end=tip)
    return p


def build_hair(head: HeadShape, style_name: str) -> Part:
    style = STYLES[style_name]
    H = head.H
    hair = build_cap(head, style)
    hair.name = "Hair"
    for lon0, lat0, lon1, lat1, width, lift, mirror in style["clumps"]:
        c = clump(head, lon0, lat0, lon1, lat1, width, lift, H)
        hair.merge(c)
        if mirror:
            hair.merge(clump(head, -lon0, lat0, -lon1, lat1, width, lift, H))
    return hair


__all__ = ["STYLES", "build_hair", "uv_sphere"]
