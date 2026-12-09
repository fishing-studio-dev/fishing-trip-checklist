// Fixed geography of the fictional sea area and the day's sea conditions.
// Coordinates: metres, x = east, y = north. Port is on the south coast.
import { AREA, PORT, TIDE_CYCLES, TIDE_PERIOD, TIDE_OFFSETS, HW_STEP, SEASON_SCRIPT, KURO_SEASON, TRIAL, isTrialDay, OFFSHORE } from './data.js';
import { hashFloat, noise1 } from './rng.js';
import { YEAR_DAYS, SEASON_DAYS, calendarDays, yearPos, yearDay, calendarOf, dayTimes } from './calendar.js';

export const FEATURES = {
  kitaNoSe: { name: '北の瀬', x: 2000, y: 2250, r: 220, h: 34 },
  nishiNoNe: { name: '西の根', x: 650, y: 1350, r: 120, h: 14 },
  okiDeep: { x: 600, y: 2650, r: 420, h: -9 },
  // 沖の瀬 (M5): a far reef rising from 70-80 m to about 20 m
  okiNoSe: { name: '沖の瀬', x: 1650, y: 4050, r: 240, h: 50 },
  // 第3期後半: the wider sea (本作設定・架空の地名)
  ooSe: { name: '西の大瀬', x: -2600, y: 7200, r: 320, h: 55 }, // a big reef rising from about 80 m to 25 m
  higashiSone: { name: '東の曽根', x: 5600, y: 9500, r: 200, h: 75 }, // a steep pinnacle
  shima: { name: '北の島', x: 1800, y: 14500, r: 550 }, // an island (land inside r)
  shimaSe: { name: '島の瀬', x: 1450, y: 13450, r: 260, h: 40 }, // the reef off the island's south side
  fukaba: { x: -1400, y: 16200, r: 1900, h: -38 }, // 沖の深場: a deep basin (squid, アマダイ)
  // 第4期: the doubled sea (本作設定・架空の地名)
  // 七つ曽根: a long ridge after 七里ヶ曽根 (about 9.3 km x 3.7 km, NNE-SSW, top about 43 m)
  nanatsu: { name: '七つ曽根', x: 2000, y: 27000, len: 4650, wid: 1850, axisDeg: 20, h: 59 },
  ooshima: { name: '沖の大島', x: -5000, y: 30000, r: 1200 }, // a big island (land inside r)
  hokutanSe: { name: '北の端の瀬', x: 8000, y: 33500, r: 600, h: 88 },
  hokutoFuka: { name: '北東の深場', x: 9000, y: 26000, rx: 2000, ry: 5000, h: -60 }, // a long trench
  nanseiAsase: { name: '南西の浅瀬', x: -7500, y: 3000 },
  higashiGyosho: { name: '東の漁礁群', x: 9000, y: 5000 },
  chuoGyosho: { name: '中央の漁礁群', x: 0, y: 11000 },
  // 段7: the small boat's coast (name and place only)
  nishiGyosho: { name: '西の漁礁', x: -1500, y: 1750 },
  higashiSuna: { name: '東の砂場', x: 4600, y: 950 },
  higashiFukami: { name: '東の深み', x: 5600, y: 2800 },
  matsubara: { name: '松原沖', x: 9700, y: 2350 },
  // PLAN_R20 段2: a big artificial reef group off the port (name and place only; the blocks are STRUCTURES og1..og8)
  okiGyosho: { name: '沖の大型魚礁', x: -400, y: 5200 },
};

// 七つ曽根's seven peaks along the ridge axis: [u (m along the axis), v (m across), radius, height]
export const NANATSU_PEAKS = [
  [-3900, 200, 300, 12], [-2600, -300, 380, 18], [-1300, 250, 420, 22],
  [0, -150, 450, 20], [1300, 300, 350, 16], [2600, -250, 320, 14], [3900, 100, 260, 10],
];
const NANATSU_AXIS = (FEATURES.nanatsu.axisDeg * Math.PI) / 180;

/** Ridge coordinates at (x, y): u along the axis (NNE), v across it, and the relief (m) of the ridge plus its peaks. */
export function nanatsuAt(x, y) {
  const f = FEATURES.nanatsu;
  const dx = x - f.x;
  const dy = y - f.y;
  const u = dx * Math.sin(NANATSU_AXIS) + dy * Math.cos(NANATSU_AXIS);
  const v = dx * Math.cos(NANATSU_AXIS) - dy * Math.sin(NANATSU_AXIS);
  let relief = f.h * Math.exp(-Math.pow(u / f.len, 4) - Math.pow(v / f.wid, 2));
  for (const [pu, pv, pr, ph] of NANATSU_PEAKS) relief += ph * Math.exp(-((u - pu) ** 2 + (v - pv) ** 2) / (pr * pr));
  return { u, v, relief };
}

/** Chart x, y of a point on 七つ曽根's axis coordinates (u, v). */
export function nanatsuXY(u, v) {
  const f = FEATURES.nanatsu;
  return { x: f.x + u * Math.sin(NANATSU_AXIS) + v * Math.cos(NANATSU_AXIS), y: f.y + u * Math.cos(NANATSU_AXIS) - v * Math.sin(NANATSU_AXIS) };
}

