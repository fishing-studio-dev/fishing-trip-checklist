// Fixed geography of the fictional sea area and the day's sea conditions.
// Coordinates: metres, x = east, y = north. Port is on the south coast.
import { AREA, PORT, TIDE_CYCLE, TIDE_PERIOD, TIDE_OFFSET, SEASON_SCRIPT } from './data.js';
import { hashFloat, noise1 } from './rng.js';
import { YEAR_DAYS, yearPos, yearDay, calendarOf, dayTimes } from './calendar.js';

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

/** Distance from the island's shore (negative inside it). */
function islandDist(x, y) {
  const f = FEATURES.shima;
  const a = Math.atan2(y - f.y, x - f.x);
  return Math.hypot(x - f.x, y - f.y) - f.r * (1 + 0.12 * Math.sin(3 * a + 0.8) + 0.06 * Math.sin(7 * a));
}

/** Distance from 沖の大島's shore (negative inside it). */
function bigIslandDist(x, y) {
  const f = FEATURES.ooshima;
  const a = Math.atan2(y - f.y, x - f.x);
  return Math.hypot(x - f.x, y - f.y) - f.r * (1 + 0.12 * Math.sin(3 * a + 1.9) + 0.06 * Math.sin(7 * a + 0.4));
}

export function isLand(x, y) {
  return y < coastY(x) || islandDist(x, y) < 0 || bigIslandDist(x, y) < 0;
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

/** Water depth (m, positive) of the large-scale seabed (the printed chart). Land returns 0. */
export function baseDepthAt(x, y) {
  const s = y - coastY(x);
  if (s <= 0) return 0;
  // deepening offshore, levelling off at about 100 m far out (玄界灘)
  let d = 3 + 22 * (1 - Math.exp(-s / 700)) + 0.012 * Math.min(s, 5000) + 32 * (1 - Math.exp(-Math.max(0, s - 5000) / 5000)) + 20 * (1 - Math.exp(-Math.max(0, s - 18000) / 8000));
  // 北の瀬: reef rising to ~16 m, with a rough top
  const reef = gauss2(x, y, FEATURES.kitaNoSe);
  d -= FEATURES.kitaNoSe.h * reef * (1 + 0.08 * Math.sin(x / 23) * Math.sin(y / 31));
  // 西の根: rocky patch
  d -= FEATURES.nishiNoNe.h * gauss2(x, y, FEATURES.nishiNoNe);
  // 東の駆け上がり: drop-off east of x≈2450 north of y≈900
  // (第4期: the step fades out beyond the old sea's north edge instead of running 36 km as a wall)
  d += 12 * smoothstep(2380, 2560, x) * smoothstep(800, 1100, y) * (1 - smoothstep(18000, 21000, y));
  // 沖の深み
  d -= FEATURES.okiDeep.h * gauss2(x, y, FEATURES.okiDeep);
  // 沖の瀬: far reef with a rough top
  d -= FEATURES.okiNoSe.h * gauss2(x, y, FEATURES.okiNoSe) * (1 + 0.06 * Math.sin(x / 19) * Math.sin(y / 27));
  // the wider sea: 西の大瀬, 東の曽根, 島の瀬, 沖の深場 and the shoaling round the island
  d -= FEATURES.ooSe.h * gauss2(x, y, FEATURES.ooSe) * (1 + 0.07 * Math.sin(x / 21) * Math.sin(y / 29));
  d -= FEATURES.higashiSone.h * gauss2(x, y, FEATURES.higashiSone);
  d -= FEATURES.shimaSe.h * gauss2(x, y, FEATURES.shimaSe) * (1 + 0.06 * Math.sin(x / 17) * Math.sin(y / 23));
  d -= FEATURES.fukaba.h * gauss2(x, y, FEATURES.fukaba);
  // 第4期: 七つ曽根 (ridge and seven peaks), 北の端の瀬, 北東の深場
  // (the far grounds are skipped in the near sea: their terms are far below a millimetre there)
  if (y > 10000) {
    const hf = FEATURES.hokutoFuka;
    d -= hf.h * Math.exp(-(((x - hf.x) / hf.rx) ** 2) - ((y - hf.y) / hf.ry) ** 2);
  }
  if (y > 19000) {
    const nn = nanatsuAt(x, y);
    d -= nn.relief * (1 + 0.08 * Math.sin(x / 19) * Math.sin(y / 23));
    d -= FEATURES.hokutanSe.h * gauss2(x, y, FEATURES.hokutanSe) * (1 + 0.06 * Math.sin(x / 17) * Math.sin(y / 23));
  }
  const isl = islandDist(x, y);
  if (isl < 2200) d = Math.min(d, 2 + Math.max(0, isl) * 0.045);
  if (y > 24000) {
    const bisl = bigIslandDist(x, y);
    if (bisl < 2500) d = Math.min(d, 2 + Math.max(0, bisl) * 0.04);
  }
  // fine roughness
  d += 0.5 * Math.sin(x / 37) * Math.sin(y / 53);
  return Math.max(1.5, d);
}

/** Bottom type used for sounder echo thickness (visual cue only). */
export function bottomIsRocky(x, y) {
  return gauss2(x, y, FEATURES.kitaNoSe) > 0.25 || gauss2(x, y, FEATURES.nishiNoNe) > 0.3 || gauss2(x, y, FEATURES.okiNoSe) > 0.3 || gauss2(x, y, FEATURES.ooSe) > 0.3 || gauss2(x, y, FEATURES.higashiSone) > 0.3 || gauss2(x, y, FEATURES.shimaSe) > 0.3 || islandDist(x, y) < 250 || (y > 19000 && (bigIslandDist(x, y) < 300 || nanatsuAt(x, y).relief > 25 || gauss2(x, y, FEATURES.hokutanSe) > 0.3)) || !!structureAt(x, y);
}

export function areaNameAt(x, y) {
  if (isLand(x, y)) return '陸';
  const dPort = Math.hypot(x - PORT.dock.x, y - PORT.dock.y);
  if (dPort < 450) return '港前';
  // 第4期: the far grounds
  const nn = nanatsuAt(x, y);
  if (Math.abs(nn.u) < 5600 && Math.abs(nn.v) < 2600) return '七つ曽根';
  if (bigIslandDist(x, y) < 2000) return '沖の大島';
  if (Math.hypot(x - FEATURES.hokutanSe.x, y - FEATURES.hokutanSe.y) < 1200) return '北の端の瀬';
  const hf = FEATURES.hokutoFuka;
  if (((x - hf.x) / 2600) ** 2 + ((y - hf.y) / 6000) ** 2 < 1) return '北東の深場';
  if (Math.hypot(x - FEATURES.nanseiAsase.x, y - FEATURES.nanseiAsase.y) < 2200) return '南西の浅瀬';
  if (Math.hypot(x - FEATURES.higashiGyosho.x, y - FEATURES.higashiGyosho.y) < 1500) return '東の漁礁群';
  if (Math.hypot(x - FEATURES.chuoGyosho.x, y - FEATURES.chuoGyosho.y) < 1200) return '中央の漁礁群';
  if (Math.hypot(x - FEATURES.okiNoSe.x, y - FEATURES.okiNoSe.y) < 520) return '沖の瀬';
  if (Math.hypot(x - FEATURES.shimaSe.x, y - FEATURES.shimaSe.y) < 560) return '島の瀬';
  if (islandDist(x, y) < 1300) return '北の島';
  if (Math.hypot(x - FEATURES.ooSe.x, y - FEATURES.ooSe.y) < 750) return '西の大瀬';
  if (Math.hypot(x - FEATURES.higashiSone.x, y - FEATURES.higashiSone.y) < 600) return '東の曽根';
  if (Math.hypot(x - FEATURES.fukaba.x, y - FEATURES.fukaba.y) < 2300) return '沖の深場';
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
  const spell = noise1(worldSeed * 3 + 5, day / 2.5) * 0.35;
  return seasonCurve(yearPos(day)) + year + spell;
}

/** How warm or cold this year runs compared with the usual curve (℃). */
export function yearAnomaly(worldSeed, day) {
  return Math.round(noise1(worldSeed * 5 + 3, day / YEAR_DAYS) * 0.8 * 10) / 10;
}

export function tideOfDay(day) {
  return TIDE_CYCLE[(((day + TIDE_OFFSET) % 15) + 15) % 15];
}

/** The day's water temperature before rounding (season curve, or the early-season script). */
function rawTemp(worldSeed, day) {
  const script = SEASON_SCRIPT[day];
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
  const trend = Math.round(((t - rawTemp(worldSeed, day - 2)) / 2) * 100) / 100;
  let label;
  if (trend >= 0.12) label = '水温の上がる時期';
  else if (trend <= -0.12) label = '水温の下がる時期';
  else if (t >= 24) label = '水温の高い時期';
  else if (t <= 15.5) label = '水温の低い時期';
  else label = '水温の落ち着いた時期';
  const cal = calendarOf(day);
  return { label, trend, nokkomi: trend >= 0.12 && t >= 14.6 && t <= 18.2, name: cal.seasonName, id: cal.season, dayOfSeason: cal.dayOfSeason, dateLabel: cal.dateLabel, calendar: cal.label };
}

/**
 * The day's weather (本作設定), a pure function of (seed, day). Nobody is kept
 * in port by the weather (R17: a season has only 15 days); a bad day is the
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
  const yd = yearDay(day);
  if (yd < 21 || yd > 29) return false;
  const year = Math.floor((day - 1) / YEAR_DAYS);
  for (let k = 0; k < 2; k++) {
    if (hashFloat(worldSeed, year, k, 709) > 0.6) continue;
    const start = 21 + Math.floor(hashFloat(worldSeed, year, k, 710) * 8);
    if (yd === start || yd === start + 1) return true;
  }
  return false;
}
export function weatherOf(worldSeed, day) {
  const fair = { kind: 'fine', label: '晴れ', storm: false, rough: false, fog: null };
  if (SEASON_SCRIPT[day] || day < 1) return fair;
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
  const highWater = (day * 50 * 60 + Math.floor(hashFloat(worldSeed, day, 11) * 3600)) % TIDE_PERIOD;
  const si = calendarOf(day).seasonIndex;
  let windDir = hashFloat(worldSeed, day, 21) * Math.PI * 2; // direction wind blows TOWARD
  if (WIND_TOWARD[si] != null && hashFloat(worldSeed, day, 23) < 0.7) windDir = WIND_TOWARD[si] + (hashFloat(worldSeed, day, 24) - 0.5) * 1.4;
  let windSpeed = 1 + hashFloat(worldSeed, day, 22) * (si === 3 ? 7.5 : 6.5);
  let waterTemp = seasonalTemp(worldSeed, day);
  const script = SEASON_SCRIPT[day];
  if (script && script.cond) {
    if (script.cond.windSpeed != null) windSpeed = script.cond.windSpeed;
    if (script.cond.windDirDeg != null) windDir = (script.cond.windDirDeg * Math.PI) / 180;
    if (script.cond.waterTemp != null) waterTemp = script.cond.waterTemp;
  }
  const weather = weatherOf(worldSeed, day);
  if (weather.typhoon) windSpeed = 9 + hashFloat(worldSeed, day, 708) * 2.5;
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

/** Tidal current vector (m/s) at time t (seconds since midnight). */
export function currentAt(cond, t) {
  const phase = (2 * Math.PI * (t - cond.highWater)) / TIDE_PERIOD;
  // flood flows NE for half the cycle, ebb SW; slack at turning points
  const s = cond.tideAmp * Math.sin(phase);
  return {
    x: Math.sin(cond.axis) * s + 0.03,
    y: Math.cos(cond.axis) * s,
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
export function tideCurve(cond, t0, t1, step = 600) {
  const out = [];
  for (let t = t0; t <= t1 + 1; t += step) {
    const c = currentAt(cond, t);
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
  lines.push(`風：${from}の風 ${cond.windSpeed.toFixed(1)}m/s 前後`);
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
