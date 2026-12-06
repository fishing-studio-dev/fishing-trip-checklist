// 景色（2.5D）の計算（PLAN_R17・PLAN_R18）。DOM を使わない：時刻ごとの色、太陽と月の位置、船から見た陸の形、海面の距離と画面の高さ。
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

/** A colour with its saturation ×s and its brightness ×v. */
export function tune(hex, s = 1, v = 1) {
  const [r, g, b] = rgb(hex);
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const c = (x) => hex2(clamp((l + (x - l) * s) * v, 0, 255));
  return '#' + c(r) + c(g) + c(b);
}
/** A surface colour under a light colour. */
export function lit(hex, light) {
  const a = rgb(hex);
  const b = rgb(light);
  return '#' + hex2((a[0] * b[0]) / 255) + hex2((a[1] * b[1]) / 255) + hex2((a[2] * b[2]) / 255);
}

// リアル調（写真に近い景色）の4つの時間の色（C400）。sky は上（0）から水平線（1）。
// haze: 空気の色（遠くの物が寄っていく色）。sea*: 水平線・遠く・中ほど・手前の海の色。seaLight / seaDark: 波の背と腹。
// light / shade: 船や物に当たる光の色と、かげの色。dayK: 季節の海の色がどれだけ出るか。
const SKY_AT = [0, 0.38, 0.68, 0.87, 1];
const RAW = {
  morning: {
    sky: [[0, '#4a74aa'], [0.4, '#86a9c8'], [0.72, '#dcc3aa'], [0.9, '#f4d6ae'], [1, '#f8e2bc']],
    haze: '#f1dcc2', air: '#c9c4c0', sunC: '#fff4d8', glow: '#ffc98a',
    seaHz: '#d2c2a8', seaFar: '#93a7ac', seaMid: '#41697f', seaNear: '#153b56', seaLight: '#fbe7c8', seaDark: '#06202f', glint: '#fff3d8',
    landNear: '#34493d', landLit: '#5f6f4a', shore: '#cbbfa6', cloudLit: '#fff1dc', cloudSh: '#a99aae',
    light: '#ffe9d0', shade: '#8c93b4', night: 0, dayK: 0.35, low: 1,
  },
  day: {
    sky: [[0, '#2a64ae'], [0.45, '#5796d4'], [0.8, '#a4c8e6'], [1, '#d2e2ec']],
    haze: '#d6e4ec', air: '#b4cbdc', sunC: '#fffdf2', glow: '#ffffff',
    seaHz: '#7ea6c4', seaFar: '#3f7da6', seaMid: '#1c5884', seaNear: '#0c3658', seaLight: '#c4dcee', seaDark: '#041c34', glint: '#ffffff',
    landNear: '#2c4a38', landLit: '#7a9458', shore: '#cfc6ae', cloudLit: '#ffffff', cloudSh: '#a9b9cf',
    light: '#ffffff', shade: '#8ea4c8', night: 0, dayK: 1, low: 0,
  },
  evening: {
    sky: [[0, '#2b3b74'], [0.38, '#6f6592'], [0.66, '#d48a6a'], [0.86, '#f3b064'], [1, '#f9cf86']],
    haze: '#f2c088', air: '#b88f8a', sunC: '#ffe2a0', glow: '#ff9a44',
    seaHz: '#dba06c', seaFar: '#9c7466', seaMid: '#3c3c64', seaNear: '#161f3e', seaLight: '#ffc98a', seaDark: '#070d22', glint: '#ffe6b0',
    landNear: '#2a2738', landLit: '#5a4640', shore: '#b08f78', cloudLit: '#ffc48a', cloudSh: '#6f5a84',
    light: '#ffc79a', shade: '#6c5f88', night: 0, dayK: 0.35, low: 1,
  },
  night: {
    sky: [[0, '#02050d'], [0.5, '#081226'], [0.85, '#13213c'], [1, '#1b2c48']],
    haze: '#1c2c48', air: '#162338', sunC: '#f6f0de', glow: '#8ea8d2',
    seaHz: '#182840', seaFar: '#0f1d33', seaMid: '#081322', seaNear: '#030812', seaLight: '#6f88ac', seaDark: '#000208', glint: '#e8ecf4',
    landNear: '#060a14', landLit: '#0c1220', shore: '#2a3446', cloudLit: '#3d4f74', cloudSh: '#0e1626',
    light: '#6a7494', shade: '#232c44', night: 1, dayK: 0.12, low: 0,
  },
};
export const KEYS = Object.fromEntries(Object.entries(RAW).map(([k, p]) => [k, { ...p, sky: SKY_AT.map((s) => [s, rampHex(p.sky, s)]) }]));
const COLOUR_KEYS = ['haze', 'air', 'sunC', 'glow', 'seaHz', 'seaFar', 'seaMid', 'seaNear', 'seaLight', 'seaDark', 'glint', 'landNear', 'landLit', 'shore', 'cloudLit', 'cloudSh', 'light', 'shade'];
const NUMBER_KEYS = ['night', 'dayK', 'low'];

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