// Small bottom structures (本作設定, fictional): where big fish and rockfish
// hold. They are part of the real seabed (the sounder sees them) but too small
// for the printed chart — they are found with the sounder, sonar and depth
// mapping, and remembered with marks.
//   kind: 'koboreze' こぼれ瀬 (rocky patch off a reef) | 'ne' 大きな根 (pinnacle)
//         | 'gyosho' 漁礁 (artificial reef blocks on sand)
export const STRUCTURES = [
  { id: 'k1', kind: 'koboreze', x: 2330, y: 2050, r: 28, h: 9 },
  { id: 'k2', kind: 'koboreze', x: 1750, y: 2480, r: 24, h: 8 },
  { id: 'k3', kind: 'koboreze', x: 480, y: 1150, r: 22, h: 7 },
  { id: 'k4', kind: 'koboreze', x: 820, y: 1500, r: 20, h: 6 },
  { id: 'n1', kind: 'ne', x: 1500, y: 2200, r: 45, h: 20 },
  { id: 'n2', kind: 'ne', x: 2700, y: 2300, r: 40, h: 22 },
  { id: 'n3', kind: 'ne', x: 1900, y: 3800, r: 50, h: 24 },
  { id: 'g1', kind: 'gyosho', x: 1300, y: 1050, r: 16, h: 5 },
  { id: 'g2', kind: 'gyosho', x: 1700, y: 1350, r: 16, h: 5 },
  { id: 'g3', kind: 'gyosho', x: 1000, y: 2050, r: 18, h: 6 },
  { id: 'g4', kind: 'gyosho', x: 900, y: 850, r: 14, h: 4 },
  // 第4期: the doubled sea (appended; the first ids stay as they were)
  { id: 's4-sw1', kind: 'koboreze', x: -8200, y: 2600, r: 45, h: 10 },
  { id: 's4-sw2', kind: 'koboreze', x: -7900, y: 3300, r: 38, h: 8 },
  { id: 's4-sw3', kind: 'koboreze', x: -7400, y: 2400, r: 55, h: 12 },
  { id: 's4-sw4', kind: 'koboreze', x: -7100, y: 3600, r: 30, h: 7 },
  { id: 's4-sw5', kind: 'koboreze', x: -6800, y: 2900, r: 42, h: 9 },
  { id: 's4-sw6', kind: 'koboreze', x: -8400, y: 3700, r: 35, h: 8 },
  { id: 's4-sw7', kind: 'koboreze', x: -7700, y: 4100, r: 50, h: 11 },
  { id: 's4-sw8', kind: 'koboreze', x: -6500, y: 3500, r: 33, h: 6 },
  { id: 's4-sw9', kind: 'koboreze', x: -8000, y: 2100, r: 40, h: 9 },
  { id: 's4-sw10', kind: 'koboreze', x: -7200, y: 4400, r: 36, h: 7 },
  { id: 's4-e1', kind: 'gyosho', x: 8405, y: 4500, r: 18, h: 6 },
  { id: 's4-e2', kind: 'gyosho', x: 8400, y: 5000, r: 18, h: 6 },
  { id: 's4-e3', kind: 'gyosho', x: 8400, y: 5500, r: 18, h: 6 },
  { id: 's4-e4', kind: 'gyosho', x: 8800, y: 4500, r: 18, h: 6 },
  { id: 's4-e5', kind: 'gyosho', x: 8805, y: 5000, r: 18, h: 6 },
  { id: 's4-e6', kind: 'gyosho', x: 8800, y: 5500, r: 18, h: 6 },
  { id: 's4-e7', kind: 'gyosho', x: 9200, y: 4500, r: 18, h: 6 },
  { id: 's4-e8', kind: 'gyosho', x: 9200, y: 5000, r: 18, h: 6 },
  { id: 's4-e9', kind: 'gyosho', x: 9205, y: 5500, r: 18, h: 6 },
  { id: 's4-e10', kind: 'gyosho', x: 9605, y: 4500, r: 18, h: 6 },
  { id: 's4-e11', kind: 'gyosho', x: 9600, y: 5000, r: 18, h: 6 },
  { id: 's4-e12', kind: 'gyosho', x: 9600, y: 5500, r: 18, h: 6 },
  { id: 's4-c1', kind: 'gyosho', x: -600, y: 10600, r: 20, h: 7 },
  { id: 's4-c2', kind: 'gyosho', x: -195, y: 10700, r: 20, h: 7 },
  { id: 's4-c3', kind: 'gyosho', x: 205, y: 10600, r: 20, h: 7 },
  { id: 's4-c4', kind: 'gyosho', x: 600, y: 10700, r: 20, h: 7 },
  { id: 's4-c5', kind: 'gyosho', x: -600, y: 11300, r: 20, h: 7 },
  { id: 's4-c6', kind: 'gyosho', x: -200, y: 11400, r: 20, h: 7 },
  { id: 's4-c7', kind: 'gyosho', x: 200, y: 11300, r: 20, h: 7 },
  { id: 's4-c8', kind: 'gyosho', x: 605, y: 11400, r: 20, h: 7 },
  { id: 's4-nn1', kind: 'ne', x: -400, y: 23500, r: 50, h: 22 },
  { id: 's4-nn2', kind: 'ne', x: 4300, y: 24200, r: 55, h: 24 },
  { id: 's4-nn3', kind: 'ne', x: -800, y: 29000, r: 45, h: 20 },
  { id: 's4-nn4', kind: 'ne', x: 3600, y: 30400, r: 60, h: 26 },
  { id: 's4-nn5', kind: 'ne', x: 1200, y: 26000, r: 48, h: 22 },
  { id: 's4-nn6', kind: 'ne', x: 2900, y: 27800, r: 52, h: 24 },
  { id: 's4-nk1', kind: 'koboreze', x: 600, y: 24500, r: 25, h: 8 },
  { id: 's4-nk2', kind: 'koboreze', x: 3300, y: 24600, r: 25, h: 8 },
  { id: 's4-nk3', kind: 'koboreze', x: 300, y: 27500, r: 25, h: 8 },
  { id: 's4-nk4', kind: 'koboreze', x: 3700, y: 27200, r: 25, h: 8 },
  { id: 's4-nk5', kind: 'koboreze', x: 900, y: 29800, r: 25, h: 8 },
  { id: 's4-nk6', kind: 'koboreze', x: 2600, y: 30200, r: 25, h: 8 },
  { id: 's4-nk7', kind: 'koboreze', x: -300, y: 26200, r: 25, h: 8 },
  { id: 's4-nk8', kind: 'koboreze', x: 4100, y: 28600, r: 25, h: 8 },
  { id: 's4-os1', kind: 'ne', x: -5000, y: 27700, r: 50, h: 24 },
  { id: 's4-os2', kind: 'ne', x: -2700, y: 30000, r: 50, h: 24 },
  { id: 's4-os3', kind: 'ne', x: -5000, y: 32300, r: 50, h: 24 },
  { id: 's4-os4', kind: 'ne', x: -7300, y: 30000, r: 50, h: 24 },
  { id: 's4-hk1', kind: 'ne', x: 7300, y: 33000, r: 55, h: 25 },
  { id: 's4-hk2', kind: 'ne', x: 8700, y: 34100, r: 55, h: 25 },
  // 第5期: the rocks around the east island's plateau and in the two straits (appended). A big rock's height is
  // kept 8 m under the surface (h = min(h, depth - 8)); points that fall on the island's shore are left out.
  { id: 's5-iki1', kind: 'koboreze', x: 6500, y: 13500, r: 30, h: 8 },
  { id: 's5-iki2', kind: 'koboreze', x: 6500, y: 15000, r: 30, h: 8 },
  { id: 's5-iki3', kind: 'koboreze', x: 6500, y: 16500, r: 30, h: 8 },
  { id: 's5-iki4', kind: 'koboreze', x: 7200, y: 13500, r: 30, h: 8 },
  { id: 's5-iki5', kind: 'koboreze', x: 7200, y: 15000, r: 30, h: 8 },
  { id: 's5-iki6', kind: 'koboreze', x: 7200, y: 16500, r: 30, h: 8 },
  { id: 's5-iki7', kind: 'koboreze', x: 7900, y: 13500, r: 30, h: 8 },
  { id: 's5-seto1', kind: 'ne', x: -7100, y: 12600, r: 50, h: 10 },
  { id: 's5-seto2', kind: 'ne', x: -8400, y: 13200, r: 50, h: 9 },
  { id: 's5-seto3', kind: 'ne', x: -6800, y: 13400, r: 50, h: 16 },
  { id: 's5-kseto1', kind: 'ne', x: -6300, y: 18700, r: 50, h: 6 },
  { id: 's5-kseto2', kind: 'ne', x: -7100, y: 19400, r: 50, h: 24 },
  // 段7: the small boat's coast (appended)
  { id: 'wg1', kind: 'gyosho', x: -1650, y: 1580, r: 17, h: 5 },
  { id: 'wg2', kind: 'gyosho', x: -1480, y: 1640, r: 16, h: 5 },
  { id: 'wg3', kind: 'gyosho', x: -1330, y: 1770, r: 18, h: 6 },
  { id: 'wg4', kind: 'gyosho', x: -1570, y: 1830, r: 16, h: 5 },
  { id: 'wg5', kind: 'gyosho', x: -1710, y: 1920, r: 17, h: 6 },
  { id: 'wg6', kind: 'gyosho', x: -1390, y: 1960, r: 16, h: 5 },
  { id: 'fn1', kind: 'ne', x: 4520, y: 2290, r: 55, h: 13 },
  { id: 'fn2', kind: 'ne', x: 4790, y: 2420, r: 50, h: 11 },
  { id: 'mb1', kind: 'koboreze', x: 9150, y: 2200, r: 30, h: 8 },
  { id: 'mb2', kind: 'koboreze', x: 9420, y: 2480, r: 36, h: 9 },
  { id: 'mb3', kind: 'koboreze', x: 9700, y: 2250, r: 28, h: 7 },
  { id: 'mb4', kind: 'koboreze', x: 9950, y: 2550, r: 40, h: 10 },
  { id: 'mb5', kind: 'koboreze', x: 10250, y: 2300, r: 32, h: 8 },
  { id: 'cx1', kind: 'koboreze', x: -2400, y: 1250, r: 26, h: 7 },
  { id: 'cx2', kind: 'ne', x: -800, y: 2600, r: 42, h: 18 },
  { id: 'cx3', kind: 'koboreze', x: 3750, y: 1500, r: 28, h: 8 },
  { id: 'cx4', kind: 'ne', x: 5900, y: 1700, r: 45, h: 20 },
  // PLAN_R20 段2: 沖の大型魚礁 (big blocks on 80 m sand) and the rocks around 辰の瀬 (appended)
  { id: 'og1', kind: 'gyosho', x: -560, y: 5060, r: 26, h: 12 },
  { id: 'og2', kind: 'gyosho', x: -380, y: 5020, r: 24, h: 11 },
  { id: 'og3', kind: 'gyosho', x: -220, y: 5110, r: 28, h: 13 },
  { id: 'og4', kind: 'gyosho', x: -600, y: 5250, r: 24, h: 10 },
  { id: 'og5', kind: 'gyosho', x: -420, y: 5230, r: 30, h: 14 },
  { id: 'og6', kind: 'gyosho', x: -240, y: 5300, r: 24, h: 11 },
  { id: 'og7', kind: 'gyosho', x: -520, y: 5400, r: 26, h: 12 },
  { id: 'og8', kind: 'gyosho', x: -330, y: 5420, r: 24, h: 10 },
  { id: 'tn1', kind: 'ne', x: 6050, y: 4850, r: 45, h: 14 },
  { id: 'tn2', kind: 'ne', x: 6380, y: 5150, r: 40, h: 12 },
  { id: 'tk1', kind: 'koboreze', x: 5950, y: 5250, r: 30, h: 8 },
  { id: 'tk2', kind: 'koboreze', x: 6450, y: 4800, r: 28, h: 7 },
];
export const STRUCTURE_LABEL = { koboreze: 'こぼれ瀬', ne: '大きな根', gyosho: '漁礁' };

