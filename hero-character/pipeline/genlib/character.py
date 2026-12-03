"""仕様書の数値から、骨格と体・服・頭の部品を組み立てる（髪と顔は別ファイル）。

すべての寸法は「頭の高さ（顎〜頭頂）」を単位にした比で spec に書き、ここで m に直す。
目標値（身長・頭身・目の高さ・股関節・肩幅）は寸法の計算に直接使うので、
作った時点で目標どおりになる。計測（review_render.py）はそれを独立に確かめる。
"""

from __future__ import annotations

import math

import numpy as np

from .geom import (Part, chain_weights, envelope_weights, frame_ring, loft, normalize, smoothstep,
                   uv_sphere)

X = np.array([1.0, 0.0, 0.0])
Y = np.array([0.0, 1.0, 0.0])
Z = np.array([0.0, 0.0, 1.0])

# 体型の既定値（頭の高さ = 1 とした比）。spec の [design.body] で上書きできる
BODY_DEFAULTS = {
    "neck_radius": 0.135,
    "shoulder_drop": 0.21,       # 顎から肩関節までの下がり
    "torso_half_width": 0.46,    # 胴（服）の半幅
    "torso_half_depth": 0.32,
    "arm_length": 1.45,          # 肩関節〜指先
    "upper_arm_radius": 0.13,
    "forearm_radius": 0.115,
    "wrist_radius": 0.095,
    "hand_length": 0.34,
    "hand_width": 0.24,
    "leg_gap": 0.24,             # 左右の股関節の間隔
    "thigh_radius": 0.185,
    "knee_radius": 0.14,
    "calf_radius": 0.16,
    "ankle_radius": 0.105,
    "ankle_height": 0.22,        # 床から足首
    "shoe_length": 0.62,
    "shoe_width": 0.33,
    "shoe_height": 0.34,
}

HEAD_DEFAULTS = {
    "width": 0.88,         # 頭の幅（頭の高さ比）
    "depth_front": 0.41,   # 頭蓋の中心から前・後ろまで
    "depth_back": 0.47,
    "cranium": 0.45,       # 頭蓋の中心から頭頂まで
    "jaw_front": 0.56,     # 頭蓋の中心から顎先まで（正面）
    "jaw_back": 0.30,      # 同（後頭部の下）
    "jaw_narrow": 0.30,    # 顎に向かって細くなる度合い
    "chin_forward": 0.05,
    "back_shift": 0.05,    # 頭全体を後ろへずらす（首が頭の真下に来るように）
}


def merged(defaults: dict, over: dict | None) -> dict:
    out = dict(defaults)
    for k, v in (over or {}).items():
        if k in out:
            out[k] = float(v)
    return out


