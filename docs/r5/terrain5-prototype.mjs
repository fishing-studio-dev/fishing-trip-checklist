// Round-5 seabed prototype: written as the new baseDepthAt (standalone; in the game it replaces sea.js's).
const G = '/home/user/fishing-trip-checklist/game/src/core/';
const sea = await import(G + 'sea.js');
const { hashFloat } = await import(G + 'rng.js');
const { FEATURES, coastY, nanatsuAt } = sea;

// ---- value noise from a fixed 256 x 256 table (the map is the same for everyone)
const NT = new Float32Array(256 * 256);
for (let i = 0; i < NT.length; i++) NT[i] = hashFloat(5101, i, 77);
function vn(x, y, s) {
  const xs = x + s * 37.17, ys = y + s * 19.31;
  const i = Math.floor(xs), j = Math.floor(ys);
  const fx = xs - i, fy = ys - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const i0 = i & 255, j0 = j & 255, i1 = (i + 1) & 255, j1 = (j + 1) & 255;
  const a = NT[j0 * 256 + i0], b = NT[j0 * 256 + i1], c = NT[j1 * 256 + i0], d = NT[j1 * 256 + i1];
  const ab = a + (b - a) * u, cd = c + (d - c) * u;
  return ab + (cd - ab) * v;
}
function fbm(x, y, s, oct) { let a = 0, amp = 1, n = 0, f = 1; for (let k = 0; k < oct; k++) { a += amp * (vn(x * f, y * f, s + k) * 2 - 1); n += amp; amp *= 0.5; f *= 2.03; } return a / n; }
function ridged(x, y, s, oct) { let a = 0, amp = 1, n = 0, f = 1; for (let k = 0; k < oct; k++) { const r = 1 - Math.abs(vn(x * f, y * f, s + k) * 2 - 1); a += amp * r * r; n += amp; amp *= 0.5; f *= 2.1; } return a / n; }
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const g2 = (x, y, f) => { const q = ((x - f.x) ** 2 + (y - f.y) ** 2) / (f.r * f.r); return q > 9 ? 0 : Math.exp(-q); };

// ---- islands: all land in the sea (ellipses with a wavy shore)
export const ISLANDS = [
  { id: 'shima', name: '北の島', x: 1800, y: 14500, rx: 550, ry: 550, axisDeg: 0, p: 0.8 },
  { id: 'ooshima', name: '沖の大島', x: -5000, y: 30000, rx: 1200, ry: 1200, axisDeg: 0, p: 1.9 },
  { id: 'gotoS', name: '西の大島', x: -8400, y: 8800, rx: 2200, ry: 3600, axisDeg: 15, p: 0.3 },
  { id: 'gotoM', name: '中の島', x: -7200, y: 15900, rx: 1300, ry: 2200, axisDeg: 25, p: 1.7 },
  { id: 'gotoN', name: '北の小島', x: -6200, y: 21700, rx: 650, ry: 950, axisDeg: -10, p: 2.9 },
  { id: 'iki', name: '東の大島', x: 10400, y: 16200, rx: 2500, ry: 3200, axisDeg: -15, p: 4.1 },
];
function islandDist(x, y, f) {
  const a = (f.axisDeg * Math.PI) / 180;
  const dx = x - f.x, dy = y - f.y;
  const u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a);
  const r = Math.hypot(u / f.rx, v / f.ry);
  const ang = Math.atan2(v / f.ry, u / f.rx);
  const wav = 1 + 0.1 * Math.sin(3 * ang + f.p) + 0.06 * Math.sin(7 * ang + 2 * f.p) + 0.03 * Math.sin(13 * ang + f.p);
  return (r - wav) * Math.min(f.rx, f.ry);
}
export function islandDistAll(x, y) { let b = Infinity; for (const f of ISLANDS) { const dd = islandDist(x, y, f); if (dd < b) b = dd; } return b; }

// ---- the valley (灘の谷): winding, flat-floored
const VALLEY = [[12800, 36000], [10200, 30600], [9000, 26000], [7600, 24300], [4600, 23300], [1200, 20600], [-1400, 16800], [-3600, 14600], [-5300, 13300]];
function distPoly(x, y, P) { let best = Infinity; for (let k = 0; k + 1 < P.length; k++) { const [ax, ay] = P[k], [bx, by] = P[k + 1]; const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); const dd = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (dd < best) best = dd; } return best; }
// ---- banks (堆・曽根): elongated, flat-topped, rough
export const BANKS = [
  { id: 'dai1', name: '一の堆', x: -3000, y: 23500, rx: 1300, ry: 700, axisDeg: 35, h: 58 },
  { id: 'dai2', name: '二の堆', x: 6200, y: 31800, rx: 1500, ry: 800, axisDeg: -20, h: 64 },
  { id: 'dai3', name: '三の堆', x: -1200, y: 33800, rx: 900, ry: 600, axisDeg: 60, h: 52 },
  { id: 'nishiTai', name: '西の堆', x: -9000, y: 34000, rx: 1200, ry: 900, axisDeg: 10, h: 80 },
  { id: 'nadaSone', name: '灘の曽根', x: 4200, y: 6600, rx: 700, ry: 450, axisDeg: 45, h: 38 },
  { id: 'setoSone', name: '瀬戸の曽根', x: -5600, y: 12400, rx: 600, ry: 380, axisDeg: -30, h: 34 },
  { id: 'ikiNishi', name: '大島西の曽根', x: 5600, y: 18800, rx: 800, ry: 500, axisDeg: 20, h: 22 },
  { id: 'kitaSone', name: '北東の曽根', x: 12200, y: 29000, rx: 900, ry: 600, axisDeg: -40, h: 70 },
];
function bankRelief(x, y, b) {
  const a = (b.axisDeg * Math.PI) / 180;
  const dx = x - b.x, dy = y - b.y;
  const u = (dx * Math.cos(a) - dy * Math.sin(a)) / b.rx, v = (dx * Math.sin(a) + dy * Math.cos(a)) / b.ry;
  const q = u * u + v * v;
  if (q > 6) return 0;
  return b.h * Math.exp(-q * q * 0.8);
}