/** How much a structure raises the bottom at (x, y) (m), 0 outside it. */
function structureRelief(st, x, y) {
  const dx = x - st.x;
  const dy = y - st.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= st.r * st.r) return 0;
  const u = Math.sqrt(d2) / st.r;
  if (st.kind === 'gyosho') {
    // concrete blocks: flat tops with gaps between them
    const block = (Math.floor(x / 5) + Math.floor(y / 5)) % 3 === 0 ? 0.35 : 1;
    return st.h * block * (u < 0.8 ? 1 : (1 - u) / 0.2);
  }
  // rock: steep sides, rough top
  const rough = 1 + 0.18 * Math.sin(x / 3.1 + st.r) * Math.sin(y / 2.7);
  return st.h * Math.pow(1 - u * u, 1.3) * rough;
}

// A grid of the structures by 500 m cell (the sea now holds some seventy; the
// sounder asks for the depth many times a step, so only those near a point are tried).
const GRID_CELL = 500;
const cellKey = (ix, iy) => (ix + 200) * 1000 + (iy + 200);
const STRUCTURE_GRID = new Map();
for (const st of STRUCTURES) {
  for (let ix = Math.floor((st.x - st.r) / GRID_CELL); ix <= Math.floor((st.x + st.r) / GRID_CELL); ix++) {
    for (let iy = Math.floor((st.y - st.r) / GRID_CELL); iy <= Math.floor((st.y + st.r) / GRID_CELL); iy++) {
      const k = cellKey(ix, iy);
      if (!STRUCTURE_GRID.has(k)) STRUCTURE_GRID.set(k, []);
      STRUCTURE_GRID.get(k).push(st);
    }
  }
}
const EMPTY = [];
const structuresNear = (x, y) => STRUCTURE_GRID.get(cellKey(Math.floor(x / GRID_CELL), Math.floor(y / GRID_CELL))) || EMPTY;

/** The structure at (x, y), if any (the one raising the bottom most). */
export function structureAt(x, y) {
  let best = null;
  let bestH = 0;
  for (const st of structuresNear(x, y)) {
    const h = structureRelief(st, x, y);
    if (h > bestH) {
      bestH = h;
      best = st;
    }
  }
  return best;
}

/** y of the coastline at x (land is south of it). */
export function coastY(x) {
  const bay = 75 * Math.exp(-(((x - PORT.dock.x) / 150) ** 2));
  // the wider sea: headlands closing the bay far to the west and east
  const capes = 1500 * smoothstep(-2200, -4300, x) + 1200 * smoothstep(5600, 7400, x);
  return 150 + 45 * Math.sin(x / 520 + 0.7) + 22 * Math.sin(x / 190 + 1.3) - bay + capes;
}

// ---- 第5期: the islands (all the land in the sea but the south shore): ellipses with a wavy shore.
// 西の島の列 (五島), 東の大島 (壱岐), and the two islands of the first rounds.
export const ISLANDS = [
  { id: 'shima', name: '北の島', x: 1800, y: 14500, rx: 550, ry: 550, axisDeg: 0, p: 0.8 },
  { id: 'ooshima', name: '沖の大島', x: -5000, y: 30000, rx: 1200, ry: 1200, axisDeg: 0, p: 1.9 },
  { id: 'gotoS', name: '西の大島', x: -8400, y: 8800, rx: 2200, ry: 3600, axisDeg: 15, p: 0.3 },
  { id: 'gotoM', name: '中の島', x: -7200, y: 15900, rx: 1300, ry: 2200, axisDeg: 25, p: 1.7 },
  { id: 'gotoN', name: '北の小島', x: -6200, y: 21700, rx: 650, ry: 950, axisDeg: -10, p: 2.9 },
  { id: 'iki', name: '東の大島', x: 10400, y: 16200, rx: 2500, ry: 3200, axisDeg: -15, p: 4.1 },
];
/** Distance (m) from one island's shore (negative inside it). */
export function islandDistOf(x, y, f) {
  const a = (f.axisDeg * Math.PI) / 180;
  const dx = x - f.x;
  const dy = y - f.y;
  if (Math.abs(dx) > 1.5 * Math.max(f.rx, f.ry) + 3500 || Math.abs(dy) > 1.5 * Math.max(f.rx, f.ry) + 3500) return 1e5; // far: skip the trigonometry
  const u = dx * Math.cos(a) - dy * Math.sin(a);
  const v = dx * Math.sin(a) + dy * Math.cos(a);
  const r = Math.hypot(u / f.rx, v / f.ry);
  const ang = Math.atan2(v / f.ry, u / f.rx);
  const wav = 1 + 0.1 * Math.sin(3 * ang + f.p) + 0.06 * Math.sin(7 * ang + 2 * f.p) + 0.03 * Math.sin(13 * ang + f.p);
  return (r - wav) * Math.min(f.rx, f.ry);
}
/** Distance (m) from the nearest island's shore (negative inside it). */
export function islandDistAll(x, y) {
  let b = 1e5;
  for (const f of ISLANDS) {
    const dd = islandDistOf(x, y, f);
    if (dd < b) b = dd;
  }
  return b;
}
const island = (id) => ISLANDS.find((f) => f.id === id);
const SETO = { oseto: { x: -7900, y: 12600, r: 1300 }, kitaseto: { x: -6700, y: 19000, r: 1200 } }; // 大瀬戸・北瀬戸: the channels between the islands

export function isLand(x, y) {
  return y < coastY(x) || islandDistAll(x, y) < 0;
}

export function inBounds(x, y) {
  return x >= AREA.X0 && x <= AREA.X0 + AREA.W && y >= 0 && y <= AREA.H;
}

function gauss2(x, y, f) {
  const dx = x - f.x;
  const dy = y - f.y;
  const q = (dx * dx + dy * dy) / (f.r * f.r);
  return q > 9 ? 0 : Math.exp(-q); // beyond 3 radii the rise is under a thousandth of its height: skip the exp (the sea is large, most features are far)
}

function smoothstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Water depth (m) including the small structures (what the sounder sees). */
export function depthAt(x, y) {
  let d = baseDepthAt(x, y);
  for (const st of structuresNear(x, y)) {
    if (Math.abs(x - st.x) < st.r && Math.abs(y - st.y) < st.r) d -= structureRelief(st, x, y);
  }
  return Math.max(1.5, d);
}

// ---- 第5期: a seabed with relief ---------------------------------------------
// Noise: value noise from a fixed table (the map is the same for everyone), pure in (x, y).
const NOISE = new Float32Array(256 * 256);
for (let i = 0; i < NOISE.length; i++) NOISE[i] = hashFloat(5101, i, 77);
function vnoise(x, y, seed) {
  const xs = x + seed * 37.17;
  const ys = y + seed * 19.31;
  const i = Math.floor(xs);
  const j = Math.floor(ys);
  const fx = xs - i;
  const fy = ys - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const i0 = i & 255;
  const j0 = j & 255;
  const i1 = (i + 1) & 255;
  const j1 = (j + 1) & 255;
  const a = NOISE[j0 * 256 + i0];
  const b = NOISE[j0 * 256 + i1];
  const c = NOISE[j1 * 256 + i0];
  const d = NOISE[j1 * 256 + i1];
  const ab = a + (b - a) * u;
  return ab + (c + (d - c) * u - ab) * v; // 0..1
}
/** Smooth noise, -1..1. */
function fbm(x, y, seed, oct) {
  let a = 0;
  let amp = 1;
  let n = 0;
  let f = 1;
  for (let k = 0; k < oct; k++) {
    a += amp * (vnoise(x * f, y * f, seed + k) * 2 - 1);
    n += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return a / n;
}
/** Ridged noise, 0..1 (sharp crests near 1): rocky ridges and gullies. */
function ridged(x, y, seed, oct) {
  let a = 0;
  let amp = 1;
  let n = 0;
  let f = 1;
  for (let k = 0; k < oct; k++) {
    const r = 1 - Math.abs(vnoise(x * f, y * f, seed + k) * 2 - 1);
    a += amp * r * r;
    n += amp;
    amp *= 0.5;
    f *= 2.1;
  }
  return a / n;
}

// 灘の谷 (after 五島海底谷): a winding valley, flat-floored, from the north-east edge down to the west island chain
const VALLEY = [[12800, 36000], [10200, 30600], [9000, 26000], [7600, 24300], [4600, 23300], [1200, 20600], [-1400, 16800], [-3600, 14600], [-5300, 13300]];
function distPoly(x, y, P) {
  let best = 1e9;
  for (let k = 0; k + 1 < P.length; k++) {
    const [ax, ay] = P[k];
    const [bx, by] = P[k + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const dd = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (dd < best) best = dd;
  }
  return best;
}
// 堆・曽根: elongated, flat-topped banks (名前は架空)
export const BANKS = [
  { id: 'dai1', name: '一の堆', x: -3000, y: 23500, rx: 1300, ry: 700, axisDeg: 35, h: 58 },
  { id: 'dai2', name: '二の堆', x: 6200, y: 31800, rx: 1500, ry: 800, axisDeg: -20, h: 64 },
  { id: 'dai3', name: '三の堆', x: -1200, y: 33800, rx: 900, ry: 600, axisDeg: 60, h: 52 },
  { id: 'nishiTai', name: '西の堆', x: -9000, y: 34000, rx: 1200, ry: 900, axisDeg: 10, h: 80 },
  { id: 'nadaSone', name: '灘の曽根', x: 4200, y: 6600, rx: 700, ry: 450, axisDeg: 45, h: 38 },
  { id: 'setoSone', name: '瀬戸の曽根', x: -5600, y: 12400, rx: 600, ry: 380, axisDeg: -30, h: 34 },
  { id: 'ikiNishi', name: '大島西の曽根', x: 5600, y: 18800, rx: 800, ry: 500, axisDeg: 20, h: 22 },
  { id: 'kitaSone', name: '北東の曽根', x: 12200, y: 29000, rx: 900, ry: 600, axisDeg: -40, h: 70 },
  // 段7: the reefs of the small boat's coast (appended)
  { id: 'kurose', name: '黒瀬', x: -3250, y: 2450, rx: 380, ry: 200, axisDeg: -35, h: 22 },
  { id: 'futago', name: '二子瀬', x: 4650, y: 2350, rx: 420, ry: 260, axisDeg: -26, h: 28 },
  { id: 'eboshi', name: '烏帽子瀬', x: 6850, y: 2150, rx: 220, ry: 180, axisDeg: 30, h: 24 },
  // PLAN_R20 段2: a tall reef off the north-east of the port, inside the small boat's line (appended)
  { id: 'tatsu', name: '辰の瀬', x: 6200, y: 5000, rx: 300, ry: 220, axisDeg: 40, h: 50 },
];
function bankRelief(x, y, b) {
  const dx = x - b.x;
  const dy = y - b.y;
  if (Math.abs(dx) > 3 * Math.max(b.rx, b.ry) || Math.abs(dy) > 3 * Math.max(b.rx, b.ry)) return 0;
  const a = (b.axisDeg * Math.PI) / 180;
  const u = (dx * Math.cos(a) - dy * Math.sin(a)) / b.rx;
  const v = (dx * Math.sin(a) + dy * Math.cos(a)) / b.ry;
  const q = u * u + v * v;
  return q > 6 ? 0 : b.h * Math.exp(-q * q * 0.8);
}

/**
 * The seabed at the scale of the chart: { d: depth (m), rock: 0..1 how rocky }. Land gives d 2, rock 0.
 * The grounds of the first rounds are kept where they were; what is new is the west island chain, the east
 * island's plateau, the valley, the edge of the shelf, the banks and three scales of relief.
 */
function macroDepthAt(x, y) {
  const s = y - coastY(x);
  const id = islandDistAll(x, y);
  if (s <= 0 || id <= 0) return { d: 2, rock: 0 };
  // the shelf, deepening offshore (玄界灘)
  let d = 3 + 22 * (1 - Math.exp(-s / 700)) + 0.012 * Math.min(s, 5000) + 32 * (1 - Math.exp(-Math.max(0, s - 5000) / 5000)) + 20 * (1 - Math.exp(-Math.max(0, s - 18000) / 8000));
  // the named grounds of the first rounds
  d -= FEATURES.kitaNoSe.h * gauss2(x, y, FEATURES.kitaNoSe) * (1 + 0.08 * Math.sin(x / 23) * Math.sin(y / 31));
  d -= FEATURES.nishiNoNe.h * gauss2(x, y, FEATURES.nishiNoNe);
  d += 12 * smoothstep(2380, 2560, x) * smoothstep(800, 1100, y) * (1 - smoothstep(3800, 5200, y)); // 東の駆け上がり (第5期: no longer a wall to the north edge)
  d -= FEATURES.okiDeep.h * gauss2(x, y, FEATURES.okiDeep);
  d -= FEATURES.okiNoSe.h * gauss2(x, y, FEATURES.okiNoSe) * (1 + 0.06 * Math.sin(x / 19) * Math.sin(y / 27));
  d -= FEATURES.ooSe.h * gauss2(x, y, FEATURES.ooSe) * (1 + 0.07 * Math.sin(x / 21) * Math.sin(y / 29));
  d -= FEATURES.higashiSone.h * gauss2(x, y, FEATURES.higashiSone);
  d -= FEATURES.shimaSe.h * gauss2(x, y, FEATURES.shimaSe) * (1 + 0.06 * Math.sin(x / 17) * Math.sin(y / 23));
  d -= FEATURES.fukaba.h * gauss2(x, y, FEATURES.fukaba);
  if (y > 10000) {
    const hf = FEATURES.hokutoFuka;
    d -= hf.h * Math.exp(-(((x - hf.x) / hf.rx) ** 2) - ((y - hf.y) / hf.ry) ** 2);
  }
  let named = 0; // how much of a named reef's top this is (for the rock)
  if (y > 19000) {
    const nn = nanatsuAt(x, y);
    d -= nn.relief * (1 + 0.08 * Math.sin(x / 19) * Math.sin(y / 23));
    d -= FEATURES.hokutanSe.h * gauss2(x, y, FEATURES.hokutanSe) * (1 + 0.06 * Math.sin(x / 17) * Math.sin(y / 23));
    named = Math.max(named, nn.relief > 25 ? 1 : 0, gauss2(x, y, FEATURES.hokutanSe) > 0.3 ? 1 : 0);
  }
  for (const f of [FEATURES.kitaNoSe, FEATURES.okiNoSe, FEATURES.ooSe, FEATURES.shimaSe]) if (gauss2(x, y, f) > 0.3) named = 1;
  if (gauss2(x, y, FEATURES.nishiNoNe) > 0.3 || gauss2(x, y, FEATURES.higashiSone) > 0.3) named = 1;
  // 第5期: the shelf falls away west of the island chain (五島西沖), the valley (灘の谷), the banks
  d += 70 * smoothstep(-9000, -10500, x) * smoothstep(2500, 6000, y);
  const dv = distPoly(x, y, VALLEY);
  d += 58 * smoothstep(1500, 450, dv + 250 * fbm(x / 2500, y / 2500, 71, 2));
  let bankTop = 0;
  for (const b of BANKS) {
    const r = bankRelief(x, y, b);
    d -= r;
    bankTop = Math.max(bankTop, r / b.h);
  }
  // the plateau round the east island (壱岐のまわりの浅い台地), its edge wavy
  const ikiD = Math.hypot((x - 10400) / 1.15, y - 16200) * (1 + 0.22 * fbm(x / 3500, y / 3500, 61, 2));
  if (ikiD < 9500) {
    const cap = 30 + 30 * smoothstep(3000, 7800, ikiD);
    if (d > cap) d = cap + (d - cap) * smoothstep(6500, 9500, ikiD);
  }
  // how rocky: the plateau, round the islands, the banks, the reefs off the west island's south point, the named reefs
  const near = smoothstep(3200, 400, id);
  const rock = Math.min(1, Math.max(smoothstep(8000, 4000, ikiD), near, smoothstep(1700, 300, distPoly(x, y, [[-9200, 3000], [-6400, 3200]])), smoothstep(0.3, 0.8, bankTop), named));
  const off = smoothstep(1200, 4500, s); // calm near the port's shore
  const first = x > -600 && x < 3600 && y < 4800 ? 0.35 : 1; // the first sea keeps most of its shape
  // relief: broad swells, rocky ridges and gullies
  d += 11 * fbm(x / 6500, y / 6500, 11, 3) * off * first;
  d -= (2.5 + 11 * rock) * (ridged(x / 800, y / 800, 21, 3) - 0.35) * off * first;
  // island shores: a shelf of uneven width, with reefs running out from the points (瀬の張り出し)
  if (id < 3200) {
    const slope = 0.022 + 0.03 * vnoise(x / 1400, y / 1400, 51);
    const shelf = 2 + id * slope;
    if (d > shelf) d = shelf + (d - shelf) * smoothstep(1800, 3200, id);
    d -= 9 * near * ridged(x / 420, y / 420, 81, 2);
  }
  // the deepest water is soft-capped at 200 m (the valley meeting the old trench would otherwise reach 250 m)
  if (d > 175) d = 175 + 25 * (1 - Math.exp(-(d - 175) / 25));
  return { d: Math.max(1.5, d), rock };
}

// The seabed is worked out once per 1 km tile (every 50 m) and kept; between the points it is a straight line.
const TILE_M = 1000;
const TILE_STEP = 50;
const TILE_N = TILE_M / TILE_STEP + 1;
const MACRO_TILES = new Map();
function macroTile(ti, tj) {
  const key = ti * 4096 + tj;
  let t = MACRO_TILES.get(key);
  if (!t) {
    t = { d: new Float32Array(TILE_N * TILE_N), rock: new Float32Array(TILE_N * TILE_N) };
    for (let j = 0; j < TILE_N; j++) {
      for (let i = 0; i < TILE_N; i++) {
        const m = macroDepthAt(ti * TILE_M + i * TILE_STEP, tj * TILE_M + j * TILE_STEP);
        t.d[j * TILE_N + i] = m.d;
        t.rock[j * TILE_N + i] = m.rock;
      }
    }
    MACRO_TILES.set(key, t);
  }
  return t;
}
const MACRO_OUT = { d: 0, rock: 0 };
function macroAt(x, y) {
  const ti = Math.floor(x / TILE_M);
  const tj = Math.floor(y / TILE_M);
  const t = macroTile(ti, tj);
  const fx = (x - ti * TILE_M) / TILE_STEP;
  const fy = (y - tj * TILE_M) / TILE_STEP;
  const i = Math.min(TILE_N - 2, Math.floor(fx));
  const j = Math.min(TILE_N - 2, Math.floor(fy));
  const u = fx - i;
  const v = fy - j;
  const k = j * TILE_N + i;
  const lerp = (a) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + TILE_N] * (1 - u) + a[k + TILE_N + 1] * u) * v;
  MACRO_OUT.d = lerp(t.d);
  MACRO_OUT.rock = lerp(t.rock);
  return MACRO_OUT;
}