# ---------------------------------------------------------------------
# 骨格の配置
# ---------------------------------------------------------------------
def build_layout(spec: dict) -> dict:
    t = spec["target"]
    design = spec.get("design", {})
    b = merged(BODY_DEFAULTS, design.get("body"))
    height = float(t["height_m"])
    H = height / float(t["head_count"])
    chin = height - H
    L = {"height": height, "H": H, "chin": chin, "top": height, "body": b,
         "eye_z": chin + float(t["eye_center"]) * H,
         "hip_z": float(t["hip_joint"]) * height,
         "shoulder_x": float(t["shoulder_width_heads"]) * H / 2.0}
    L["shoulder_z"] = chin - b["shoulder_drop"] * H
    L["ankle_z"] = b["ankle_height"] * H
    L["leg_x"] = b["leg_gap"] * H / 2.0
    L["knee_z"] = L["ankle_z"] + 0.48 * (L["hip_z"] - L["ankle_z"])
    arm = b["arm_length"] * H
    hand = b["hand_length"] * H
    upper = (arm - hand) * 0.53
    sx, sz = L["shoulder_x"], L["shoulder_z"]
    L["elbow_x"] = sx + upper
    L["wrist_x"] = sx + arm - hand
    L["finger_x"] = sx + arm

    hz, lx, az = L["hip_z"], L["leg_x"], L["ankle_z"]
    pelvis = hz + 0.05 * H / 0.29 * 0.29  # 股関節の少し上
    chest = sz - 0.20 * H
    neck0 = sz + 0.03 * H
    head0 = chin + 0.08 * H
    toe_y = -0.62 * b["shoe_length"] * H
    bones = {  # name: (head, tail, parent)
        "Hips": ((0, 0, pelvis), (0, 0, pelvis + 0.3 * (chest - pelvis)), None),
        "Spine": ((0, 0, pelvis + 0.3 * (chest - pelvis)), (0, 0, chest), "Hips"),
        "Chest": ((0, 0, chest), (0, 0, neck0), "Spine"),
        "Neck": ((0, 0, neck0), (0, 0, head0), "Chest"),
        "Head": ((0, 0, head0), (0, 0, L["top"]), "Neck"),
        "LeftShoulder": ((0.25 * sx, 0, sz + 0.02 * H), (sx, 0, sz), "Chest"),
        "LeftUpperArm": ((sx, 0, sz), (L["elbow_x"], 0, sz), "LeftShoulder"),
        "LeftLowerArm": ((L["elbow_x"], 0, sz), (L["wrist_x"], 0, sz), "LeftUpperArm"),
        "LeftHand": ((L["wrist_x"], 0, sz), (L["finger_x"] - 0.25 * hand, 0, sz), "LeftLowerArm"),
        "LeftUpperLeg": ((lx, 0, hz), (lx, 0, L["knee_z"]), "Hips"),
        "LeftLowerLeg": ((lx, 0, L["knee_z"]), (lx, 0, az), "LeftUpperLeg"),
        "LeftFoot": ((lx, 0, az), (lx, 0.6 * toe_y, 0.07 * H), "LeftLowerLeg"),
        "LeftToes": ((lx, 0.6 * toe_y, 0.07 * H), (lx, toe_y, 0.07 * H), "LeftFoot"),
    }
    for name in list(bones):
        if name.startswith("Left"):
            h, tl, par = bones[name]
            bones["Right" + name[4:]] = ((-h[0], h[1], h[2]), (-tl[0], tl[1], tl[2]),
                                         ("Right" + par[4:]) if par and par.startswith("Left") else par)
    L["bones"] = {k: (np.array(v[0], float), np.array(v[1], float), v[2]) for k, v in bones.items()}
    return L


def seg(L: dict, name: str) -> tuple[np.ndarray, np.ndarray]:
    h, t, _ = L["bones"][name]
    return h, t


