"""形状の基本部品: 部品メッシュ、ロフト（輪の連なり）、変形球、ウェイト計算。

座標系は Blender と同じ: +X = キャラの左手側、-Y = 正面、+Z = 上。単位は m。
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np


def smoothstep(e0: float, e1: float, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def normalize(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


# ---------------------------------------------------------------------
# 部品メッシュ
# ---------------------------------------------------------------------
@dataclass
class Part:
    """1 つの部品（Blender では 1 オブジェクトになる）。"""

    name: str
    material: str                    # "Body" / "Hair" / "Face"
    color: str = ""                  # パレットの色名（material が Body/Hair のとき）
    verts: list = field(default_factory=list)      # [np.array(3)]
    faces: list = field(default_factory=list)      # [(i, j, k[, l])]
    weights: list = field(default_factory=list)    # 頂点ごとの {bone: w}
    uvs: list | None = None                         # 面の角ごとの UV（None ならパレット）

    def add(self, pts: np.ndarray, weights) -> int:
        base = len(self.verts)
        pts = np.asarray(pts, dtype=np.float64).reshape(-1, 3)
        self.verts.extend(pts)
        if isinstance(weights, dict) or weights is None:
            self.weights.extend([dict(weights or {})] * len(pts))
        else:
            self.weights.extend(weights)
        return base

    def merge(self, other: Part) -> None:
        base = len(self.verts)
        self.verts.extend(other.verts)
        self.weights.extend(other.weights)
        self.faces.extend(tuple(i + base for i in f) for f in other.faces)

    def array(self) -> np.ndarray:
        return np.array(self.verts, dtype=np.float64).reshape(-1, 3)

    def tris(self) -> int:
        return sum(len(f) - 2 for f in self.faces)

    def mirrored(self, name: str) -> Part:
        """X を反転した複製（左→右）。ボーン名の Left/Right も入れ替える。"""
        p = Part(name, self.material, self.color)
        p.verts = [np.array([-v[0], v[1], v[2]]) for v in self.verts]
        p.faces = [tuple(reversed(f)) for f in self.faces]
        p.weights = [{swap_lr(k): w for k, w in d.items()} for d in self.weights]
        return p


def swap_lr(bone: str) -> str:
    if bone.startswith("Left"):
        return "Right" + bone[4:]
    if bone.startswith("Right"):
        return "Left" + bone[5:]
    return bone


# ---------------------------------------------------------------------
# ロフト: 輪（同じ点数の閉曲線）を順につないで筒を作る
# ---------------------------------------------------------------------
def loft(part: Part, rings: list[np.ndarray], ring_weights: list[dict],
         cap_start: np.ndarray | None = None, cap_end: np.ndarray | None = None,
         closed_path: bool = False) -> None:
    """rings[k] は (n,3)。cap_* に点を渡すとその点で筒の端を閉じる。"""
    n = len(rings[0])
    idx = []
    for r, w in zip(rings, ring_weights, strict=True):
        idx.append(part.add(r, w))
    m = len(rings)
    last = m if closed_path else m - 1
    for k in range(last):
        a, b = idx[k], idx[(k + 1) % m]
        for i in range(n):
            j = (i + 1) % n
            part.faces.append((a + i, a + j, b + j, b + i))
    if cap_start is not None:
        c = part.add(cap_start, ring_weights[0])
        a = idx[0]
        for i in range(n):
            part.faces.append((c, a + (i + 1) % n, a + i))
    if cap_end is not None:
        c = part.add(cap_end, ring_weights[-1])
        a = idx[-1]
        for i in range(n):
            part.faces.append((c, a + i, a + (i + 1) % n))


def frame_ring(center, u, v, ru_pos, ru_neg, rv_pos, rv_neg, n: int, power: float = 2.0,
               theta0: float = 0.0) -> np.ndarray:
    """中心 center、平面の軸 u, v の非対称な超楕円の輪（n 点）。

    power=2 で楕円、大きいほど角ばる。ru_pos/ru_neg は u の正/負側の半径。
    """
    center, u, v = (np.asarray(x, dtype=np.float64) for x in (center, u, v))
    t = theta0 + 2.0 * math.pi * np.arange(n) / n
    c, s = np.cos(t), np.sin(t)
    e = 2.0 / power
    cu = np.sign(c) * np.abs(c) ** e
    sv = np.sign(s) * np.abs(s) ** e
    ru = np.where(cu >= 0, ru_pos, ru_neg)
    rv = np.where(sv >= 0, rv_pos, rv_neg)
    return center + np.outer(cu * ru, u) + np.outer(sv * rv, v)


def path_frames(points: np.ndarray, up_hint: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """折れ線に沿った (接線, 法線, 従法線)。法線は up_hint にできるだけ近づける。"""
    p = np.asarray(points, dtype=np.float64)
    t = np.gradient(p, axis=0)
    t = normalize(t)
    up = np.broadcast_to(np.asarray(up_hint, dtype=np.float64), p.shape)
    nrm = up - t * np.sum(up * t, axis=1, keepdims=True)
    nrm = normalize(nrm)
    b = np.cross(t, nrm)
    return t, nrm, b


# ---------------------------------------------------------------------
# 変形球（頭・耳など）
# ---------------------------------------------------------------------
def uv_sphere(nlat: int, nlon: int) -> tuple[np.ndarray, list, np.ndarray]:
    """単位球。経度 0 が正面（-Y）。戻り値: 頂点, 面, 各頂点の (緯度, 経度)。"""
    pts, ll = [], []
    pts.append([0.0, 0.0, -1.0])
    ll.append([-math.pi / 2, 0.0])
    for i in range(1, nlat):
        lat = -math.pi / 2 + math.pi * i / nlat
        for j in range(nlon):
            lon = 2.0 * math.pi * j / nlon
            pts.append([math.cos(lat) * math.sin(lon), -math.cos(lat) * math.cos(lon), math.sin(lat)])
            ll.append([lat, lon])
    pts.append([0.0, 0.0, 1.0])
    ll.append([math.pi / 2, 0.0])
    faces = []
    top = len(pts) - 1

    def ring(i):
        return 1 + (i - 1) * nlon

    for j in range(nlon):
        faces.append((0, ring(1) + (j + 1) % nlon, ring(1) + j))
    for i in range(1, nlat - 1):
        a, b = ring(i), ring(i + 1)
        for j in range(nlon):
            k = (j + 1) % nlon
            faces.append((a + j, a + k, b + k, b + j))
    a = ring(nlat - 1)
    for j in range(nlon):
        faces.append((a + j, a + (j + 1) % nlon, top))
    return np.array(pts), faces, np.array(ll)


# ---------------------------------------------------------------------
# ウェイト
# ---------------------------------------------------------------------
def seg_distance(p: np.ndarray, a: np.ndarray, b: np.ndarray) -> np.ndarray:
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(float(ab @ ab), 1e-12), 0.0, 1.0)
    return np.linalg.norm(p - (a + np.outer(t, ab)), axis=1)


def envelope_weights(points: np.ndarray, bones: dict, allowed: list[str], power: float = 4.0,
                     top: int = 3) -> list[dict]:
    """ボーン線分までの距離で滑らかにウェイトを配る（近いほど強い）。"""
    pts = np.asarray(points, dtype=np.float64).reshape(-1, 3)
    d = np.stack([seg_distance(pts, *bones[b]) for b in allowed], axis=1)
    w = 1.0 / np.maximum(d, 1e-3) ** power
    out = []
    for row in w:
        order = np.argsort(-row)[:top]
        s = row[order].sum()
        out.append({allowed[k]: float(row[k] / s) for k in order if row[k] / s > 0.01})
    return out


def chain_weights(s: float, joints: list[tuple[float, str, str, float]], first: str) -> dict:
    """道のり s での連鎖ウェイト。joints = [(関節の位置, 前のボーン, 後のボーン, 混ぜ幅)]。"""
    cur = {first: 1.0}
    for pos, a, b, width in joints:
        t = float(smoothstep(pos - width, pos + width, s))
        if t <= 0.0:
            break
        wa = cur.pop(a, 0.0)
        cur[a] = wa * (1.0 - t)
        cur[b] = cur.get(b, 0.0) + wa * t
    return {k: v for k, v in cur.items() if v > 1e-3}