/** Water depth (m, positive) of the large-scale seabed (the printed chart). Land returns 0. */
export function baseDepthAt(x, y) {
  if (isLand(x, y)) return 0;
  const m = macroAt(x, y);
  const s = y - coastY(x);
  const off = smoothstep(1200, 4500, s);
  // fine texture: a small ripple everywhere, sand waves across the stream (NE) on the flats
  const sand = 0.9 * (1 - m.rock) * Math.sin((x * 0.766 - y * 0.643) / 55 + 3 * fbm(x / 700, y / 700, 31, 2)) * off;
  return Math.max(1.5, m.d + 0.5 * Math.sin(x / 37) * Math.sin(y / 53) + sand);
}

/** How rocky the large-scale seabed is here (0..1). */
export function rockAt(x, y) {
  return macroAt(x, y).rock;
}
/** Smooth noise (-1..1) for the patches of mud on the deep flats. */
export function mudNoise(x, y) {
  return fbm(x / 900, y / 900, 77, 2);
}

/** Bottom type used for sounder echo thickness (visual cue only). */
export function bottomIsRocky(x, y) {
  return macroAt(x, y).rock > 0.5 || !!structureAt(x, y);
}

export function areaNameAt(x, y) {
  if (isLand(x, y)) return '陸';
  const dPort = Math.hypot(x - PORT.dock.x, y - PORT.dock.y);
  if (dPort < 450) return '港前';
  // 第4期: the far grounds
  const nn = nanatsuAt(x, y);
  if (Math.abs(nn.u) < 5600 && Math.abs(nn.v) < 2600) return '七つ曽根';
  // 第5期: the channels, the islands and the banks
  if (Math.hypot(x - SETO.oseto.x, y - SETO.oseto.y) < SETO.oseto.r) return '大瀬戸';
  if (Math.hypot(x - SETO.kitaseto.x, y - SETO.kitaseto.y) < SETO.kitaseto.r) return '北瀬戸';
  for (const b of BANKS) if (Math.hypot(x - b.x, y - b.y) < 1.6 * b.rx) return b.name;
  if (Math.hypot(x - FEATURES.nishiGyosho.x, y - FEATURES.nishiGyosho.y) < 450) return '西の漁礁';
  if (Math.hypot(x - FEATURES.okiGyosho.x, y - FEATURES.okiGyosho.y) < 500) return '沖の大型魚礁';
  if (Math.hypot(x - FEATURES.higashiSuna.x, y - FEATURES.higashiSuna.y) < 520) return '東の砂場';
  if (Math.hypot(x - FEATURES.higashiFukami.x, y - FEATURES.higashiFukami.y) < 450) return '東の深み';
  if (Math.hypot(x - FEATURES.matsubara.x, y - FEATURES.matsubara.y) < 1100) return '松原沖';
  if (islandDistOf(x, y, island('ooshima')) < 2000) return '沖の大島';
  if (Math.hypot(x - FEATURES.nanseiAsase.x, y - FEATURES.nanseiAsase.y) < 2200) return '南西の浅瀬';
  if (islandDistOf(x, y, island('gotoS')) < 2500) return '西の大島';
  if (islandDistOf(x, y, island('gotoM')) < 1800) return '中の島';
  if (islandDistOf(x, y, island('gotoN')) < 1500) return '北の小島';
  if (Math.hypot(x - FEATURES.hokutanSe.x, y - FEATURES.hokutanSe.y) < 1200) return '北の端の瀬';
  const hf = FEATURES.hokutoFuka;
  if (((x - hf.x) / 2600) ** 2 + ((y - hf.y) / 6000) ** 2 < 1) return '北東の深場';
  if (Math.hypot(x - FEATURES.nanseiAsase.x, y - FEATURES.nanseiAsase.y) < 2200) return '南西の浅瀬';
  if (islandDistOf(x, y, island('iki')) < 3200) return '東の大島';
  if (distPoly(x, y, VALLEY) < 1200) return '灘の谷';
  if (Math.hypot(x - FEATURES.higashiGyosho.x, y - FEATURES.higashiGyosho.y) < 1500) return '東の漁礁群';
  if (Math.hypot(x - FEATURES.chuoGyosho.x, y - FEATURES.chuoGyosho.y) < 1200) return '中央の漁礁群';
  if (Math.hypot(x - FEATURES.okiNoSe.x, y - FEATURES.okiNoSe.y) < 520) return '沖の瀬';
  if (Math.hypot(x - FEATURES.shimaSe.x, y - FEATURES.shimaSe.y) < 560) return '島の瀬';
  if (islandDistOf(x, y, island('shima')) < 1300) return '北の島';
  if (Math.hypot(x - FEATURES.ooSe.x, y - FEATURES.ooSe.y) < 750) return '西の大瀬';
  if (Math.hypot(x - FEATURES.higashiSone.x, y - FEATURES.higashiSone.y) < 600) return '東の曽根';
  if (Math.hypot(x - FEATURES.fukaba.x, y - FEATURES.fukaba.y) < 2300) return '沖の深場';
  if (x < -9000 && y > 6000) return '西沖';
  if (y > 3200) return '沖合';
  if (Math.hypot(x - FEATURES.kitaNoSe.x, y - FEATURES.kitaNoSe.y) < 420) return '北の瀬';
  if (Math.hypot(x - FEATURES.nishiNoNe.x, y - FEATURES.nishiNoNe.y) < 280) return '西の根';
  if (x > 2330 && y > 850) return '東の駆け上がり';
  if (Math.hypot(x - FEATURES.okiDeep.x, y - FEATURES.okiDeep.y) < 500) return '沖の深み';
  if (y - coastY(x) < 600) return '南の浅場';
  return '沖の平場';
}