# ---------------------------------------------------------------------
# 頭の形（変形球）
# ---------------------------------------------------------------------
class HeadShape:
    """単位球の点 → 頭の表面。経度 0 が正面。顎と頭頂が目標の高さに来るよう正規化する。"""

    def __init__(self, L: dict, cfg: dict | None = None):
        c = merged(HEAD_DEFAULTS, cfg)
        self.c = c
        H = L["H"]
        self.H = H
        # 正規化前（頭蓋の中心が原点、単位は頭の高さ）の顎と頭頂を測って倍率を決める
        pts, _, _ = uv_sphere(96, 128)
        raw = self._raw(pts)
        front = raw[(np.abs(raw[:, 0]) < 0.02) & (raw[:, 1] < 0)]
        chin_raw = float(front[:, 2].min())
        top_raw = float(raw[:, 2].max())
        self.k = H / (top_raw - chin_raw)
        self.offset = np.array([0.0, c["back_shift"] * H, L["chin"] - chin_raw * self.k])
        self.center = self.offset.copy()

    def _raw(self, p: np.ndarray) -> np.ndarray:
        c = self.c
        p = np.asarray(p, dtype=np.float64).reshape(-1, 3)
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        ax = c["width"] / 2.0
        up = z >= 0
        s = np.clip(-z, 0.0, 1.0)
        f = smoothstep(0.5, -0.7, y)
        zs = c["jaw_back"] + (c["jaw_front"] - c["jaw_back"]) * f
        X_ = ax * x * np.where(up, 1.0, 1.0 - c["jaw_narrow"] * s ** 2.4)
        yf = np.where(up, c["depth_front"], c["depth_front"] * (1.0 - 0.35 * s ** 2))
        yb = np.where(up, c["depth_back"], c["depth_back"] * (1.0 - 0.30 * s))
        Y_ = y * np.where(y < 0, yf, yb) - np.where(up, 0.0, c["chin_forward"] * s ** 2)
        Z_ = np.where(up, c["cranium"] * z, z * zs)
        return np.stack([X_, Y_, Z_], axis=1)

    def point(self, p: np.ndarray, offset: float | np.ndarray = 0.0) -> np.ndarray:
        """単位球の点 p（(n,3)）→ ワールド座標。offset[m] だけ外側（法線方向）にずらす。"""
        p = normalize(np.asarray(p, dtype=np.float64).reshape(-1, 3))
        base = self._raw(p) * self.k + self.offset
        if np.all(np.asarray(offset) == 0):
            return base
        return base + self.normal(p) * np.asarray(offset, dtype=np.float64).reshape(-1, 1)

    def normal(self, p: np.ndarray) -> np.ndarray:
        p = normalize(np.asarray(p, dtype=np.float64).reshape(-1, 3))
        ref = np.where(np.abs(p[:, 2:3]) > 0.95, X, Z)
        e1 = normalize(np.cross(ref, p))
        e2 = np.cross(p, e1)
        eps = 1e-4
        b = self._raw(p)
        d1 = self._raw(normalize(p + eps * e1)) - b
        d2 = self._raw(normalize(p + eps * e2)) - b
        n = normalize(np.cross(d1, d2))
        sign = np.sign(np.sum(n * b, axis=1, keepdims=True))
        sign[sign == 0] = 1.0
        return n * sign

    @staticmethod
    def direction(lon_deg, lat_deg) -> np.ndarray:
        lon = np.radians(np.asarray(lon_deg, dtype=np.float64))
        lat = np.radians(np.asarray(lat_deg, dtype=np.float64))
        return np.stack([np.cos(lat) * np.sin(lon), -np.cos(lat) * np.cos(lon), np.sin(lat)], axis=-1)


def build_head(L: dict, head: HeadShape) -> Part:
    p = Part("Head", "Body", "skin")
    pts, faces, _ = uv_sphere(28, 40)
    p.add(head.point(pts), {"Head": 1.0})
    p.faces.extend(faces)
    return p


def build_ears(L: dict, head: HeadShape) -> Part:
    H = L["H"]
    p = Part("Ears", "Body", "skin")
    # 頭の横の表面で、目の少し下の高さの点を探す
    lats = np.linspace(-60, 30, 400)
    side = head.point(HeadShape.direction(np.full_like(lats, 90.0), lats))
    k = int(np.argmin(np.abs(side[:, 2] - (L["eye_z"] - 0.03 * H))))
    root = side[k] + np.array([-0.012 * H, 0.02 * H, 0.0])
    pts, faces, _ = uv_sphere(8, 12)
    ear = pts * np.array([0.045 * H, 0.07 * H, 0.115 * H])
    tilt = math.radians(-12)  # 上が後ろに傾く
    rot = np.array([[1, 0, 0], [0, math.cos(tilt), -math.sin(tilt)], [0, math.sin(tilt), math.cos(tilt)]])
    ear = ear @ rot.T + root
    left = Part("EarL", "Body", "skin")
    left.add(ear, {"Head": 1.0})
    left.faces.extend(faces)
    p.merge(left)
    p.merge(left.mirrored("EarR"))
    return p