// 四季（晴れた日の空気と色）。haze: かすみ。sat: 色の濃さ。sea: 昼の海の色（水平線・遠く・中ほど・手前）と、その強さ。
// land: 山の色（かげ・日なた）と強さ。accent: 山に混じる色（春の山桜、秋の紅葉、冬の枯れ木）と、その広さ。
export const SEASON_LOOK = {
  '': { haze: 0.28, sat: 1, exp: 1, mist: 0.1, hzSoft: 0.45, dayGlint: 0.35 },
  spring: { haze: 0.62, sat: 0.88, exp: 1.03, mist: 0.4, hzSoft: 0.85, dayGlint: 0.3, sea: ['#9cc0bc', '#4a8f98', '#206878', '#104858'], seaK: 0.5, land: ['#3a6238', '#98b45c'], landK: 0.6, accent: '#ecc6d0', accentK: 0.07 },
  summer: { haze: 0.36, sat: 1.16, exp: 1.04, mist: 0.12, hzSoft: 0.45, dayGlint: 0.7, sea: ['#8fc4d8', '#2f93b8', '#0f6c9c', '#084a78'], seaK: 0.55, land: ['#1c5c30', '#66a440'], landK: 0.6 },
  autumn: { haze: 0.16, sat: 1.02, exp: 1, mist: 0.04, hzSoft: 0.28, dayGlint: 0.45, sea: ['#7ea2c0', '#2f6fa0', '#144c7e', '#0a3058'], seaK: 0.45, land: ['#3c4630', '#84864a'], landK: 0.6, accent: '#b85e28', accentK: 0.24 },
  winter: { haze: 0.07, sat: 0.9, exp: 0.98, mist: 0, hzSoft: 0.12, dayGlint: 0.4, sea: ['#4a6f96', '#1f4674', '#0e2c52', '#061a36'], seaK: 0.65, land: ['#45463a', '#8a7f5c'], landK: 0.65, accent: '#6c5c4a', accentK: 0.32, cold: 1 },
};

const palCache = new Map();
/**
 * The colours and the air of the picture: the hour (paletteHour), the season, the weather ('fine' | 'cloudy' | 'rough' | 'fog'),
 * the visibility (m) and the wind (m/s). The result carries `id`, which changes only when something in it changes.
 * Numbers in it: night, overcast, fog (0..1), haze, hazeK, visR (m: how far land stays clear), mist, hzSoft, glit (the sun's road),
 * dayGlint, wave ('calm' | 'normal' | 'chop'), waveDark, waveLight, whitecap, mirror, amp (how much the boat moves), sunShow,
 * swell (1: a typhoon's swell), murk (1: the water is stirred after a rough day).
 */