/** Chart labels (fixed public knowledge — the geography, not fish). */
export const CHART_LABELS = [
  { name: '北の瀬', x: 2000, y: 2250 },
  { name: '西の根', x: 650, y: 1350 },
  { name: '東の駆け上がり', x: 2620, y: 1700 },
  { name: '沖の深み', x: 600, y: 2650 },
  { name: '沖の平場', x: 1350, y: 1700 },
  { name: '南の浅場', x: 700, y: 520 },
  { name: '沖の瀬', x: 1650, y: 4050 },
  { name: '西の大瀬', x: -2600, y: 7200 },
  { name: '東の曽根', x: 5600, y: 9500 },
  { name: '北の島', x: 1800, y: 14500 },
  { name: '島の瀬', x: 1450, y: 13450 },
  { name: '沖の深場', x: -1400, y: 16200 },
  { name: '七つ曽根', x: 2000, y: 27000 },
  { name: '沖の大島', x: -5000, y: 30000 },
  { name: '北の端の瀬', x: 8000, y: 33500 },
  { name: '北東の深場', x: 9000, y: 26000 },
  { name: '南西の浅瀬', x: -7500, y: 3000 },
  { name: '東の漁礁群', x: 9000, y: 5000 },
  { name: '中央の漁礁群', x: 0, y: 11000 },
  { name: '西の漁礁', x: -1500, y: 1750 },
  { name: '東の砂場', x: 4600, y: 950 },
  { name: '東の深み', x: 5600, y: 2800 },
  { name: '松原沖', x: 9700, y: 2350 },
  { name: '沖の大型魚礁', x: -400, y: 5200 },
  // 第5期
  { name: '大瀬戸', x: -7900, y: 12600 },
  { name: '北瀬戸', x: -6700, y: 19000 },
  { name: '西の大島', x: -8400, y: 8800 },
  { name: '中の島', x: -7200, y: 15900 },
  { name: '北の小島', x: -6200, y: 21700 },
  { name: '東の大島', x: 10400, y: 16200 },
  { name: '灘の谷', x: 1200, y: 20600 },
  { name: '西沖', x: -9800, y: 24000 },
  ...BANKS.map((b) => ({ name: b.name, x: b.x, y: b.y })),
];

// ---------------------------------------------------------------------------
// Sea conditions of one day. Closed-form functions of game time so that any
// view, replay or fast-forward reads the same values.

// 玄界灘の水温（本作設定）: monthly means of the surface water, April to March,
// shaped after the published observations of the 筑前海 (coldest about 14 ℃ in
// March, warmest about 27 ℃ at the turn of August and September). A game
// setting, not a reproduction of real data.
export const WATER_TEMP_MONTHLY = [15.3, 17.6, 20.6, 24.0, 26.8, 26.4, 23.6, 20.8, 18.2, 16.0, 14.6, 14.2];

/** The plain seasonal curve at a year position 0..1 (0 = 1 April), smooth (periodic Catmull-Rom). */
export function seasonCurve(pos) {
  const T = WATER_TEMP_MONTHLY;
  const n = T.length;
  const x = (((pos * n - 0.5) % n) + n) % n;
  const i = Math.floor(x);
  const u = x - i;
  const p0 = T[(i - 1 + n) % n];
  const p1 = T[i];
  const p2 = T[(i + 1) % n];
  const p3 = T[(i + 2) % n];
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
}

/**
 * Water temperature of the day before rounding: the seasonal curve, a warm or
 * cold year (about ±0.8 ℃, changing slowly across the years) and a few days'
 * wobble (cold or warm water coming in).
 */
export function seasonalTemp(worldSeed, day) {
  const year = noise1(worldSeed * 5 + 3, day / YEAR_DAYS) * 0.8;
  const spell = noise1(worldSeed * 3 + 5, (day * 15) / SEASON_DAYS / 2.5) * 0.35; // a day stands for more of the real calendar in a shorter season
  return seasonCurve(yearPos(day)) + year + spell;
}

/** How warm or cold this year runs compared with the usual curve (℃). */
export function yearAnomaly(worldSeed, day) {
  return Math.round(noise1(worldSeed * 5 + 3, day / YEAR_DAYS) * 0.8 * 10) / 10;
}

export function tideOfDay(day) {
  const n = calendarDays();
  const cyc = TIDE_CYCLES[n];
  return cyc[(((day + TIDE_OFFSETS[n]) % cyc.length) + cyc.length) % cyc.length];
}

/** The day's water temperature before rounding (season curve, or the early-season script with 15-day seasons). */
function rawTemp(worldSeed, day) {
  const script = SEASON_DAYS === 15 ? SEASON_SCRIPT[day] : null; // the script's water belongs to a 15-day spring
  return script && script.cond && script.cond.waterTemp != null ? script.cond.waterTemp : seasonalTemp(worldSeed, day);
}