# ---------------------------------------------------------------------
# 体（首・腕・手・脚）
# ---------------------------------------------------------------------
def tube_along(part: Part, pts: np.ndarray, radii: np.ndarray, up: np.ndarray, n: int,
               weights: list[dict], flat: float = 1.0, cap_start: bool = False, cap_end: bool = False,
               radii_v: np.ndarray | None = None) -> None:
    """折れ線 pts に沿った筒。radii は各点の半径（flat で上下方向をつぶす）。"""
    t, nrm, b = path_frames_simple(pts, up)
    rv = radii * flat if radii_v is None else radii_v
    rings = [frame_ring(pts[i], b[i], nrm[i], radii[i], radii[i], rv[i], rv[i], n) for i in range(len(pts))]
    cs = pts[0] - t[0] * radii[0] * 0.5 if cap_start else None
    ce = pts[-1] + t[-1] * radii[-1] * 0.6 if cap_end else None
    loft(part, rings, weights, cs, ce)


def path_frames_simple(pts, up):
    from .geom import path_frames
    return path_frames(np.asarray(pts, dtype=np.float64), up)


def build_neck(L: dict) -> Part:
    H = L["H"]
    r = L["body"]["neck_radius"] * H
    p = Part("Neck", "Body", "skin")
    zs = np.linspace(L["shoulder_z"] - 0.02 * H, L["chin"] + 0.12 * H, 6)
    pts = np.stack([np.zeros_like(zs), np.full_like(zs, 0.03 * H), zs], axis=1)
    radii = np.full(len(zs), r)
    w = [chain_weights(z, [(L["shoulder_z"] + 0.04 * H, "Chest", "Neck", 0.04 * H)], "Chest") for z in zs]
    tube_along(p, pts, radii, -Y, 16, w)
    return p


def interp(x, xs, ys):
    return np.interp(x, xs, ys)


def build_arm(L: dict) -> tuple[Part, Part]:
    """左腕（肌）と左手。右は鏡像で作る。"""
    H, b = L["H"], L["body"]
    sx, sz = L["shoulder_x"], L["shoulder_z"]
    ex, wx = L["elbow_x"], L["wrist_x"]
    xs = np.linspace(sx - 0.10 * H, wx + 0.01 * H, 14)
    r = interp(xs, [sx - 0.1 * H, sx, (sx + ex) / 2, ex, (ex + wx) / 2, wx],
               np.array([b["upper_arm_radius"], b["upper_arm_radius"], b["upper_arm_radius"] * 0.95,
                         b["forearm_radius"] * 0.92, b["forearm_radius"], b["wrist_radius"]]) * H)
    pts = np.stack([xs, np.zeros_like(xs), np.full_like(xs, sz)], axis=1)
    joints = [(sx, "LeftShoulder", "LeftUpperArm", 0.06 * H), (ex, "LeftUpperArm", "LeftLowerArm", 0.07 * H),
              (wx, "LeftLowerArm", "LeftHand", 0.04 * H)]
    w = [chain_weights(x, joints, "LeftShoulder") for x in xs]
    arm = Part("ArmL", "Body", "skin")
    tube_along(arm, pts, r, Z, 14, w, flat=0.92)

    # 手（ミトン型、手のひらは下向き）と親指
    hand = Part("HandL", "Body", "skin")
    hl, hw = b["hand_length"] * H, b["hand_width"] * H
    hx = np.array([0.0, 0.2, 0.45, 0.7, 0.88, 1.0]) * hl + wx
    half_w = np.array([0.55, 0.78, 0.8, 0.76, 0.6, 0.35]) * hw / 2 * 2
    half_t = np.array([0.42, 0.36, 0.33, 0.3, 0.27, 0.2]) * hw
    rings = [frame_ring((x, 0, sz - 0.01 * H), Y, Z, half_w[i], half_w[i], half_t[i], half_t[i], 14, power=2.3)
             for i, x in enumerate(hx)]
    loft(hand, rings, [{"LeftHand": 1.0}] * len(rings), cap_end=np.array([hx[-1] + 0.03 * hl, 0, sz - 0.01 * H]))
    th = np.array([[wx + 0.18 * hl, -0.30 * hw, sz - 0.04 * hw],
                   [wx + 0.34 * hl, -0.62 * hw, sz - 0.10 * hw],
                   [wx + 0.48 * hl, -0.82 * hw, sz - 0.14 * hw]])
    thumb_r = np.array([0.22, 0.2, 0.17]) * hw
    tube_along(hand, th, thumb_r, Z, 10, [{"LeftHand": 1.0}] * 3, flat=0.85, cap_end=True)
    return arm, hand