export function depth5(x, y) {
  const s = y - coastY(x);
  if (s <= 0) return 0;
  const id = islandDistAll(x, y);
  if (id <= 0) return 0;
  // the shelf (as before)
  let d = 3 + 22 * (1 - Math.exp(-s / 700)) + 0.012 * Math.min(s, 5000) + 32 * (1 - Math.exp(-Math.max(0, s - 5000) / 5000)) + 20 * (1 - Math.exp(-Math.max(0, s - 18000) / 8000));
  // the named grounds of the first rounds (as before)
  d -= FEATURES.kitaNoSe.h * g2(x, y, FEATURES.kitaNoSe) * (1 + 0.08 * Math.sin(x / 23) * Math.sin(y / 31));
  d -= FEATURES.nishiNoNe.h * g2(x, y, FEATURES.nishiNoNe);
  d += 12 * ss(2380, 2560, x) * ss(800, 1100, y) * (1 - ss(3800, 5200, y)); // 東の駆け上がり (no longer a wall to the north edge)
  d -= FEATURES.okiDeep.h * g2(x, y, FEATURES.okiDeep);
  d -= FEATURES.okiNoSe.h * g2(x, y, FEATURES.okiNoSe) * (1 + 0.06 * Math.sin(x / 19) * Math.sin(y / 27));
  d -= FEATURES.ooSe.h * g2(x, y, FEATURES.ooSe) * (1 + 0.07 * Math.sin(x / 21) * Math.sin(y / 29));
  d -= FEATURES.higashiSone.h * g2(x, y, FEATURES.higashiSone);
  d -= FEATURES.shimaSe.h * g2(x, y, FEATURES.shimaSe) * (1 + 0.06 * Math.sin(x / 17) * Math.sin(y / 23));
  d -= FEATURES.fukaba.h * g2(x, y, FEATURES.fukaba);
  if (y > 10000) { const hf = FEATURES.hokutoFuka; d -= hf.h * Math.exp(-(((x - hf.x) / hf.rx) ** 2) - ((y - hf.y) / hf.ry) ** 2); }
  if (y > 19000) { d -= nanatsuAt(x, y).relief * (1 + 0.08 * Math.sin(x / 19) * Math.sin(y / 23)); d -= FEATURES.hokutanSe.h * g2(x, y, FEATURES.hokutanSe); }
  // 第5期: the shelf falls away west of the island chain (五島西沖) and the valley (灘の谷)
  d += 70 * ss(-9000, -10500, x) * ss(2500, 6000, y);
  const dv = distPoly(x, y, VALLEY);
  d += 58 * ss(1500, 450, dv + 250 * fbm(x / 2500, y / 2500, 71, 2));
  for (const b of BANKS) d -= bankRelief(x, y, b);
  // the plateau round the east island (壱岐のまわりの浅い台地), its edge wavy
  const ikiD = Math.hypot((x - 10400) / 1.15, y - 16200) * (1 + 0.22 * fbm(x / 3500, y / 3500, 61, 2));
  if (ikiD < 9500) { const cap = 30 + 30 * ss(3000, 7800, ikiD); if (d > cap) d = cap + (d - cap) * ss(6500, 9500, ikiD); }
  // how rocky: the plateau, round the islands, the banks, the reefs off the west island's south point
  const near = ss(3200, 400, id);
  let bankTop = 0;
  for (const b of BANKS) bankTop = Math.max(bankTop, bankRelief(x, y, b) / b.h);
  const rock = Math.min(1, Math.max(ss(8000, 4000, ikiD), near, ss(1700, 300, distPoly(x, y, [[-9200, 3000], [-6400, 3200]])), ss(0.3, 0.8, bankTop)));
  const off = ss(1200, 4500, s); // calm near the port's shore
  const first = x > -600 && x < 3600 && y < 4800 ? 0.35 : 1; // the tutorial sea keeps most of its shape
  // relief at three scales: broad swells, rocky ridges and gullies, sand waves across the stream
  d += 11 * fbm(x / 6500, y / 6500, 11, 3) * off * first;
  d -= (2.5 + 11 * rock) * (ridged(x / 800, y / 800, 21, 3) - 0.35) * off * first;
  d += 0.9 * (1 - rock) * Math.sin((x * 0.766 - y * 0.643) / 55 + 3 * fbm(x / 700, y / 700, 31, 2)) * off;
  // island shores: a shelf of uneven width, with reefs running out from the points (瀬の張り出し)
  if (id < 3200) {
    const slope = 0.022 + 0.03 * vn(x / 1400, y / 1400, 51);
    const shelf = 2 + id * slope;
    if (d > shelf) d = shelf + (d - shelf) * ss(1800, 3200, id);
    d -= 9 * near * ridged(x / 420, y / 420, 81, 2);
  }
  return Math.max(1.5, d);
}