/**
 * Season of the sea (本作設定): the calendar season and what the water is doing
 * — public knowledge in port, like the tide table. 乗っ込み: while the water
 * warms through about 15–18 ℃ in spring, マダイ gather on the flanks of 北の瀬
 * (game setting, not a biological claim).
 */
export function seasonOf(worldSeed, day) {
  const t = rawTemp(worldSeed, day);
  // 15-day seasons: the change per day over two days; shorter seasons: over one day, with the threshold scaled to the faster change
  const trend = SEASON_DAYS === 15 ? Math.round(((t - rawTemp(worldSeed, day - 2)) / 2) * 100) / 100 : Math.round((t - rawTemp(worldSeed, day - 1)) * 100) / 100;
  const thr = (0.12 * 15) / SEASON_DAYS;
  let label;
  if (trend >= thr) label = '水温の上がる時期';
  else if (trend <= -thr) label = '水温の下がる時期';
  else if (t >= 24) label = '水温の高い時期';
  else if (t <= 15.5) label = '水温の低い時期';
  else label = '水温の落ち着いた時期';
  const cal = calendarOf(day);
  return { label, trend, nokkomi: trend >= thr && t >= 14.6 && t <= 18.2, name: cal.seasonName, id: cal.season, dayOfSeason: cal.dayOfSeason, dateLabel: cal.dateLabel, calendar: cal.label };
}

/**
 * The day's weather (本作設定), a pure function of (seed, day). Nobody is kept
 * in port by the weather (R17: a season has only a few days); a bad day is the
 * player's own call to rest. やや時化: a strong wind (the boat drifts fast,
 * the sea is rough) — most often in winter (the north-west monsoon), and for
 * two days when a typhoon passes far off in late summer. 霧: morning fog that
 * lifts between 7:30 and 10:30 — most often in spring. The scripted first
 * days are fair.
 */
const ROUGH_BY_SEASON = [0.1, 0.08, 0.14, 0.3];
const FOG_BY_SEASON = [0.24, 0.1, 0.06, 0.05];
function typhoonOn(worldSeed, day) {
  // late summer (August–September): a typhoon passing far off makes two rough days
  // (one day when a season is shorter than 15 days); the window is the same part of the year
  const yd = yearDay(day);
  const lo = Math.round((21 * YEAR_DAYS) / 60);
  const hi = Math.round((29 * YEAR_DAYS) / 60);
  const len = SEASON_DAYS === 15 ? 2 : 1;
  if (yd < lo || yd > hi) return false;
  const year = Math.floor((day - 1) / YEAR_DAYS);
  for (let k = 0; k < 2; k++) {
    if (hashFloat(worldSeed, year, k, 709) > 0.6) continue;
    const start = lo + Math.floor(hashFloat(worldSeed, year, k, 710) * (hi - lo));
    if (yd >= start && yd < start + len) return true;
  }
  return false;
}
export function weatherOf(worldSeed, day) {
  const fair = { kind: 'fine', label: '晴れ', storm: false, rough: false, fog: null };
  if (SEASON_SCRIPT[day] || day < 1 || isTrialDay(day)) return fair;
  const si = calendarOf(day).seasonIndex;
  if (typhoonOn(worldSeed, day)) return { kind: 'rough', label: '台風のうねり（風が強い）', storm: false, rough: true, typhoon: true, fog: null };
  if (hashFloat(worldSeed, day, 703) < ROUGH_BY_SEASON[si]) return { kind: 'rough', label: si === 3 ? 'やや時化（北西の季節風）' : 'やや時化（風が強い）', storm: false, rough: true, fog: null };
  if (hashFloat(worldSeed, day, 702) < FOG_BY_SEASON[si]) {
    const until = Math.round((7.5 + hashFloat(worldSeed, day, 705) * 3) * 3600);
    const vis = Math.round(150 + hashFloat(worldSeed, day, 706) * 250);
    return { kind: 'fog', label: `朝霧（${Math.floor(until / 3600)}時ごろまで）`, storm: false, rough: false, fog: { until, vis } };
  }
  const cloudy = hashFloat(worldSeed, day, 707) < (si === 3 ? 0.55 : 0.35);
  return { kind: cloudy ? 'cloudy' : 'fine', label: cloudy ? 'くもり' : '晴れ', storm: false, rough: false, fog: null };
}

/** Was the day before a rough one (the coastal water is stirred and muddy)? */
export function afterRough(worldSeed, day) {
  return day > 1 && weatherOf(worldSeed, day - 1).rough;
}

/** How far one can see at time t (m): the fog lifts over half an hour; otherwise clear. */
export function visibilityAt(cond, t) {
  const f = cond.weather && cond.weather.fog;
  if (!f) return 3000;
  if (t >= f.until) return 3000;
  const k = Math.max(0, Math.min(1, (f.until - t) / 1800));
  return f.vis + (3000 - f.vis) * (1 - k);
}

// Prevailing winds by season (本作設定, the direction the wind blows TOWARD):
// winter's north-westerly blows toward the south-east, summer's south-westerly
// toward the north-east; spring and autumn are changeable.
const WIND_TOWARD = [null, (40 * Math.PI) / 180, null, (135 * Math.PI) / 180];
export function makeDayConditions(worldSeed, day) {
  const [tideName, tideAmp] = tideOfDay(day);
  const highWater = (day * HW_STEP[calendarDays()] + Math.floor(hashFloat(worldSeed, day, 11) * 3600)) % TIDE_PERIOD;
  const si = calendarOf(day).seasonIndex;
  let windDir = hashFloat(worldSeed, day, 21) * Math.PI * 2; // direction wind blows TOWARD
  if (WIND_TOWARD[si] != null && hashFloat(worldSeed, day, 23) < 0.7) windDir = WIND_TOWARD[si] + (hashFloat(worldSeed, day, 24) - 0.5) * 1.4;
  let windSpeed = 1 + hashFloat(worldSeed, day, 22) * (si === 3 ? 7.5 : 6.5);
  let waterTemp = seasonalTemp(worldSeed, day);
  const script = SEASON_SCRIPT[day];
  if (script && script.cond) {
    if (script.cond.windSpeed != null) windSpeed = script.cond.windSpeed;
    if (script.cond.windDirDeg != null) windDir = (script.cond.windDirDeg * Math.PI) / 180;
    if (script.cond.waterTemp != null && SEASON_DAYS === 15) waterTemp = script.cond.waterTemp; // the scripted water is a 15-day spring's
  }
  const weather = weatherOf(worldSeed, day);
  if (isTrialDay(day)) {
    windSpeed = TRIAL.windSpeed; // 1日試遊: a calm, fine day
    waterTemp = TRIAL.waterTemp;
  } else if (weather.typhoon) windSpeed = 9 + hashFloat(worldSeed, day, 708) * 2.5;
  else if (weather.rough) windSpeed = 8 + hashFloat(worldSeed, day, 708) * 2.5;
  const axis = (40 * Math.PI) / 180; // flood current flows toward NE
  return {
    weather,
    day,
    tideName,
    tideAmp,
    highWater,
    windDir,
    windSpeed,
    waterTemp: Math.round(waterTemp * 10) / 10,
    axis,
    seasonIndex: si,
    seed: worldSeed,
    season: seasonOf(worldSeed, day),
    sun: dayTimes(day),
    afterRough: afterRough(worldSeed, day),
  };
}

/**
 * The forecast the player reads in port: tides are exact (tables), wind and
 * water temperature carry a small, deterministic forecast error. Forecast and
 * the conditions met at sea are therefore not the same thing.
 */