def build_leg(L: dict) -> Part:
    H, b = L["H"], L["body"]
    lx, hz, kz, az = L["leg_x"], L["hip_z"], L["knee_z"], L["ankle_z"]
    zs = np.linspace(hz - 0.02 * H, az - 0.06 * H, 14)
    r = interp(-zs, [-(hz), -(hz - 0.25 * (hz - kz)), -kz, -(kz - 0.3 * (kz - az)), -az],
               np.array([b["thigh_radius"], b["thigh_radius"] * 0.93, b["knee_radius"], b["calf_radius"],
                         b["ankle_radius"]]) * H)
    pts = np.stack([np.full_like(zs, lx), np.zeros_like(zs), zs], axis=1)
    joints = [(-kz, "LeftUpperLeg", "LeftLowerLeg", 0.07 * H), (-az, "LeftLowerLeg", "LeftFoot", 0.04 * H)]
    w = [chain_weights(-z, joints, "LeftUpperLeg") for z in zs]
    leg = Part("LegL", "Body", "skin")
    tube_along(leg, pts, r, -Y, 14, w)
    return leg


# ---------------------------------------------------------------------
# 服
# ---------------------------------------------------------------------
def build_shirt(L: dict) -> tuple[Part, Part, Part]:
    """T シャツ（胴＋左袖）、襟と袖口の縁取り。"""
    H, b = L["H"], L["body"]
    sz, sx, hz = L["shoulder_z"], L["shoulder_x"], L["hip_z"]
    hw, hd = b["torso_half_width"] * H, b["torso_half_depth"] * H
    # (z, 半幅, 前の奥行き, 後ろの奥行き, 角ばり)
    st = [
        (hz + 0.02 * H, 1.04, 1.08, 1.05, 2.4),
        (hz + 0.20 * H, 0.95, 1.00, 0.92, 2.4),
        (sz - 0.45 * H, 0.97, 1.00, 0.92, 2.5),
        (sz - 0.20 * H, 1.00, 0.98, 0.92, 2.6),
        (sz - 0.02 * H, 0.96, 0.88, 0.85, 2.6),
        (sz + 0.08 * H, 0.80, 0.74, 0.74, 2.4),
        (sz + 0.15 * H, 0.50, 0.58, 0.58, 2.1),
        (sz + 0.18 * H, 0.36, 0.48, 0.48, 2.0),
    ]
    torso = Part("Shirt", "Body", "shirt")
    rings = [frame_ring((0, 0.0, z), X, -Y, hw * w, hw * w, hd * f, hd * bk, 28, power=pw, theta0=0.0)
             for z, w, f, bk, pw in st]
    pts = np.vstack(rings)
    bones = L["bones"]
    segs = {k: (v[0], v[1]) for k, v in bones.items()}
    allowed = ["Hips", "Spine", "Chest", "LeftShoulder", "RightShoulder", "LeftUpperArm", "RightUpperArm"]
    w = envelope_weights(pts, segs, allowed, power=5.0)
    base = torso.add(pts, w)
    n = 28
    for k in range(len(rings) - 1):
        a, c = base + k * n, base + (k + 1) * n
        for i in range(n):
            j = (i + 1) % n
            torso.faces.append((a + i, a + j, c + j, c + i))

    # 袖（肩の内側から二の腕の途中まで）
    ex = L["elbow_x"]
    end = sx + 0.55 * (ex - sx)
    xs = np.array([sx - 0.32 * H, sx - 0.18 * H, sx - 0.05 * H, sx + 0.1 * H, end])
    rs = np.array([0.10, 0.15, 0.175, 0.175, 0.165]) * H
    zc = np.array([sz - 0.02 * H, sz - 0.015 * H, sz - 0.01 * H, sz - 0.005 * H, sz])
    pts_s = np.stack([xs, np.zeros_like(xs), zc], axis=1)
    joints = [(sx - 0.05 * H, "LeftShoulder", "LeftUpperArm", 0.08 * H)]
    sw = [chain_weights(x, joints, "LeftShoulder") for x in xs]
    sleeve = Part("SleeveL", "Body", "shirt")
    tube_along(sleeve, pts_s, rs, Z, 18, sw, flat=0.95)
    torso.merge(sleeve)
    torso.merge(sleeve.mirrored("SleeveR"))

    trim = Part("ShirtTrim", "Body", "trim")
    # 袖口
    tx = np.array([end - 0.035 * H, end + 0.005 * H])
    tr = np.array([0.168, 0.172]) * H
    tw = [chain_weights(x, joints, "LeftShoulder") for x in tx]
    cuff = Part("CuffL", "Body", "trim")
    tube_along(cuff, np.stack([tx, np.zeros(2), np.full(2, sz)], axis=1), tr, Z, 18, tw, flat=0.95)
    trim.merge(cuff)
    trim.merge(cuff.mirrored("CuffR"))
    # 襟（首まわりの輪）
    zc0 = st[-1][0]
    ang = np.linspace(0, 2 * math.pi, 24, endpoint=False)
    rx, ry = hw * st[-1][1], hd * st[-1][2]
    ctr = np.stack([rx * np.sin(ang), -ry * np.cos(ang), np.full_like(ang, zc0)], axis=1)
    tang = normalize(np.roll(ctr, -1, axis=0) - np.roll(ctr, 1, axis=0))
    outward = normalize(np.stack([np.sin(ang) * ry, -np.cos(ang) * rx, np.zeros_like(ang)], axis=1))
    rings = []
    for i in range(len(ang)):
        bi = np.cross(tang[i], outward[i])
        rings.append(frame_ring(ctr[i], outward[i], bi, 0.035 * H, 0.02 * H, 0.03 * H, 0.03 * H, 8))
    cw = [{"Chest": 0.6, "Neck": 0.4}] * len(rings)
    loft(trim, rings, cw, closed_path=True)
    return torso, trim, sleeve