export function paletteAt(ph, opt = {}) {
  const { a, b, k } = paletteMix(ph);
  const season = SEASON_LOOK[opt.season] && opt.season ? opt.season : '';
  const weather = opt.weather === 'cloudy' || opt.weather === 'rough' ? opt.weather : 'fine';
  const vis = opt.visibility == null ? 3000 : opt.visibility;
  const fog = vis < 2500 ? Math.round(Math.min(0.85, (2500 - vis) / 2000) * 20) / 20 : 0;
  const wind = Math.round(clamp(opt.wind == null ? 3 : opt.wind, 0, 14) * 2) / 2;
  const swell = opt.swell ? 1 : 0; // 台風のうねり
  const murk = opt.murk ? 1 : 0; // 時化明けのにごり
  const id = `${a}:${b}:${k}:${season}:${weather}:${fog}:${wind}:${swell}${murk}`;
  let p = palCache.get(id);
  if (p) return p;
  const A = KEYS[a];
  const B = KEYS[b];
  const L = SEASON_LOOK[season];
  p = { id, season, weather, sky: A.sky.map(([s, c], i) => [s, mixHex(c, B.sky[i][1], k)]) };
  for (const key of COLOUR_KEYS) p[key] = mixHex(A[key], B[key], k);
  for (const key of NUMBER_KEYS) p[key] = lerp(A[key], B[key], k);
  const day = p.dayK;
  const rough = weather === 'rough';
  let haze = L.haze + (rough ? 0.18 : weather === 'cloudy' ? 0.1 : 0);
  haze = clamp(haze + fog * 0.6, 0, 1);
  // 季節：海と山の色
  if (L.sea) {
    const kk = L.seaK * day;
    p.seaHz = mixHex(p.seaHz, L.sea[0], kk * 0.8);
    p.seaFar = mixHex(p.seaFar, L.sea[1], kk);
    p.seaMid = mixHex(p.seaMid, L.sea[2], kk);
    p.seaNear = mixHex(p.seaNear, L.sea[3], kk);
  }
  if (L.land) {
    const kk = L.landK * (0.35 + 0.65 * day) * (1 - p.night);
    p.landNear = mixHex(p.landNear, L.land[0], kk);
    p.landLit = mixHex(p.landLit, L.land[1], kk);
  }
  p.accent = L.accent ? mixHex(p.landLit, L.accent, 0.75 * (1 - p.night * 0.9)) : null;
  p.accentK = L.accent ? L.accentK : 0;
  if (L.cold && p.night < 1) p.sky = p.sky.map(([s, c]) => [s, mixHex(c, '#3a6fb0', 0.3 * (1 - s) * day * (1 - p.night))]);
  // くもり・時化：雲のうしろの空は明るい灰色、雲は暗い。海は鉛色
  p.overcast = rough ? 0.9 : weather === 'cloudy' ? 0.7 : 0;
  if (p.overcast) {
    const o = p.overcast;
    const bright = mixHex(mixHex(mixHex('#e8e2d8', p.sky[4][1], 0.5), '#dfe6ea', day), '#141c2c', p.night);
    p.sky = p.sky.map(([s, c]) => [s, mixHex(c, mixHex(bright, '#5a6470', rough ? 0.35 * (1 - p.night) : 0), o * (0.95 - 0.25 * s))]);
    p.cloudLit = mixHex(p.cloudLit, mixHex(mixHex(p.cloudLit, '#eef0f0', day), '#2a3448', p.night), 0.6);
    if (rough) p.cloudLit = mixHex(p.cloudLit, mixHex('#8c939b', '#1a2230', p.night), 0.5); // 時化の雲は、明るいところも重い灰色
    p.cloudSh = mixHex(p.cloudSh, mixHex(mixHex('#3a3644', '#3e4852', day), '#05080e', p.night), 0.85 * o + 0.1);
    p.seaMid = mixHex(p.seaMid, mixHex('#2c3e4c', '#0a121c', p.night), 0.62 * o);
    p.seaNear = mixHex(p.seaNear, mixHex('#16222c', '#04080e', p.night), 0.62 * o);
    p.seaFar = mixHex(p.seaFar, mixHex('#6a7a86', '#141c28', p.night), 0.55 * o);
    p.seaHz = mixHex(p.seaHz, mixHex('#aab4ba', '#1a2434', p.night), 0.6 * o);
    p.light = mixHex(p.light, mixHex('#aab4c0', '#4a5470', p.night), 0.55 * o);
    p.shade = mixHex(p.shade, mixHex('#6a7684', '#1c2438', p.night), 0.5 * o);
    p.landNear = mixHex(p.landNear, mixHex('#2a3234', '#04070c', p.night), 0.4 * o);
    p.landLit = mixHex(p.landLit, p.landNear, 0.6 * o);
    p.haze = mixHex(p.haze, mixHex('#c2c8cc', '#18202e', p.night), 0.7 * o);
    p.air = mixHex(p.air, mixHex('#a8b0b6', '#141c28', p.night), 0.7 * o);
  }
  // 時化明け：岸の水がかきまわされて、海が緑がかった濁った色になる
  p.murk = murk;
  if (murk) {
    const mud = mixHex('#5f7f62', '#0e1a16', p.night);
    p.seaMid = mixHex(p.seaMid, mud, 0.34);
    p.seaNear = mixHex(p.seaNear, mixHex('#3c5a48', '#0a1410', p.night), 0.34);
    p.seaFar = mixHex(p.seaFar, mud, 0.2);
    p.seaLight = mixHex(p.seaLight, mixHex('#a8c0a0', '#1c2a24', p.night), 0.3);
  }
  // かすみ：空の下のほう、遠い海、遠い陸を、空気の色へ寄せる
  const smoothK = (x) => {
    const t = clamp((x - 0.25) / 0.75, 0, 1);
    return t * t * (3 - 2 * t);
  };
  p.sky = p.sky.map(([s, c]) => [s, mixHex(c, p.haze, haze * smoothK(s) * 0.75)]);
  p.seaHz = mixHex(p.seaHz, p.haze, 0.25 + haze * 0.6);
  p.seaFar = mixHex(p.seaFar, p.haze, haze * 0.45);
  p.seaMid = mixHex(p.seaMid, p.haze, haze * 0.18);
  p.air = mixHex(p.air, p.haze, haze * 0.6);
  // 霧：何もかも白い空気の色へ
  p.fog = fog;
  if (fog) {
    const fc = mixHex(mixHex(mixHex('#e6e2da', '#dfe4e6', day), p.haze, 0.25), '#1c2432', p.night * 0.85);
    p.fogC = fc;
    p.sky = p.sky.map(([s, c]) => [s, mixHex(c, fc, fog * (0.75 + 0.25 * s))]);
    for (const key of ['seaHz', 'seaFar', 'haze', 'air']) p[key] = mixHex(p[key], fc, fog);
    p.seaMid = mixHex(p.seaMid, fc, fog * 0.45);
    p.seaNear = mixHex(p.seaNear, fc, fog * 0.2);
    p.cloudLit = mixHex(p.cloudLit, fc, fog);
    p.cloudSh = mixHex(p.cloudSh, fc, fog);
    p.light = mixHex(p.light, mixHex('#c8ccd0', '#5a6480', p.night), fog * 0.5);
  } else p.fogC = p.haze;
  // 色の濃さと明るさ（光るものは暗くしない）
  const sat = L.sat * (p.overcast ? 1 - 0.42 * p.overcast : 1) * (1 - fog * 0.4);
  const exp = L.exp * (rough ? 0.88 : weather === 'cloudy' ? 0.95 : 1);
  const BRIGHT = { sunC: 1, glow: 1, glint: 1 };
  for (const key of COLOUR_KEYS.concat(['fogC'])) p[key] = BRIGHT[key] ? tune(p[key], sat, Math.max(1, exp)) : tune(p[key], sat, exp);
  if (p.accent) p.accent = tune(p.accent, sat, exp);
  p.sky = p.sky.map(([s, c]) => [s, tune(c, sat, exp)]);
  // 空気と波の数字
  p.haze01 = haze;
  p.hazeK = 0.25 + haze * 0.7;
  p.visR = fog ? Math.max(120, vis * 0.45) : lerp(24000, 4200, Math.pow(haze, 0.8));
  p.mist = clamp(L.mist + fog * 0.6, 0, 1);
  p.hzSoft = clamp(L.hzSoft + (p.overcast ? 0.25 : 0) + fog, 0, 1);
  p.sunShow = (1 - p.overcast * (rough ? 1 : 0.9)) * (1 - fog * 0.75);
  p.glit = (p.overcast ? 0.3 : 1) * (1 - fog * 0.8);
  p.dayGlint = p.overcast || fog ? 0 : L.dayGlint;
  p.bloom = 0.7 * (1 - 0.5 * p.overcast);
  const wk = clamp((wind - 0.5) / 7, 0.08, 1);
  p.wind = wind;
  p.wave = wind < 2.3 ? 'calm' : wind > 6.8 ? 'chop' : 'normal';
  p.waveDark = 0.38 + 0.62 * wk;
  p.waveLight = (0.42 + 0.4 * wk) * (p.overcast ? 0.8 : 1);
  p.whitecap = clamp((wind - 4.2) / 7 + (rough ? 0.12 : 0), 0, 0.75);
  p.mirror = clamp((2.4 - wind) / 1.8, 0, 0.8) * (1 - 0.4 * p.overcast);
  p.swell = swell;
  p.amp = clamp(0.3 + wind / 5, 0.3, 2.4) * (swell ? 1.35 : 1);
  p.low = p.sky[p.sky.length - 1][1];
  if (palCache.size > 300) palCache.clear();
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
  // 夏は高く、冬は低い：昼の長さ（時間）から、南中の高さを決める（12時間で 56°、冬至のころ 35°、夏至のころ 78°）
  const top = 0.98 + clamp(((set - rise) / 3600 - 12) / 2.3, -1, 1) * 0.39;
  if (f > -0.05 && f < 1.05) out.sun = { az: Math.PI / 2 + f * Math.PI, alt: Math.sin(Math.PI * f) * top };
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