export function forecastOf(cond) {
  const e1 = (hashFloat(cond.seed, cond.day, 91) - 0.5) * 2.4;
  const e2 = (hashFloat(cond.seed, cond.day, 92) - 0.5) * 0.6;
  return {
    ...cond,
    forecast: true,
    windSpeed: Math.max(0.5, Math.round((cond.windSpeed + e1) * 2) / 2),
    waterTemp: Math.round((cond.waterTemp + e2) * 10) / 10,
  };
}

export function tideClass(tideName) {
  if (tideName === '大潮') return '大潮';
  if (tideName === '中潮') return '中潮';
  return '小潮系';
}

export function windBand(speed) {
  if (speed < 4) return '弱';
  if (speed < 6.5) return 'やや強';
  return '強';
}

// Where the tide runs harder or turns (本作設定): the straits between the island chain
// speed the stream up and bend it along the channel; the shallows speed it a little;
// far offshore a steady warm current (対馬暖流) runs toward the NE all day, stronger in summer.
const STRAITS = [
  { id: 'oseto', x: -7900, y: 12600, r: 1500, k: 2.4, axisDeg: 100 },
  { id: 'kitaseto', x: -6700, y: 19000, r: 1400, k: 2.0, axisDeg: 95 },
];
const FLOW_BASE_AXIS = (40 * Math.PI) / 180;
const FLOW_TILE = 500;
const flowTiles = new Map();
function flowRaw(x, y) {
  let k = 1;
  let axis = FLOW_BASE_AXIS;
  for (const st of STRAITS) {
    const w = Math.exp(-((x - st.x) ** 2 + (y - st.y) ** 2) / (st.r * st.r));
    k += (st.k - 1) * w;
    axis += ((st.axisDeg * Math.PI) / 180 - FLOW_BASE_AXIS) * w;
  }
  const d = baseDepthAt(x, y) || 1.5;
  k *= Math.max(0.85, Math.min(1.6, Math.sqrt(90 / Math.max(15, d))));
  const s = y - coastY(x);
  const near = Math.max(0, Math.min(1, islandDistAll(x, y) / 3000));
  const kuro = 0.16 * Math.max(0, Math.min(1, (s - 2000) / 7000)) * (0.4 + 0.6 * near);
  return { k, axis, kuro };
}
/** Local flow character at (x, y): k (tide strength factor), axis (flood direction, rad), kuro (background warm current, m/s). */
export function flowAt(x, y) {
  const key = Math.round(x / FLOW_TILE) * 100000 + Math.round(y / FLOW_TILE);
  let f = flowTiles.get(key);
  if (!f) {
    f = flowRaw(Math.round(x / FLOW_TILE) * FLOW_TILE, Math.round(y / FLOW_TILE) * FLOW_TILE);
    flowTiles.set(key, f);
  }
  return f;
}

/**
 * Current vector (m/s) at time t (seconds since midnight) at (x, y): the tide (strength and direction
 * depend on the place) plus the warm current in the offshore. Without a place: off the port.
 */
export function currentAt(cond, t, x = PORT.dock.x, y = PORT.dock.y + 1500) {
  const phase = (2 * Math.PI * (t - cond.highWater)) / TIDE_PERIOD;
  const f = flowAt(x, y);
  const s = cond.tideAmp * Math.sin(phase) * f.k;
  const kuro = f.kuro * (KURO_SEASON[cond.seasonIndex ?? 0] ?? 1);
  return {
    x: Math.sin(f.axis) * s + 0.03 + Math.sin(0.79) * kuro,
    y: Math.cos(f.axis) * s + Math.cos(0.79) * kuro,
  };
}

/**
 * タイドグラフ: the tide's height above datum (m) at time t. The stream (currentAt)
 * runs hardest half-way between high and low water; the height peaks at high
 * water. The range follows the tide of the day (大潮 about 2 m, 長潮 well under 1 m).
 */
export function tideHeightAt(cond, t) {
  const phase = (2 * Math.PI * (t - cond.highWater)) / TIDE_PERIOD;
  return 1.1 + (cond.tideAmp / 0.34) * 1.0 * Math.cos(phase);
}

/** Samples for a tide graph from t0 to t1: { t, h (m), speed (m/s), dir } every `step` s. */
export function tideCurve(cond, t0, t1, step = 600, x, y) {
  const out = [];
  for (let t = t0; t <= t1 + 1; t += step) {
    const c = currentAt(cond, t, x, y);
    out.push({ t, h: tideHeightAt(cond, t), speed: Math.hypot(c.x, c.y), dir: compass8(c.x, c.y) });
  }
  return out;
}

/** Wind vector (m/s, the direction it blows toward). Slow variation over the day. */
export function windAt(cond, t) {
  const v = 1 + 0.2 * noise1(cond.seed * 7 + cond.day, t / 3600);
  const d = cond.windDir + 0.25 * noise1(cond.seed * 13 + cond.day, t / 5400);
  return { x: Math.sin(d) * cond.windSpeed * v, y: Math.cos(d) * cond.windSpeed * v };
}

/** Compass label for a vector direction (toward). */
export function compass8(vx, vy) {
  const names = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  const ang = Math.atan2(vx, vy); // 0 = north, clockwise
  const i = Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
  return names[i];
}

/** Short human forecast for the port screen (from the day's conditions only). */
export function forecastText(cond) {
  const lines = [];
  if (cond.weather) lines.push(`天気：${cond.weather.label}`);
  lines.push(`潮回り：${cond.tideName}`);
  const from = compass8(-Math.sin(cond.windDir), -Math.cos(cond.windDir));
  // 風を言葉で: how easily the boat is pushed (流されやすさ), and the far sea getting rough (沖の群れが減る) from 6.5 m/s
  const drifty = cond.windSpeed >= 6 ? '強い' : cond.windSpeed < 3 ? '弱い' : 'ふつう';
  lines.push(`風：${from}の風 ${cond.windSpeed.toFixed(1)}m/s 前後（流されやすさ：${drifty}）${cond.windSpeed >= OFFSHORE.windMin ? '・沖は荒れ気味（沖の群れが減る）' : ''}`);
  lines.push(`水温：${cond.waterTemp.toFixed(1)}℃前後`);
  if (cond.season) lines.push(`季節：${cond.season.calendar || ''}・${cond.season.label}（ここ2日で水温${cond.season.trend >= 0 ? '+' : ''}${cond.season.trend.toFixed(1)}℃/日）${cond.season.nokkomi ? '・マダイの乗っ込みの頃' : ''}`);
  if (cond.sun) lines.push(`日の出 ${fmtClock(cond.sun.sunrise)}・日の入り ${fmtClock(cond.sun.sunset)}（出港 ${fmtClock(cond.sun.depart)}、${fmtClock(cond.sun.end)}に帰港を始める）`);
  // describe the tide from departure until the trip ends by sampling the closed form
  const parts = [];
  let prev = null;
  const endH = cond.sun ? cond.sun.end / 3600 : 16;
  for (let h = Math.floor((cond.sun ? cond.sun.depart : 5 * 3600) / 1800) / 2; h <= endH; h += 0.5) {
    const c = currentAt(cond, h * 3600);
    const sp = Math.hypot(c.x, c.y);
    const label = sp < 0.1 ? '潮止まり' : `${compass8(c.x, c.y)}へ流れる`;
    if (label !== prev) {
      parts.push(`${fmtClock(h * 3600)} ${label}`);
      prev = label;
    }
  }
  lines.push(`潮流（予報）：${parts.join(' → ')}`);
  lines.push('瀬や根では、潮が当たる側（潮表）にエサが溜まり、魚が付きやすい。北東へ流れる時は南西側、南西へ流れる時は北東側。');
  return lines;
}

/** A clock time that may run past midnight (a night trip): 「翌01:30」. */
export function fmtClockNight(t) {
  return `${t >= 24 * 3600 ? '翌' : ''}${fmtClock(t)}`;
}

export function fmtClock(t) {
  const h = Math.floor(t / 3600) % 24;
  const m = Math.floor((t % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