def build_shorts(L: dict) -> Part:
    H, b = L["H"], L["body"]
    hz, lx = L["hip_z"], L["leg_x"]
    hw, hd = b["torso_half_width"] * H, b["torso_half_depth"] * H
    p = Part("Shorts", "Body", "shorts")
    st = [(hz + 0.40 * H, 0.86, 0.86, 0.86), (hz + 0.08 * H, 0.93, 0.90, 0.90), (hz - 0.10 * H, 0.95, 0.9, 0.98)]
    rings = [frame_ring((0, 0, z), X, -Y, hw * w, hw * w, hd * f, hd * bk, 28, power=2.4) for z, w, f, bk in st]
    pts = np.vstack(rings)
    segs = {k: (v[0], v[1]) for k, v in L["bones"].items()}
    allowed = ["Hips", "Spine", "LeftUpperLeg", "RightUpperLeg"]
    w = envelope_weights(pts, segs, allowed, power=5.0)
    base = p.add(pts, w)
    n = 28
    for k in range(len(rings) - 1):
        a, c = base + k * n, base + (k + 1) * n
        for i in range(n):
            j = (i + 1) % n
            p.faces.append((a + i, a + j, c + j, c + i))
    bottom = p.add(np.array([[0, 0.02 * H, hz - 0.16 * H]]), {"Hips": 1.0})
    a = base + (len(rings) - 1) * n
    for i in range(n):
        p.faces.append((bottom, a + i, a + (i + 1) % n))
    # 脚の筒（股関節の内側から裾まで、少し外に開く）
    hem = hz - 0.70 * H
    zs = np.array([hz + 0.05 * H, hz - 0.15 * H, hz - 0.35 * H, hem])
    xs = np.array([lx * 0.85, lx * 1.0, lx * 1.06, lx * 1.12])
    rs = np.array([0.26, 0.255, 0.245, 0.24]) * H
    pts_l = np.stack([xs, np.full_like(xs, 0.01 * H), zs], axis=1)
    joints = [(-(hz - 0.05 * H), "Hips", "LeftUpperLeg", 0.12 * H)]
    lw = [chain_weights(-z, joints, "Hips") for z in zs]
    leg = Part("ShortsLegL", "Body", "shorts")
    tube_along(leg, pts_l, rs, -Y, 22, lw)
    p.merge(leg)
    p.merge(leg.mirrored("ShortsLegR"))
    return p


