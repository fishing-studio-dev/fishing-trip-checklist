// 景色（2.5D）の計算（PLAN_R17）。DOM を使わない：時刻ごとの色、太陽と月の位置、船から見た陸の形、海面の距離と画面の高さ。
// 絵を描くのは scene2d.js。ここは node のテストから直接呼べる。
import { coastY, ISLANDS, islandDistOf } from '../core/sea.js';
import { PORT } from '../core/data.js';

export const TAU = Math.PI * 2;
/** 画面の高さ1に対する、方位1ラジアンの幅（横の見える範囲は 16:9 でおよそ 84°）。 */
export const PPR = 1.213;
/** 目の高さ（m）。海面の距離 d は、水平線から PPR×高さ×EYE/d だけ下に見える。 */
export const EYE = 9;
/** 船の点（船の中心）は、水平線からこの割合（×画面の高さ）だけ下。 */
export const HZ_GAP = 0.27;

export function h1(n) {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
export const h2 = (a, b) => h1(a * 7919 + b * 104729 + 13);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** An angle brought into -π..π. */
export function wrapPi(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

// ---------------------------------------------------------------- colours
const rgbCache = new Map();
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    if (rgbCache.size > 4000) rgbCache.clear();
    rgbCache.set(hex, c);
  }
  return c;
}
const hex2 = (v) => Math.round(v).toString(16).padStart(2, '0');
export function mixHex(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  const k = clamp(t, 0, 1);
  return '#' + hex2(lerp(A[0], B[0], k)) + hex2(lerp(A[1], B[1], k)) + hex2(lerp(A[2], B[2], k));
}
export function mix(a, b, t, alpha) {
  const A = rgb(a);
  const B = rgb(b);
  const k = clamp(t, 0, 1);
  const r = Math.round(lerp(A[0], B[0], k));
  const g = Math.round(lerp(A[1], B[1], k));
  const bl = Math.round(lerp(A[2], B[2], k));
  return alpha == null ? `rgb(${r},${g},${bl})` : `rgba(${r},${g},${bl},${alpha})`;
}
export const rgba = (hex, a) => mix(hex, hex, 0, a);
/** Colour of a list of [stop, hex] at position p (0..1). */
export function rampHex(stops, p) {
  if (p <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (p <= stops[i][0]) return mixHex(stops[i - 1][1], stops[i][1], (p - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  }
  return stops[stops.length - 1][1];
}

// 選ばれた画風 24（ペンの線＋ポスターカラー）の4つの時間の色。sky は上（0）から水平線（1）。
const SKY_AT = [0, 0.3, 0.6, 0.82, 1];
const RAW = {
  morning: { sky: [[0, '#5f8fc4'], [0.5, '#a8c8dc'], [0.82, '#f4d9b0'], [1, '#f8e8c4']], body: '#fff0c8', seaFar: '#93bccb', seaNear: '#2f6890', crest: '#fbf6e8', path: '#f8dca8', islFar: '#8aa8bc', islNear: '#4a7068', line: '#2a2430', cloud: '#fff6e4', cloudSh: '#c2aab8', cloudHi: '#ffe6b8', tint: '#f4c898', tintA: 0.1, dark: 0, night: 0 },
  day: { sky: [[0, '#3f7fc0'], [0.55, '#7ab0dc'], [1, '#cfe6ee']], body: '#fffbe6', seaFar: '#62aac6', seaNear: '#1f5f90', crest: '#fbfaf0', path: '#fff6dc', islFar: '#7fa6b4', islNear: '#3f7a52', line: '#2a2430', cloud: '#fdfcf4', cloudSh: '#a4bcd4', cloudHi: '#ffffff', tint: '#ffffff', tintA: 0, dark: 0, night: 0 },
  evening: { sky: [[0, '#4a4a8a'], [0.42, '#b8727c'], [0.76, '#f4a860'], [1, '#fbd88a']], body: '#ffe8a8', seaFar: '#c48c78', seaNear: '#3a3468', crest: '#ffe9c8', path: '#f8c070', islFar: '#6a5a80', islNear: '#33284a', line: '#2a2430', cloud: '#ffc890', cloudSh: '#84587e', cloudHi: '#ffe4a8', tint: '#f09848', tintA: 0.18, dark: 0.12, night: 0 },
  night: { sky: [[0, '#0c1838'], [0.6, '#1c3460'], [1, '#34558a']], body: '#f6f0d0', seaFar: '#1c3c68', seaNear: '#081830', crest: '#b8c8d8', path: '#d8d8b8', islFar: '#12244a', islNear: '#081228', line: '#070b18', cloud: '#2c4470', cloudSh: '#162848', cloudHi: '#48608c', tint: '#0c1838', tintA: 0.5, dark: 0.32, night: 1 },
};
export const KEYS = Object.fromEntries(Object.entries(RAW).map(([k, p]) => [k, { ...p, sky: SKY_AT.map((s) => [s, rampHex(p.sky, s)]) }]));
const COLOUR_KEYS = ['body', 'seaFar', 'seaNear', 'crest', 'path', 'islFar', 'islNear', 'line', 'cloud', 'cloudSh', 'cloudHi', 'tint'];
const NUMBER_KEYS = ['tintA', 'dark', 'night'];

// 色の時刻（paletteHour：日の出 5.25、日の入り 16.9 に合わせた時刻）ごとの、つなぎ方。
const SEGMENTS = [[4.25, 'night'], [5.4, 'morning'], [7.0, 'morning'], [9.0, 'day'], [15.0, 'day'], [16.4, 'evening'], [17.2, 'evening'], [18.4, 'night']];
const STEPS = 16;

/** Map clock time (s) onto the palette's hours so that the day's real sunrise and sunset fall at 5.25 and 16.9. */
export function paletteHour(t, sun) {
  if (!sun) return t / 3600;
  const R = 5.25;
  const S = 16.9;
  if (t <= sun.sunrise) return R + (t - sun.sunrise) / 3600;
  if (t >= sun.sunset) return S + (t - sun.sunset) / 3600;
  return R + ((t - sun.sunrise) / (sun.sunset - sun.sunrise)) * (S - R);
}

/** Which two key palettes the hour lies between: { a, b, k } with k in steps of 1/16 (so that a picture made from it can be kept). */
export function paletteMix(ph) {
  if (ph <= SEGMENTS[0][0] || ph >= SEGMENTS[SEGMENTS.length - 1][0]) return { a: 'night', b: 'night', k: 0 };
  for (let i = 1; i < SEGMENTS.length; i++) {
    if (ph <= SEGMENTS[i][0]) {
      const a = SEGMENTS[i - 1][1];
      const b = SEGMENTS[i][1];
      if (a === b) return { a, b, k: 0 };
      return { a, b, k: Math.round(((ph - SEGMENTS[i - 1][0]) / (SEGMENTS[i][0] - SEGMENTS[i - 1][0])) * STEPS) / STEPS };
    }
  }
  return { a: 'night', b: 'night', k: 0 };
}

const SEASON_TINT = { spring: ['#2f6a7a', 0.15], summer: ['#148aa0', 0.32], autumn: ['#2a5a70', 0.15], winter: ['#34505e', 0.35] };
const palCache = new Map();
/**
 * The colours of the picture: the hour (paletteHour), the season, the weather ('fine' | 'cloudy' | 'rough' | 'fog') and the
 * visibility (m). The result carries `id`, which changes only when a colour changes.
 */
export function paletteAt(ph, opt = {}) {
  const { a, b, k } = paletteMix(ph);
  const season = SEASON_TINT[opt.season] ? opt.season : '';
  const weather = opt.weather === 'cloudy' || opt.weather === 'rough' ? opt.weather : 'fine';
  const vis = opt.visibility == null ? 3000 : opt.visibility;
  const fog = vis < 2500 ? Math.round(Math.min(0.8, (2500 - vis) / 2000) * 10) / 10 : 0;
  const id = `${a}:${b}:${k}:${season}:${weather}:${fog}`;
  let p = palCache.get(id);
  if (p) return p;
  const A = KEYS[a];
  const B = KEYS[b];
  p = { id, sky: A.sky.map(([s, c], i) => [s, mixHex(c, B.sky[i][1], k)]) };
  for (const key of COLOUR_KEYS) p[key] = mixHex(A[key], B[key], k);
  for (const key of NUMBER_KEYS) p[key] = lerp(A[key], B[key], k);
  // 太陽・月の道の濃さ（昼は弱い）
  p.pathA = lerp(a === 'day' ? 0.35 : 1, b === 'day' ? 0.35 : 1, k);
  p.overcast = 0;
  if (season) {
    const [tc, ta] = SEASON_TINT[season];
    const amt = ta * (1 - 0.7 * p.night);
    p.seaFar = mixHex(p.seaFar, tc, amt * 0.6);
    p.seaNear = mixHex(p.seaNear, tc, amt);
  }
  const grey = mixHex('#aeb6bc', '#141c2c', p.night);
  const dull = (amt) => {
    p.sky = p.sky.map(([s, c]) => [s, mixHex(c, grey, amt)]);
    for (const key of ['seaFar', 'seaNear', 'islFar', 'islNear', 'cloud', 'cloudSh', 'cloudHi']) p[key] = mixHex(p[key], grey, amt * (key.startsWith('sea') ? 0.7 : key.startsWith('isl') ? 0.5 : 0.8));
  };
  if (weather !== 'fine') {
    // くもり・時化：空は灰色、雲は厚く暗い
    p.overcast = weather === 'rough' ? 0.8 : 1;
    dull(weather === 'rough' ? 0.6 : 0.68);
    p.cloud = mixHex(p.cloud, mixHex('#98a1a8', '#1c2434', p.night), 0.6);
    p.cloudSh = mixHex(p.cloudSh, mixHex('#6c757e', '#10161f', p.night), 0.7);
    p.cloudHi = mixHex(p.cloudHi, mixHex('#c4cace', '#2a3446', p.night), 0.7);
    if (weather === 'rough') p.seaNear = mixHex(p.seaNear, '#101820', 0.3);
    p.pathA *= 0.25;
  }
  if (fog) {
    dull(fog);
    p.pathA *= 1 - fog;
  }
  p.fog = fog;
  p.low = p.sky[p.sky.length - 1][1];
  if (palCache.size > 200) palCache.clear();
  palCache.set(id, p);
  return p;
}

// ---------------------------------------------------------------- sun and moon
/**
 * Where the sun and the moon stand: bearing `az` (0 north, π/2 east) and height `alt` (rad). The sun crosses from east through
 * south to west between the day's sunrise and sunset; the moon does the same through the night, lower. Either is null when it is
 * well below the horizon.
 */
export function skyBodies(t, sun) {
  const rise = sun ? sun.sunrise : 5.25 * 3600;
  const set = sun ? sun.sunset : 16.9 * 3600;
  const f = (t - rise) / (set - rise);
  const out = { sun: null, moon: null };
  if (f > -0.05 && f < 1.05) out.sun = { az: Math.PI / 2 + f * Math.PI, alt: Math.sin(Math.PI * f) * 1.0 };
  const nightLen = 86400 - (set - rise);
  let n = t >= set ? (t - set) / nightLen : (t + 86400 - set) / nightLen;
  if (t > rise && t < set) n = -1;
  if (n > 0.02 && n < 0.98) out.moon = { az: Math.PI / 2 + 0.3 + n * (Math.PI - 0.6), alt: Math.sin(Math.PI * n) * 0.17 };
  return out;
}

// ---------------------------------------------------------------- the view: bearing and distance to the screen
/**
 * The frame of the picture for a canvas of W×H with the boat's point at `center` ({x, y} in canvas pixels, or null for the usual
 * place): the boat's point (cx, cy), the horizon's y, and pixels per radian.
 */
export function viewOf(W, H, center) {
  const cx = center && Number.isFinite(center.x) ? clamp(center.x, 0, W) : W / 2;
  const cy = center && Number.isFinite(center.y) ? clamp(center.y, H * 0.3, H * 0.92) : H * 0.53;
  const hz = clamp(cy - HZ_GAP * H, H * 0.14, H * 0.5);
  return { W, H, cx, cy, hz, ppr: PPR * H, u: H / 540 };
}
/** Screen x of a bearing, for a boat heading `heading`. */
export const bearingX = (view, heading, az) => view.cx + wrapPi(az - heading) * view.ppr;
/** Screen y of the sea's surface at distance d (m). */
export const distY = (view, d) => view.hz + (view.ppr * EYE) / Math.max(d, 1);
/** Screen position and scale (pixels per metre) of a point on the sea at (x, y) seen from the boat. */
export function seaPoint(view, boat, x, y) {
  const dx = x - boat.x;
  const dy = y - boat.y;
  const d = Math.hypot(dx, dy);
  return { x: bearingX(view, boat.heading, Math.atan2(dx, dy)), y: distY(view, d), d, scale: view.ppr / Math.max(d, 1) };
}

// ---------------------------------------------------------------- the land as seen from the boat
const HILLS = [[600, -350, 380, 160], [1150, -600, 420, 210], [2100, -420, 460, 190], [2900, -300, 320, 140], [-200, -500, 500, 230], [3600, -700, 600, 260]];
const COAST_TOP = 1800; // no shore lies north of this y
const COAST_BOTTOM = -1000; // the hills end south of this y
const islandPeak = (f) => (f.rx >= 2000 ? 260 : f.rx >= 1000 ? 200 : 160);

/** Height (m) of the south shore's land at (x, y); 0 on the sea. */
export function coastHeight(x, y) {
  const inland = coastY(x) - y;
  if (inland <= 0) return 0;
  let h = Math.min(70, 4 + inland * 0.1) * (0.75 + 0.25 * Math.sin(x / 640 + 1.1));
  for (const [hx, hy, r, hh] of HILLS) {
    const q = ((x - hx) * (x - hx) + (y - hy) * (y - hy)) / (r * r);
    if (q < 9) h += hh / ((1 + q) * (1 + q));
  }
  return h;
}
/** Height (m) of an island at (x, y); 0 on the sea. */
export function islandHeight(f, x, y) {
  const d = islandDistOf(x, y, f);
  if (d >= 0) return 0;
  const inn = Math.min(1, -d / Math.min(f.rx, f.ry));
  const ridge = 0.8 + 0.2 * Math.sin((x + y * 0.6) / (0.33 * Math.min(f.rx, f.ry)) + f.p * 3);
  return 3 + islandPeak(f) * Math.pow(inn, 0.7) * ridge;
}

/** Along one ray: the distance to the shore and the highest angle of the land over it, between t0 and t1. null if no land. */
function castRay(height, bx, by, sx, cs, t0, t1, steps) {
  const dt = (t1 - t0) / steps;
  let shore = 0;
  let top = -1;
  let prev = t0;
  for (let i = 0; i <= steps; i++) {
    const t = t0 + dt * i;
    const h = height(bx + sx * t, by + cs * t);
    if (h > 0) {
      if (!shore) {
        // the shore lies between the last step and this one
        let lo = prev;
        let hi = t;
        for (let k = 0; k < 5; k++) {
          const mid = (lo + hi) / 2;
          if (height(bx + sx * mid, by + cs * mid) > 0) hi = mid;
          else lo = mid;
        }
        shore = Math.max(1, hi);
      }
      const e = (h - EYE) / t;
      if (e > top) top = e;
    }
    prev = t;
  }
  return shore ? { shore, top } : null;
}

/**
 * One piece of land seen from (bx, by): for `n` bearings from `a0` in steps of `da`, the distance to its shore (0 where the ray
 * meets no land) and the angle of its skyline above the horizon. `near` is the nearest shore distance.
 */
function profile(id, kind, height, bx, by, a0, da, n, range, steps) {
  const shore = new Float32Array(n);
  const top = new Float32Array(n);
  let near = Infinity;
  for (let i = 0; i < n; i++) {
    const az = a0 + da * i;
    const sx = Math.sin(az);
    const cs = Math.cos(az);
    const r = range(sx, cs);
    if (!r) continue;
    const hit = castRay(height, bx, by, sx, cs, r[0], r[1], steps);
    if (!hit) continue;
    shore[i] = hit.shore;
    top[i] = hit.top;
    if (hit.shore < near) near = hit.shore;
  }
  return { id, kind, a0, da, n, shore, top, near, bx, by };
}

/** The ids of the pieces of land: the south shore and the islands. */
export const LAND_IDS = ['coast', ...ISLANDS.map((f) => f.id)];

/** The profile of one piece of land (see `profile`) seen from (bx, by), or null when none of it can be seen. */
export function landProfile(id, bx, by) {
  if (id === 'coast') {
    if (by < COAST_BOTTOM) return null;
    const da = 0.008;
    // bearings that point south (cos < 0)
    const a0 = Math.PI / 2 + 0.01;
    const n = Math.floor((Math.PI - 0.02) / da);
    return profile('coast', 'coast', coastHeight, bx, by, a0, da, n, (sx, cs) => {
      if (cs >= -0.004) return null;
      const t0 = Math.max(2, (by - COAST_TOP) / -cs);
      const t1 = Math.min(60000, (by - COAST_BOTTOM) / -cs);
      return t1 > t0 ? [t0, t1] : null;
    }, 44);
  }
  const f = ISLANDS.find((q) => q.id === id);
  if (!f) return null;
  const R = 1.22 * Math.max(f.rx, f.ry);
  const dc = Math.hypot(f.x - bx, f.y - by);
  const inside = dc < R * 1.02;
  const half = inside ? Math.PI : Math.asin(R / dc) + 0.01;
  const da = half > 0.6 ? 0.007 : Math.max(0.0015, Math.min(0.004, half / 40));
  const n = Math.ceil((2 * half) / da) + 1;
  const ac = Math.atan2(f.x - bx, f.y - by);
  const height = (x, y) => islandHeight(f, x, y);
  return profile(id, 'island', height, bx, by, ac - half, da, n, () => [Math.max(2, dc - R), dc + R], inside ? 40 : 18);
}

/** How far the boat may move (m) before a profile taken with the shore `near` metres away is worth taking again. */
export const landStale = (near) => Math.max(4, Math.min(400, near * 0.004));

/** Things that stand on the shore and can be told from the sea: the lighthouse and the port. */
export const LANDMARKS = [
  { id: 'lighthouse', kind: 'lighthouse', x: 2350, y: coastY(2350) + 4, h: 26 },
  { id: 'market', kind: 'market', x: PORT.dock.x - 30, y: coastY(PORT.dock.x - 30) - 18, h: 12, w: 40 },
  { id: 'pier', kind: 'pier', x: PORT.dock.x - 12, y: PORT.dock.y + 2, h: 2.2, w: 46 },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const x = PORT.dock.x - 170 + i * 26 + (i % 3) * 5;
    return { id: `house${i}`, kind: 'house', x, y: coastY(x) - 26 - (i % 2) * 14, h: 8 + (i % 3) * 2, w: 12, tone: i % 4 };
  }),
];