def build_shoe(L: dict) -> tuple[Part, Part, Part]:
    """左の靴（甲）、靴底、靴下。"""
    H, b = L["H"], L["body"]
    lx, az = L["leg_x"], L["ankle_z"]
    sl, sw, sh = b["shoe_length"] * H, b["shoe_width"] * H / 2, b["shoe_height"] * H
    sole_t = 0.06 * H
    # (y, 半幅, 甲の高さ) 踵→つま先
    st = [(0.24, 0.80, 0.95), (0.12, 0.92, 1.0), (-0.08, 0.98, 0.9), (-0.30, 1.0, 0.72),
          (-0.52, 0.96, 0.56), (-0.66, 0.82, 0.47), (-0.74, 0.55, 0.40)]
    upper = Part("ShoeL", "Body", "shoe")
    rings, ws = [], []
    for y, w, h in st:
        top = sole_t + h * sh
        zc = (sole_t + top) / 2
        rings.append(frame_ring((lx, y * sl, zc), X, Z, sw * w, sw * w, (top - zc), (top - zc) * 1.0, 20, power=2.6))
        ws.append(chain_weights(-y * sl, [(0.3 * sl, "LeftFoot", "LeftToes", 0.12 * sl)], "LeftFoot"))
    loft(upper, rings, ws, cap_start=np.array([lx, 0.27 * sl, sole_t + 0.45 * sh]),
         cap_end=np.array([lx, -0.77 * sl, sole_t + 0.2 * sh]))
    sole = Part("SoleL", "Body", "sole")
    rings, ws = [], []
    for y, w, _ in st:
        rings.append(frame_ring((lx, y * sl, sole_t / 2 + 0.002), X, Z, sw * w * 1.08, sw * w * 1.08,
                                sole_t / 2, sole_t / 2, 20, power=5.0))
        ws.append(chain_weights(-y * sl, [(0.3 * sl, "LeftFoot", "LeftToes", 0.12 * sl)], "LeftFoot"))
    loft(sole, rings, ws, cap_start=np.array([lx, 0.27 * sl, sole_t / 2]),
         cap_end=np.array([lx, -0.78 * sl, sole_t / 2]))
    sock = Part("SockL", "Body", "sock")
    zs = np.array([az - 0.05 * H, az + 0.12 * H, az + 0.22 * H])
    rs = np.array([b["ankle_radius"] * 1.1, b["ankle_radius"] * 1.08, b["ankle_radius"] * 1.12]) * H
    pts = np.stack([np.full(3, lx), np.zeros(3), zs], axis=1)
    sw_ = [chain_weights(-z, [(-az, "LeftLowerLeg", "LeftFoot", 0.04 * H)], "LeftLowerLeg") for z in zs]
    tube_along(sock, pts, rs, -Y, 14, sw_)
    return upper, sole, sock


def build_body(L: dict, head: HeadShape) -> list[Part]:
    parts = [build_head(L, head), build_ears(L, head), build_neck(L)]
    arm, hand = build_arm(L)
    leg = build_leg(L)
    shirt, trim, _ = build_shirt(L)
    upper, sole, sock = build_shoe(L)
    for left, name in [(arm, "Arms"), (hand, "Hands"), (leg, "Legs"), (upper, "Shoes"), (sole, "Soles"),
                       (sock, "Socks")]:
        both = Part(name, left.material, left.color)
        both.merge(left)
        both.merge(left.mirrored(name + "R"))
        parts.append(both)
    parts += [shirt, trim, build_shorts(L)]
    return parts
