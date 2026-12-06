// リアル調 2.5D の景色の見本（PLAN_R17・見本その4）。Canvas 2D だけで描く。
// 枠はゲームと同じ（scenery.js：船首の向きを中心にした横長の景色、方位と距離で置く、島と岸は海図の形）。
// 絵の作り：空は色のつながり＋1点ずつ計算した雲（1度だけ作って取っておく）、海は「波の模様のタイル」を
// 水平線から手前へ帯ごとに遠近をつけて貼る（遠くは横に伸びた筋、近くは細かい波）、陸は距離でかすむ重なり、船は陰影つき。
import { TAU, EYE, h1, h2, lerp, clamp, wrapPi, rgb, mixHex, rgba, skyBodies, viewOf, distY, seaPoint, landProfile, LAND_IDS, LANDMARKS } from '../../../game/src/ui/scenery.js';
import { coastY } from '../../../game/src/core/sea.js';
import { PORT } from '../../../game/src/core/data.js';

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const hex2 = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
const hexOf = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
/** Saturation ×s and brightness ×v. */
function tune(hex, s = 1, v = 1) {
  const [r, g, b] = rgb(hex);
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  return hexOf((l + (r - l) * s) * v, (l + (g - l) * s) * v, (l + (b - l) * s) * v);
}
/** A surface colour under a light colour. */
function lit(hex, light) {
  const a = rgb(hex);
  const b = rgb(light);
  return hexOf((a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255);
}
const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

let pm = null; // one matrix, used again and again for the patterns

// ---------------------------------------------------------------- noise
function vn(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const k = s * 1299721;
  const a = h1(xi * 7919 + yi * 104729 + k);
  const b = h1((xi + 1) * 7919 + yi * 104729 + k);
  const c = h1(xi * 7919 + (yi + 1) * 104729 + k);
  const d = h1((xi + 1) * 7919 + (yi + 1) * 104729 + k);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
/** The same, repeating every px × py. */
function vnp(x, y, s, px, py) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px;
  const x1 = (x0 + 1) % px;
  const y0 = ((yi % py) + py) % py;
  const y1 = (y0 + 1) % py;
  const k = s * 1299721;
  const a = h1(x0 * 7919 + y0 * 104729 + k);
  const b = h1(x1 * 7919 + y0 * 104729 + k);
  const c = h1(x0 * 7919 + y1 * 104729 + k);
  const d = h1(x1 * 7919 + y1 * 104729 + k);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, s, oct) {
  let v = 0;
  let a = 0.5;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    v += a * vn(x, y, s + i * 17);
    n += a;
    x = x * 2.03 + 11.3;
    y = y * 2.03 + 5.7;
    a *= 0.52;
  }
  return v / n;
}

// ---------------------------------------------------------------- the four times of day (before a look changes them)
// sky: 上（0）から水平線（1）。sea: 水平線・遠く・中ほど・手前。light / shade: 船や物にあたる光と、かげの色。
const BASE = {
  morning: {
    sky: [[0, '#4a74aa'], [0.4, '#86a9c8'], [0.72, '#dcc3aa'], [0.9, '#f4d6ae'], [1, '#f8e2bc']],
    haze: '#f1dcc2', air: '#c9c4c0', sunC: '#fff4d8', glow: '#ffc98a',
    sea: { hz: '#d2c2a8', far: '#93a7ac', mid: '#41697f', near: '#153b56' }, seaLight: '#fbe7c8', seaDark: '#06202f', glint: '#fff3d8',
    landNear: '#34493d', landLit: '#5f6f4a', shore: '#cbbfa6',
    cloudLit: '#fff1dc', cloudSh: '#a99aae', cloudBase: '#8d8aa6',
    light: '#ffe9d0', shade: '#8c93b4', night: 0, star: 0,
  },
  day: {
    sky: [[0, '#2a64ae'], [0.45, '#5796d4'], [0.8, '#a4c8e6'], [1, '#d2e2ec']],
    haze: '#d6e4ec', air: '#b4cbdc', sunC: '#fffdf2', glow: '#ffffff',
    sea: { hz: '#7ea6c4', far: '#3f7da6', mid: '#1c5884', near: '#0c3658' }, seaLight: '#c4dcee', seaDark: '#041c34', glint: '#ffffff',
    landNear: '#2c4a38', landLit: '#7a9458', shore: '#cfc6ae',
    cloudLit: '#ffffff', cloudSh: '#a9b9cf', cloudBase: '#8b9db8',
    light: '#ffffff', shade: '#8ea4c8', night: 0, star: 0,
  },
  evening: {
    sky: [[0, '#2b3b74'], [0.38, '#6f6592'], [0.66, '#d48a6a'], [0.86, '#f3b064'], [1, '#f9cf86']],
    haze: '#f2c088', air: '#b88f8a', sunC: '#ffe2a0', glow: '#ff9a44',
    sea: { hz: '#dba06c', far: '#9c7466', mid: '#3c3c64', near: '#161f3e' }, seaLight: '#ffc98a', seaDark: '#070d22', glint: '#ffe6b0',
    landNear: '#2a2738', landLit: '#5a4640', shore: '#b08f78',
    cloudLit: '#ffc48a', cloudSh: '#6f5a84', cloudBase: '#4f4a72',
    light: '#ffc79a', shade: '#6c5f88', night: 0, star: 0,
  },
  night: {
    sky: [[0, '#02050d'], [0.5, '#081226'], [0.85, '#13213c'], [1, '#1b2c48']],
    haze: '#1c2c48', air: '#162338', sunC: '#f6f0de', glow: '#8ea8d2',
    sea: { hz: '#182840', far: '#0f1d33', mid: '#081322', near: '#030812' }, seaLight: '#6f88ac', seaDark: '#000208', glint: '#e8ecf4',
    landNear: '#060a14', landLit: '#0c1220', shore: '#2a3446',
    cloudLit: '#3d4f74', cloudSh: '#0e1626', cloudBase: '#0a101c',
    light: '#6a7494', shade: '#232c44', night: 1, star: 1,
  },
};

// the same place for every look, one view for each time: where the boat is, which way it points, the clock
const SUN = { sunrise: 5.5 * 3600, sunset: 18.5 * 3600 };
const VIEWS = {
  morning: { x: 2600, y: 12000, clock: 6.1, lead: -0.16 },
  day: { x: 2300, y: 12700, clock: 10.5, heading: -0.52 },
  evening: { x: -1500, y: 10500, clock: 17.9, lead: 0.14 },
  night: { x: 2150, y: 2500, clock: 21, lead: 0.2 },
};

// ---------------------------------------------------------------- the ten looks
// clouds: 雲の層（下の cloudLayer を見る）。haze: かすみ 0..1。wave: 波の模様。mirror: 海が空と島を映す強さ。
const D = {
  haze: 0.3, sat: 1, exp: 1, wave: 'normal', waveDark: 0.75, waveLight: 0.7, mirror: 0, glit: 1, glitW: 1, dayGlint: 0.35, whitecap: 0,
  hzSoft: 0.45, vignette: 0, grain: 0, grade: [], amp: 1, rays: 0, bloom: 0.7, mist: 0, edge: 0.09, landDark: 0, flare: 0,
};
const CUMULUS = { type: 'cumulus', base: 0.012, top: 0.105, envF: 2.3, f: 15, thr0: 0.4, thr1: 0.66, alpha: 0.97, baseShade: 0.62, seed: 3 };
const CIRRUS = { type: 'plane', kind: 'cirrus', f: 1.0, thr: 0.5, alpha: 0.5, dir: 0.5, seed: 21, fadeLow: 0.07 };
const LOOKS = [
  {
    id: 31, name: '澄んだ空気', group: '素直な写真ふう',
    note: '基準の1枚。空気が澄んでいて、水平線に積雲、島の緑が見える。くせが無く、計器の画面と並べても落ち着く。',
    clouds: [{ ...CIRRUS, alpha: 0.32 }, CUMULUS], haze: 0.22,
  },
  {
    id: 32, name: '春がすみ', group: '素直な写真ふう',
    note: '空気が白くかすみ、島は薄い影になって重なる。海はおだやか。色は淡く、やわらかい。',
    clouds: [{ type: 'plane', kind: 'strato', f: 0.5, thr: 0.42, alpha: 0.35, seed: 8, fadeLow: 0.05, darkCore: 0.15 }], haze: 0.9, sat: 0.72, exp: 1.04,
    wave: 'calm', waveDark: 0.45, waveLight: 0.5, hzSoft: 1, mist: 0.5, glit: 0.8,
  },
  {
    id: 33, name: '朝なぎ（鏡の海）', group: '素直な写真ふう',
    note: '風が無く、海が空と島を映す。水平線にもやがかかる。静かさがいちばん出る。',
    clouds: [{ ...CIRRUS, alpha: 0.55, thr: 0.46 }, { ...CUMULUS, top: 0.07, thr0: 0.46, thr1: 0.7 }], haze: 0.5, wave: 'calm', waveDark: 0.26, waveLight: 0.34,
    mirror: 0.85, mist: 0.75, hzSoft: 0.9, amp: 0.3, glit: 0.9, glitW: 0.6,
  },
  {
    id: 34, name: '逆光のきらめき', group: '光を主役に',
    note: '太陽に向かって見る。海のきらめきが主役で、島と船は影になる。全体は少し暗め、光の所だけ明るい。',
    clouds: [{ ...CUMULUS, thr0: 0.45, thr1: 0.7, top: 0.09 }], haze: 0.4, exp: 0.8, sat: 0.9, glit: 2, glitW: 1.5, dayGlint: 1, bloom: 1.5, landDark: 0.55,
    waveDark: 0.9, waveLight: 0.85, vignette: 0.3, flare: 0.5,
  },
  {
    id: 35, name: 'フィルム写真', group: '光を主役に',
    note: '古い写真のような色。黒が少し浮き、明るい所は暖かく、粒が見える。なつかしい感じ。',
    clouds: [{ ...CIRRUS, alpha: 0.3 }, { ...CUMULUS, edge: 0.14 }], haze: 0.45, sat: 0.78, grain: 0.085, vignette: 0.42, edge: 0.14,
    grade: [['soft-light', '#f0a060', 0.2], ['screen', '#10303c', 0.2]],
  },
  {
    id: 36, name: 'うろこ雲の空', group: '空を主役に',
    note: '高い空いっぱいに小さな雲が並ぶ。雲の遠近で空が広く見える。朝と夕は雲が染まる。',
    clouds: [{ type: 'plane', kind: 'alto', f: 1.25, thr: 0.3, alpha: 0.92, seed: 5, fadeLow: 0.05 }], haze: 0.35, waveLight: 0.85,
  },
  {
    id: 37, name: '雲間の光', group: '空を主役に',
    note: '厚い雲の切れ目から光の筋が海に落ちる。海は鉛色で、光の当たる所だけ明るい。重みのある景色。',
    clouds: [{ type: 'plane', kind: 'strato', f: 0.42, thr: 0.4, alpha: 1, seed: 12, fadeLow: 0.02, darkCore: 1 }, { ...CUMULUS, top: 0.06, thr0: 0.4, thr1: 0.6, baseShade: 0.4, seed: 4 }], haze: 0.4, sat: 0.55, exp: 0.9,
    wave: 'chop', waveDark: 0.9, whitecap: 0.14, rays: 1, glit: 0.7, vignette: 0.28, amp: 1.3, overcast: 0.6,
  },
  {
    id: 38, name: '冬の玄界灘', group: '季節を出す',
    note: '空気が冷たく澄み、水平線がくっきり。海は濃い紺で白波が立つ。低い雲が流れる。',
    clouds: [{ type: 'plane', kind: 'strato', f: 1.5, thr: 0.52, alpha: 0.95, seed: 31, fadeLow: 0.03, darkCore: 0.6 }], haze: 0.06, hzSoft: 0.12, sat: 0.92,
    wave: 'chop', waveDark: 1, waveLight: 0.8, whitecap: 0.6, amp: 1.6, cold: 1, glit: 1.1,
  },
  {
    id: 39, name: '夏の入道雲', group: '季節を出す',
    note: '水平線に入道雲が立つ。海は明るい青、日ざしが強い。色がいちばんあざやか。',
    clouds: [{ ...CUMULUS, top: 0.215, envF: 1.3, f: 10, thr0: 0.33, thr1: 0.5, baseShade: 0.5, seed: 9, tower: 1 }], haze: 0.38, sat: 1.22, exp: 1.05,
    dayGlint: 0.7, summer: 1, bloom: 0.9,
  },
  {
    id: 40, name: '背景美術ふう', group: 'リアルと絵のあいだ',
    note: '光と遠近は本物どおり、形は少し整理して色を濃く。アニメ映画の背景のような、くっきりした景色。',
    clouds: [{ ...CIRRUS, alpha: 0.4 }, { ...CUMULUS, top: 0.15, envF: 1.7, f: 12, thr0: 0.36, thr1: 0.62, edge: 0.035, seed: 14 }], haze: 0.25, sat: 1.32, exp: 1.02, edge: 0.035,
    waveDark: 0.7, waveLight: 0.9, poster: 1, bloom: 1.2, flare: 0.8, grade: [['soft-light', '#3060c0', 0.12]],
  },
].map((l) => ({ ...D, ...l }));
const lookOf = (id) => LOOKS.find((l) => l.id === id) || LOOKS[0];

// ---------------------------------------------------------------- the colours of one look at one time
const palCache = new Map();
function paletteOf(look, time) {
  const key = `${look.id}:${time}`;
  if (palCache.has(key)) return palCache.get(key);
  const b = BASE[time];
  const p = JSON.parse(JSON.stringify(b));
  const hz = look.haze;
  // かすみ：空の下のほう、遠い海、遠い陸を、空気の色へ寄せる
  p.sky = p.sky.map(([s, c]) => [s, mixHex(c, p.haze, hz * smooth(0.25, 1, s) * 0.75)]);
  p.sea.hz = mixHex(p.sea.hz, p.haze, 0.25 + hz * 0.6);
  p.sea.far = mixHex(p.sea.far, p.haze, hz * 0.45);
  p.sea.mid = mixHex(p.sea.mid, p.haze, hz * 0.18);
  p.air = mixHex(p.air, p.haze, hz * 0.6);
  p.visR = lerp(24000, 4200, Math.pow(hz, 0.8)); // how far the land stays clear (m)
  const tk = time === 'day' ? 1 : 0.35;
  const mixT = (c, to, k) => mixHex(c, to, k * tk);
  if (look.cold && !p.night) {
    p.sky = p.sky.map(([s, c]) => [s, mixHex(c, time === 'day' ? '#3a6fb0' : c, 0.3 * (1 - s))]);
    p.sea = { hz: mixT(p.sea.hz, '#4a6f96', 0.5), far: mixT(p.sea.far, '#1f4674', 0.6), mid: mixT(p.sea.mid, '#0e2c52', 0.7), near: mixT(p.sea.near, '#061a36', 0.75) };
    p.landNear = mixHex(p.landNear, '#4a4a3c', 0.5);
    p.landLit = mixHex(p.landLit, '#8a7f5c', 0.5);
    p.cloudSh = mixHex(p.cloudSh, '#5d6c84', 0.5);
    p.cloudBase = mixHex(p.cloudBase, '#48566e', 0.6);
  }
  if (look.summer && !p.night) {
    p.sea = { hz: mixT(p.sea.hz, '#8fc4d8', 0.4), far: mixT(p.sea.far, '#2f93b8', 0.5), mid: mixT(p.sea.mid, '#0f6c9c', 0.55), near: mixT(p.sea.near, '#084a78', 0.5) };
    p.landNear = mixHex(p.landNear, '#1f6a34', 0.4);
    p.landLit = mixHex(p.landLit, '#6aa844', 0.4);
  }
  if (look.overcast) {
    // 雲のうしろの空は明るく、雲は暗い
    const bright = p.night ? '#141c2c' : time === 'day' ? '#dfe6ea' : mixHex('#e8e2d8', p.sky[3][1], 0.55);
    p.sky = p.sky.map(([s, c]) => [s, mixHex(c, bright, look.overcast * (0.95 - 0.3 * s))]);
    p.cloudLit = mixHex(p.cloudLit, p.night ? '#2a3448' : time === 'day' ? '#f4f6f6' : p.cloudLit, 0.6);
    p.cloudSh = mixHex(p.cloudSh, p.night ? '#05080e' : time === 'day' ? '#3e4852' : '#3a3644', 0.85);
    p.cloudBase = mixHex(p.cloudBase, p.night ? '#05080e' : '#2f3842', 0.85);
    p.sea.mid = mixHex(p.sea.mid, '#2c3e4c', 0.6);
    p.sea.near = mixHex(p.sea.near, '#16222c', 0.6);
    p.sea.far = mixHex(p.sea.far, '#6a7a86', 0.5);
    p.light = mixHex(p.light, '#aab4c0', 0.5);
  }
  if (look.landDark) {
    p.landNear = mixHex(p.landNear, '#0a0e16', look.landDark);
    p.landLit = mixHex(p.landLit, '#141a22', look.landDark);
    p.light = mixHex(p.light, '#606a80', look.landDark * 0.6);
  }
  const t = (c) => tune(c, look.sat, look.exp);
  const BRIGHT = { sunC: 1, glow: 1, glint: 1 };
  const walk = (o) => {
    for (const k of Object.keys(o)) {
      if (typeof o[k] === 'string' && o[k][0] === '#') o[k] = BRIGHT[k] ? tune(o[k], look.sat, Math.max(1, look.exp)) : t(o[k]);
      else if (Array.isArray(o[k]) && k === 'sky') o[k] = o[k].map(([s, c]) => [s, t(c)]);
      else if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) walk(o[k]);
    }
  };
  walk(p);
  p.key = key;
  palCache.set(key, p);
  return p;
}

// ---------------------------------------------------------------- the scene of one time: boat, heading, sun, land
const sceneCache = new Map();
function sceneOf(time) {
  if (sceneCache.has(time)) return sceneCache.get(time);
  const v = VIEWS[time];
  const bodies = skyBodies(v.clock * 3600, SUN);
  const body = bodies.sun || bodies.moon;
  const heading = v.heading != null ? v.heading : body.az + v.lead;
  const boat = { x: v.x, y: v.y, heading };
  const profs = LAND_IDS.map((id) => landProfile(id, boat.x, boat.y)).filter(Boolean).sort((a, b) => b.near - a.near);
  // 夜の岸の灯り：港のまわりの家と、岸に沿った町の灯り
  const lights = [];
  for (let i = 0; i < 90; i++) {
    const x = PORT.dock.x + (h2(i, 1) - 0.5) * (i < 50 ? 900 : 4200);
    lights.push({ x, y: coastY(x) - 6 - h2(i, 2) * (i < 50 ? 130 : 60), h: 4 + h2(i, 3) * 22, warm: h2(i, 4), size: 0.6 + h2(i, 5) * 0.9 });
  }
  const s = { time, boat, heading, bodies, body, isSun: !!bodies.sun, profs, lights };
  sceneCache.set(time, s);
  return s;
}
const bodyXY = (view, sc) => ({ x: view.cx + wrapPi(sc.body.az - sc.heading) * view.ppr, y: view.hz - sc.body.alt * view.ppr });

// ---------------------------------------------------------------- clouds: one colour and density for one point of the sky
const tmp = [0, 0, 0, 0];
function cumulusAt(az, e, L, S, pal, out) {
  const env = vn(az * L.envF + L.seed * 3.7, 0.5, L.seed);
  const gap = L.tower ? smooth(0.35, 0.62, vn(az * 1.9 + 40, 2.5, L.seed + 1)) : 1;
  const top = L.base + (L.top - L.base) * (L.tower ? 0.22 + 0.78 * gap * (0.7 + 0.3 * env) : 0.25 + 0.75 * env * env * (3 - 2 * env));
  const hf = (e - L.base) / (top - L.base);
  if (hf < -0.2 || hf > 1.2) {
    out[3] = 0;
    return;
  }
  const f = L.f;
  const u = az * f;
  const w = e * f * 1.25;
  const wx = (vn(u * 0.6 + 9, w * 0.6, L.seed + 5) - 0.5) * 0.9;
  const wy = (vn(u * 0.6, w * 0.6 + 7, L.seed + 6) - 0.5) * 0.6;
  const n = fbm(u + wx, w + wy, L.seed, 5);
  const thr = lerp(L.thr0, L.thr1, clamp(hf, 0, 1));
  const edge = L.edge || 0.09;
  const dens = smooth(0, edge, n - thr) * smooth(-0.14, 0.05, hf) * (1 - smooth(0.78, 1.15, hf)) * (1 - 0.5 * S.core);
  if (dens <= 0.004) {
    out[3] = 0;
    return;
  }
  const nl = fbm(u + wx + S.lx * 0.5, w + wy + S.ly * 0.5, L.seed, 4);
  let lt = clamp(0.56 + (n - nl) * 3.6, 0, 1);
  const core = smooth(0, 0.2, n - thr);
  lt = lerp(lt, 1 - core * 0.88, S.near * 0.85); // the sun behind: bright rim, dark middle
  lt *= lerp(L.baseShade, 1, smooth(0, 0.6, hf));
  const a = rgb(pal.cloudSh);
  const b = rgb(pal.cloudLit);
  const c = rgb(pal.cloudBase);
  const kb = (1 - smooth(0, 0.4, hf)) * 0.55 * (1 - lt);
  const kh = pal.hazeK * Math.exp(-e / 0.03);
  const hz = rgb(pal.haze);
  for (let i = 0; i < 3; i++) {
    let v = a[i] + (b[i] - a[i]) * lt;
    v += (c[i] - v) * kb;
    v += (hz[i] - v) * kh;
    out[i] = v;
  }
  out[3] = dens * L.alpha * (1 - kh * 0.35);
}
function planeAt(az, e, L, S, pal, out) {
  const fade = smooth(0, L.fadeLow || 0.05, e);
  if (fade <= 0) {
    out[3] = 0;
    return;
  }
  const t = 1 / Math.tan(e + 0.045);
  const X = Math.sin(az) * t;
  const Y = Math.cos(az) * t;
  let n;
  let dens;
  let thr = L.thr;
  if (L.kind === 'cirrus') {
    const c = Math.cos(L.dir);
    const s = Math.sin(L.dir);
    const a1 = (X * c + Y * s) * L.f * 0.2;
    const a2 = (-X * s + Y * c) * L.f * 1.5;
    const wr = (vn(a1 * 1.5, a2 * 0.4, L.seed + 3) - 0.5) * 1.6;
    n = fbm(a1, a2 + wr, L.seed, 4);
    dens = smooth(thr, thr + 0.3, n);
  } else if (L.kind === 'alto') {
    const patch = fbm(X * L.f * 0.3 + 3, Y * L.f * 0.3, L.seed + 2, 3);
    const wob = (vn(X * L.f * 0.8, Y * L.f * 0.8, L.seed + 4) - 0.5) * 0.5;
    const c2 = Math.cos(0.5);
    const s2 = Math.sin(0.5);
    const w1 = (vn(X * L.f * 0.55 + 7, Y * L.f * 0.55, L.seed + 6) - 0.5) * 7;
    const w2 = (vn(X * L.f * 0.55, Y * L.f * 0.55 + 9, L.seed + 7) - 0.5) * 7;
    const size = 0.8 + 0.5 * vn(X * L.f * 0.25 + 2, Y * L.f * 0.25, L.seed + 8);
    const qx = (X * c2 + Y * s2) * L.f * 4.6 * size + w1 + wob * 2;
    const qy = (-X * s2 + Y * c2) * L.f * 6.8 * size + w2;
    const rows = 0.5 + 0.5 * Math.sin(qx) * Math.sin(qy);
    const cell = rows * 0.55 + vn(X * L.f * 3.7 + 4, Y * L.f * 3.7, L.seed + 1) * 0.45;
    n = cell;
    thr = 0.42;
    dens = smooth(0.4, 0.6, cell) * smooth(L.thr, L.thr + 0.2, patch);
  } else {
    n = fbm(X * L.f, Y * L.f, L.seed, 5);
    dens = smooth(thr, thr + 0.14, n);
  }
  if (dens <= 0.004) {
    out[3] = 0;
    return;
  }
  const core = smooth(0, 0.28, n - thr);
  let lt = 1 - core * (L.darkCore == null ? 0.45 : L.darkCore);
  lt = clamp(lt + S.near * 0.35 * (1 - core), 0, 1);
  const a = rgb(pal.cloudSh);
  const b = rgb(pal.cloudLit);
  const kh = pal.hazeK * Math.exp(-e / 0.035);
  const hz = rgb(pal.haze);
  for (let i = 0; i < 3; i++) {
    let v = a[i] + (b[i] - a[i]) * lt;
    v += (hz[i] - v) * kh;
    out[i] = v;
  }
  out[3] = dens * L.alpha * fade * (1 - kh * 0.4) * (1 - 0.8 * S.core);
}
/** The clouds of the visible part of the sky as a small picture (cs screen pixels for one of its pixels). */
function cloudBitmap(look, view, sc, pal, cs) {
  const w = Math.ceil(view.W / cs);
  const h = Math.ceil((view.hz + 1) / cs);
  const c = canvasOf(w, h);
  const x = c.getContext('2d');
  const img = x.createImageData(w, h);
  const px = img.data;
  const S = { lx: 0, ly: 1, near: 0, core: 0 };
  const baz = sc.body.az;
  const balt = sc.body.alt;
  for (let py = 0; py < h; py++) {
    const e = (view.hz - (py + 0.5) * cs) / view.ppr;
    if (e <= 0) continue;
    for (let qx = 0; qx < w; qx++) {
      const az = sc.heading + ((qx + 0.5) * cs - view.cx) / view.ppr;
      const dx = wrapPi(baz - az);
      const dy = Math.min(balt, 0.6) - e;
      const ang = Math.hypot(dx, dy) || 1e-6;
      S.lx = dx / ang;
      S.ly = dy / ang;
      S.near = (1 - smooth(0.06, 0.55, ang)) * (sc.isSun ? 1 : 0.6);
      S.core = 1 - smooth(0.012, 0.07, ang); // right at the sun or the moon: it shines through
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const L of look.clouds) {
        if (L.type === 'cumulus') cumulusAt(az, e, L, S, pal, tmp);
        else planeAt(az, e, L, S, pal, tmp);
        const la = tmp[3];
        if (la <= 0) continue;
        const na = la + a * (1 - la);
        r = (tmp[0] * la + r * a * (1 - la)) / na;
        g = (tmp[1] * la + g * a * (1 - la)) / na;
        b = (tmp[2] * la + b * a * (1 - la)) / na;
        a = na;
      }
      const o = (py * w + qx) * 4;
      px[o] = r;
      px[o + 1] = g;
      px[o + 2] = b;
      px[o + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

// ---------------------------------------------------------------- the sky, the sun or the moon, the clouds and the land: made once
const bgCache = new Map();
function background(look, time, W, H) {
  const key = `${look.id}:${time}:${W}x${H}`;
  let bg = bgCache.get(key);
  if (bg) return bg;
  const view = viewOf(W, H, null);
  const sc = sceneOf(time);
  const pal = paletteOf(look, time);
  pal.hazeK = 0.25 + look.haze * 0.7;
  const { hz, ppr, u } = view;
  const c = canvasOf(W, H);
  const x = c.getContext('2d');
  // sky
  const g = x.createLinearGradient(0, 0, 0, hz);
  for (const [s, col] of pal.sky) g.addColorStop(s, col);
  x.fillStyle = g;
  x.fillRect(0, 0, W, hz + 2);
  const bp = bodyXY(view, sc);
  // the glow of the sky round the sun (or the moon)
  {
    const R = H * (sc.isSun ? 1.0 : 0.5);
    const gl = x.createRadialGradient(bp.x, bp.y, 0, bp.x, bp.y, R);
    const k = (sc.isSun ? (sc.body.alt < 0.3 ? 0.62 : 0.3) : 0.3) * look.bloom * (look.overcast ? 0.5 : 1);
    gl.addColorStop(0, rgba(pal.glow, Math.min(0.95, k)));
    gl.addColorStop(0.25, rgba(pal.glow, k * 0.45));
    gl.addColorStop(1, rgba(pal.glow, 0));
    x.globalCompositeOperation = 'screen';
    x.fillStyle = gl;
    x.fillRect(0, 0, W, hz + 2);
    x.globalCompositeOperation = 'source-over';
  }
  // stars
  if (pal.star) {
    for (let i = 0; i < 520; i++) {
      const sx = h2(i, 31) * W;
      const e = h2(i, 32);
      const sy = hz * (1 - Math.pow(e, 0.7)) * 0.98;
      const m = h2(i, 33);
      const a = (0.25 + 0.75 * m * m) * smooth(0.0, 0.25, 1 - sy / hz) * (1 - look.haze * 0.7) * (look.overcast ? 0.2 : 1);
      x.fillStyle = `rgba(${220 + (h2(i, 34) * 35) | 0},${225 + (h2(i, 35) * 25) | 0},255,${a.toFixed(3)})`;
      const r = (0.5 + m * m * 0.9) * u;
      x.fillRect(sx, sy, r, r);
    }
  }
  // the sun or the moon itself
  if (bp.y > -H * 0.2 && !look.overcast) {
    const r = (sc.isSun ? 9.5 : 8) * u;
    const halo = x.createRadialGradient(bp.x, bp.y, r * 0.6, bp.x, bp.y, r * (sc.isSun ? 7 : 5));
    halo.addColorStop(0, rgba(pal.sunC, sc.isSun ? 0.85 : 0.4));
    halo.addColorStop(0.18, rgba(pal.sunC, sc.isSun ? 0.35 : 0.14));
    halo.addColorStop(1, rgba(pal.sunC, 0));
    x.globalCompositeOperation = 'screen';
    x.fillStyle = halo;
    x.fillRect(bp.x - r * 8, bp.y - r * 8, r * 16, r * 16);
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = look.haze > 0.7 && sc.isSun ? mixHex(pal.sunC, pal.haze, 0.25) : pal.sunC;
    x.beginPath();
    x.arc(bp.x, bp.y, r, 0, TAU);
    x.fill();
    if (!sc.isSun) {
      // the moon's grey seas
      x.fillStyle = 'rgba(120,130,150,0.22)';
      for (const [dx, dy, rr] of [[-0.3, -0.2, 0.34], [0.25, 0.1, 0.28], [-0.05, 0.42, 0.2]]) {
        x.beginPath();
        x.arc(bp.x + dx * r, bp.y + dy * r, rr * r, 0, TAU);
        x.fill();
      }
    }
  }
  // clouds
  const cs = W >= 1000 ? 2 : W >= 600 ? 1.5 : 1;
  const cb = cloudBitmap(look, view, sc, pal, cs);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.drawImage(cb, 0, 0, cb.width * cs, cb.height * cs);
  // 光の筋（雲間から）
  if (look.rays && !pal.night) {
    x.save();
    x.beginPath();
    x.rect(0, 0, W, hz);
    x.clip();
    x.globalCompositeOperation = 'screen';
    const seen = bp.x > W * 0.1 && bp.x < W * 0.9;
    const ox = seen ? bp.x : W * 0.6;
    const oy = seen ? Math.min(bp.y, hz * 0.3) - H * 0.03 : -H * 0.12;
    for (let i = 0; i < 12; i++) {
      const a0 = Math.PI / 2 + (h2(i, 61) - 0.5) * 1.7;
      const wd = 0.018 + h2(i, 62) * 0.045;
      const len = H * 1.2;
      const gr = x.createLinearGradient(ox, oy, ox + Math.cos(a0) * len * 0.42, oy + Math.sin(a0) * len * 0.42);
      const k = (0.2 + h2(i, 63) * 0.3) * look.rays;
      gr.addColorStop(0, rgba(pal.glow, 0));
      gr.addColorStop(0.25, rgba(pal.glow, k));
      gr.addColorStop(1, rgba(pal.glow, k * 0.5));
      x.fillStyle = gr;
      x.beginPath();
      x.moveTo(ox, oy);
      x.lineTo(ox + Math.cos(a0 - wd) * len, oy + Math.sin(a0 - wd) * len);
      x.lineTo(ox + Math.cos(a0 + wd) * len, oy + Math.sin(a0 + wd) * len);
      x.closePath();
      x.fill();
    }
    x.restore();
  }
  // 水平線のかすみ（空の側）
  {
    const band = x.createLinearGradient(0, hz - H * 0.07, 0, hz);
    band.addColorStop(0, rgba(pal.haze, 0));
    band.addColorStop(1, rgba(pal.haze, 0.25 + look.haze * 0.6));
    x.fillStyle = band;
    x.fillRect(0, hz - H * 0.07, W, H * 0.07 + 1);
  }
  const runs = landRuns(view, sc);
  bg = { c, view, sc, pal, runs, bp };
  if (bgCache.size > 60) bgCache.clear();
  bgCache.set(key, bg);
  return bg;
}

// ---------------------------------------------------------------- land
function landRuns(view, sc) {
  const out = [];
  for (const pr of sc.profs) {
    let run = [];
    const flush = () => {
      if (run.length >= 2) out.push({ pts: run, near: pr.near, id: pr.id, kind: pr.kind });
      run = [];
    };
    for (let i = 0; i < pr.n; i++) {
      const az = pr.a0 + i * pr.da;
      const rel = wrapPi(az - sc.heading);
      if (Math.abs(rel) > 0.95 || !pr.shore[i]) {
        flush();
        continue;
      }
      const ys = distY(view, pr.shore[i]);
      const yt = Math.min(ys - 0.6, view.hz - pr.top[i] * view.ppr);
      run.push({ x: view.cx + rel * view.ppr, ys, yt, d: pr.shore[i], az });
    }
    flush();
  }
  return out;
}
function drawLand(x, bg, look) {
  const { view, pal, sc, runs } = bg;
  const { u, hz } = view;
  const colAt = (d, base) => mixHex(base, pal.air, 1 - Math.exp(-d / pal.visR));
  const sunRel = wrapPi(sc.body.az - sc.heading);
  for (const run of runs) {
    const p = run.pts;
    const n = p.length;
    const x0 = p[0].x;
    const x1 = p[n - 1].x;
    if (x1 - x0 < 0.5) continue;
    const dmin = p.reduce((m, q) => Math.min(m, q.d), Infinity);
    const body = (k, baseCol, dk) => {
      // one layer of the hill: k = how high it reaches (1 = the skyline), dk = how much nearer it is than the far ridge
      const gr = x.createLinearGradient(x0, 0, x1, 0);
      const step = Math.max(1, Math.floor(n / 14));
      for (let i = 0; i < n; i += step) {
        const q = p[i];
        const j = Math.min(n - 1, i + step);
        const slope = (p[j].yt - q.yt) / Math.max(1, p[j].x - q.x); // >0: the skyline falls to the right
        const face = clamp(0.5 + slope * (sunRel > q.az - sc.heading ? 1.6 : -1.6), 0, 1); // lit when it faces the sun's side
        const c0 = mixHex(baseCol, pal.landLit, face * 0.55 * (k === 1 ? 1 : 0.6));
        gr.addColorStop(clamp((q.x - x0) / (x1 - x0), 0, 1), colAt(q.d * dk, c0));
      }
      x.fillStyle = gr;
      x.beginPath();
      for (let i = 0; i < n; i++) {
        const q = p[i];
        let y = q.yt;
        if (k < 1) {
          const wob = 0.72 + 0.56 * vn(q.az * (18 + k * 30) + k * 9, k * 7.3, 5);
          y = q.ys - (q.ys - q.yt) * Math.min(0.96, k * wob);
        }
        if (i === 0) x.moveTo(q.x, y);
        else x.lineTo(q.x, y);
      }
      for (let i = n - 1; i >= 0; i--) x.lineTo(p[i].x, p[i].ys + 0.5);
      x.closePath();
      x.fill();
    };
    body(1, pal.landNear, 1);
    if (dmin < 14000) {
      body(0.66, mixHex(pal.landNear, '#000008', 0.12), 0.8);
      if (dmin < 7000) body(0.38, mixHex(pal.landNear, '#000008', 0.22), 0.62);
    }
    const outline = () => {
      x.beginPath();
      p.forEach((q, i) => (i ? x.lineTo(q.x, q.yt) : x.moveTo(q.x, q.yt)));
      for (let i = n - 1; i >= 0; i--) x.lineTo(p[i].x, p[i].ys + 0.5);
      x.closePath();
    };
    // 木立ちのむら（近い陸だけ）
    const texA = clamp(1.15 - dmin / 5200, 0, 1) * (pal.night ? 0.35 : 1);
    if (texA > 0.03) {
      const tex = landTile(x, pal);
      const sc2 = Math.max(0.35, (2.6 * view.ppr) / dmin);
      if (!pm) pm = new DOMMatrix();
      pm.a = sc2;
      pm.b = 0;
      pm.c = 0;
      pm.d = sc2 * 0.8;
      pm.e = x0;
      pm.f = 0;
      tex.pat.setTransform(pm);
      x.save();
      outline();
      x.clip();
      x.globalAlpha = texA;
      x.fillStyle = tex.pat;
      x.fillRect(x0 - 2, 0, x1 - x0 + 4, view.H);
      // 岸の岩と浜：海ぎわの明るい帯
      x.globalAlpha = Math.min(1, texA * 1.2);
      const scale = view.ppr / dmin;
      x.fillStyle = mixHex(mixHex(pal.shore, pal.landNear, 0.25), pal.air, 1 - Math.exp(-dmin / pal.visR));
      x.beginPath();
      p.forEach((q, i) => {
        const hb = Math.max(1.2 * u, 16 * scale * (0.25 + 1.1 * vn(q.az * 160, 3.3, 7) * vn(q.az * 37 + 5, 1.1, 8)));
        if (i) x.lineTo(q.x, q.ys - hb);
        else x.moveTo(q.x, q.ys - hb);
      });
      for (let i = n - 1; i >= 0; i--) x.lineTo(p[i].x, p[i].ys + 0.5);
      x.closePath();
      x.fill();
      x.globalAlpha = 1;
      x.restore();
    }
    // 根もとのもや
    const tall = p.reduce((m, q) => Math.max(m, q.ys - q.yt), 0);
    const mistA = clamp((0.12 + look.haze * 0.5 + look.mist * 0.5) * (1 - Math.exp(-dmin / 2500)), 0, 0.92);
    if (mistA > 0.03 && tall > 2) {
      const ymax = p.reduce((m, q) => Math.max(m, q.ys), 0);
      const mg = x.createLinearGradient(0, ymax - tall * (0.45 + look.mist * 0.4), 0, ymax);
      mg.addColorStop(0, rgba(pal.haze, 0));
      mg.addColorStop(1, rgba(pal.haze, mistA));
      x.fillStyle = mg;
      x.beginPath();
      p.forEach((q, i) => (i ? x.lineTo(q.x, q.yt) : x.moveTo(q.x, q.yt)));
      for (let i = n - 1; i >= 0; i--) x.lineTo(p[i].x, p[i].ys + 0.5);
      x.closePath();
      x.fill();
    }
    // 波打ちぎわの白い線（近い陸だけ）
    if (dmin < 5000 && !pal.night) {
      x.strokeStyle = rgba(lit('#f4f4ee', pal.light), 0.7 * (1 - dmin / 5000));
      x.lineWidth = Math.max(0.7, 1.1 * u);
      x.beginPath();
      p.forEach((q, i) => (i ? x.lineTo(q.x, q.ys) : x.moveTo(q.x, q.ys)));
      x.stroke();
    }
  }
  // 灯台と、夜の岸の灯り
  for (const m of LANDMARKS) {
    if (m.kind !== 'lighthouse') continue;
    const q = seaPoint(view, sc.boat, m.x, m.y);
    if (q.x < -50 || q.x > view.W + 50) continue;
    const hh = Math.max(3 * u, m.h * q.scale);
    const ww = Math.max(1.2 * u, hh * 0.16);
    const g = x.createLinearGradient(q.x - ww, 0, q.x + ww, 0);
    g.addColorStop(0, lit('#f4f2ea', pal.light));
    g.addColorStop(1, lit('#b9bcc4', pal.light));
    x.fillStyle = g;
    x.fillRect(q.x - ww / 2, q.y - hh, ww, hh);
    x.fillStyle = lit('#30343c', pal.light);
    x.fillRect(q.x - ww * 0.7, q.y - hh - ww * 0.5, ww * 1.4, ww * 0.6);
  }
  void hz;
}
const landTiles = new Map();
/** The mottle of trees on a hillside: dark gaps and lit crowns. */
function landTile(ctx, pal) {
  const key = pal.key;
  let t = landTiles.get(key);
  if (t) return t;
  const N = 128;
  const c = canvasOf(N, N);
  const x = c.getContext('2d');
  const img = x.createImageData(N, N);
  const dk = rgb(mixHex(pal.landNear, '#000a08', 0.55));
  const lt = rgb(pal.landLit);
  for (let y = 0; y < N; y++) {
    for (let xx = 0; xx < N; xx++) {
      let v = 0;
      let amp = 0.5;
      let nn = 0;
      for (let o = 0; o < 4; o++) {
        const f = 6 << o;
        v += amp * vnp((xx * f) / N, (y * f) / N, 40 + o, f, f);
        nn += amp;
        amp *= 0.6;
      }
      v /= nn;
      const o4 = (y * N + xx) * 4;
      const c2 = v > 0.5 ? lt : dk;
      img.data[o4] = c2[0];
      img.data[o4 + 1] = c2[1];
      img.data[o4 + 2] = c2[2];
      img.data[o4 + 3] = 255 * (v > 0.5 ? smooth(0.52, 0.72, v) * 0.5 : smooth(0.48, 0.3, v) * 0.6);
    }
  }
  x.putImageData(img, 0, 0);
  t = { c, pat: ctx.createPattern(c, 'repeat') };
  landTiles.set(key, t);
  return t;
}

/** The lights of the shore at night, with their streaks on the water. Drawn every frame (the lighthouse turns, the streaks shimmer). */
function drawShoreLights(ctx, bg, look, t) {
  const { view, sc, pal } = bg;
  if (!pal.night) return;
  const { u } = view;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const dot = (X, Y, r, col, a) => {
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
    g.addColorStop(0, rgba(col, a));
    g.addColorStop(0.35, rgba(col, a * 0.35));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(X - r, Y - r, r * 2, r * 2);
  };
  const streak = (X, Y, len, col, a, k) => {
    for (let j = 0; j < 7; j++) {
      const f = j / 7;
      const wob = Math.sin(t * (1.1 + j * 0.23) + k * 3 + j) * (0.8 + f * 2.2) * u;
      const w = (1.2 + f * 2.6) * u;
      ctx.fillStyle = rgba(col, a * (1 - f) * 0.55);
      ctx.fillRect(X - w / 2 + wob, Y + f * len, w, len / 7 - 0.6 * u);
    }
  };
  const fogK = 1 - look.haze * 0.55;
  for (let i = 0; i < sc.lights.length; i++) {
    const L = sc.lights[i];
    const q = seaPoint(view, sc.boat, L.x, L.y);
    if (q.x < -20 || q.x > view.W + 20 || q.d > 9000) continue;
    const col = L.warm > 0.3 ? '#ffc070' : L.warm > 0.12 ? '#fff0d0' : '#a8d8ff';
    const Y = q.y - L.h * q.scale;
    const a = clamp(0.95 * fogK * L.size, 0, 1);
    dot(q.x, Y, (2.2 + L.size * 1.8) * u, col, a);
    streak(q.x, q.y + 1 * u, (10 + L.size * 16) * u, col, a * 0.5, i);
  }
  const lh = LANDMARKS.find((m) => m.kind === 'lighthouse');
  if (lh) {
    const q = seaPoint(view, sc.boat, lh.x, lh.y);
    if (q.x > -40 && q.x < view.W + 40) {
      const turn = Math.pow(Math.max(0, Math.cos(t * 0.9)), 10);
      const Y = q.y - Math.max(3 * u, lh.h * q.scale);
      dot(q.x, Y, (5 + turn * 26) * u, '#fff6d8', 0.6 + 0.4 * turn);
      streak(q.x, q.y + 1 * u, (18 + turn * 40) * u, '#fff6d8', 0.35 + turn * 0.5, 99);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the sea's tiles: the slope of a field of waves, as a pattern
const T = 256;
const fieldCache = new Map();
function seaField(kind) {
  if (fieldCache.has(kind)) return fieldCache.get(kind);
  const hgt = new Float32Array(T * T);
  const KY = kind === 'calm' ? [2, 3, 4, 6, 9, 13, 19, 27] : [3, 4, 5, 7, 9, 12, 15, 19, 24, 30, 38, 47];
  const spread = kind === 'chop' ? 1.25 : kind === 'calm' ? 0.55 : 0.95;
  const sharp = kind === 'chop' ? 2.6 : kind === 'calm' ? 1.2 : 1.9;
  const trains = [];
  KY.forEach((ky, i) => {
    for (let j = 0; j < 2; j++) {
      const th = (h2(ky, j + 3) - 0.5) * spread;
      trains.push({ kx: Math.round(ky * Math.tan(th)), ky, a: Math.pow(ky, kind === 'calm' ? -1.25 : -0.95), ph: h2(ky, j + 9) * TAU, pe: Math.max(2, Math.round(ky / 3.5)), seed: i * 2 + j + 1 });
    }
  });
  for (const tr of trains) {
    const { kx, ky, a, ph, pe, seed } = tr;
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const c = 0.5 + 0.5 * Math.cos((TAU * (kx * x + ky * y)) / T + ph);
        const env = vnp((x * pe) / T, (y * pe) / T, seed, pe, pe);
        hgt[y * T + x] += a * Math.pow(c, sharp) * smooth(0.28, 0.72, env);
      }
    }
  }
  // the slope as seen by the viewer (the tile's top is the far side)
  const s = new Float32Array(T * T);
  let sum = 0;
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const v = hgt[((y + T - 1) % T) * T + x] - hgt[((y + 1) % T) * T + x] + 0.35 * (hgt[y * T + ((x + 1) % T)] - hgt[y * T + ((x + T - 1) % T)]) * (h2(x >> 4, y >> 4) - 0.5);
      s[y * T + x] = v;
      sum += v * v;
    }
  }
  const rms = Math.sqrt(sum / (T * T)) || 1;
  for (let i = 0; i < s.length; i++) s[i] /= rms;
  fieldCache.set(kind, s);
  return s;
}
const tileCache = new Map();
/** A pattern from the wave field. mode 'wave': dark faces and light backs; 'glint': only the sharpest backs; 'foam': white patches. */
function seaTile(ctx, kind, mode, c1, c2, a1, a2, poster, cap = 0, capCol = '#ffffff', spark = 0, sparkCol = '#ffffff') {
  const key = `${kind}:${mode}:${c1}:${c2}:${a1}:${a2}:${poster ? 1 : 0}:${cap}:${capCol}:${spark}:${sparkCol}`;
  let t = tileCache.get(key);
  if (t) return t;
  const c = canvasOf(T, T);
  const x = c.getContext('2d');
  const img = x.createImageData(T, T);
  const px = img.data;
  const A = rgb(c1);
  const B = rgb(c2 || c1);
  const CP = rgb(capCol);
  const SP = rgb(sparkCol);
  if (mode === 'foam') {
    for (let y = 0; y < T; y++) {
      for (let xx = 0; xx < T; xx++) {
        let v = 0;
        let amp = 0.5;
        let n = 0;
        for (let o = 0; o < 4; o++) {
          const fx = 9 << o;
          const fy = 26 << o;
          v += amp * vnp((xx * fx) / T, (y * fy) / T, 70 + o, fx, fy);
          n += amp;
          amp *= 0.55;
        }
        v /= n;
        const o4 = (y * T + xx) * 4;
        px[o4] = A[0];
        px[o4 + 1] = A[1];
        px[o4 + 2] = A[2];
        px[o4 + 3] = 255 * smooth(0.72 - a1 * 0.1, 0.78 - a1 * 0.1, v);
      }
    }
  } else {
    const s = seaField(kind);
    for (let i = 0; i < T * T; i++) {
      const n = s[i];
      const o4 = i * 4;
      if (mode === 'glint') {
        px[o4] = A[0];
        px[o4 + 1] = A[1];
        px[o4 + 2] = A[2];
        px[o4 + 3] = 255 * smooth(1.05, 2.3, -n) * a1;
      } else if (mode === 'backs') {
        px[o4] = A[0];
        px[o4 + 1] = A[1];
        px[o4 + 2] = A[2];
        px[o4 + 3] = 255 * Math.min(1, Math.pow(Math.max(0, -n * 0.62 + 0.12), 1.25) + smooth(1.0, 2.1, -n)) * a1;
      } else if (n > 0) {
        let al = Math.min(1, n * 0.5);
        if (poster) al = al > 0.5 ? 0.85 : al > 0.2 ? 0.4 : 0;
        px[o4] = A[0];
        px[o4 + 1] = A[1];
        px[o4 + 2] = A[2];
        px[o4 + 3] = 255 * al * a1;
      } else {
        let al = Math.pow(Math.min(1, -n * 0.55), 1.5);
        if (poster) al = al > 0.5 ? 0.9 : al > 0.18 ? 0.4 : 0;
        let r = B[0];
        let g = B[1];
        let b = B[2];
        al *= a2;
        if (spark > 0) {
          // the sharpest backs flash in the high sun
          const k = smooth(1.5, 2.6, -n) * spark;
          r += (SP[0] - r) * k;
          g += (SP[1] - g) * k;
          b += (SP[2] - b) * k;
          al = Math.max(al, k);
        }
        if (cap > 0) {
          // 白波：急な波の背に、まとまって出る
          const xx = i % T;
          const yy = (i / T) | 0;
          const group = vnp((xx * 6) / T, (yy * 6) / T, 77, 6, 6) * 0.65 + vnp((xx * 23) / T + 0.5, (yy * 23) / T, 78, 23, 23) * 0.35;
          const k = smooth(2.5 - cap * 1.5, 3.1 - cap * 1.5, -n + (group - 0.5) * 2.2);
          r += (CP[0] - r) * k;
          g += (CP[1] - g) * k;
          b += (CP[2] - b) * k;
          al = Math.max(al, k * 0.95);
        }
        px[o4] = r;
        px[o4 + 1] = g;
        px[o4 + 2] = b;
        px[o4 + 3] = 255 * al;
      }
    }
  }
  x.putImageData(img, 0, 0);
  t = { c, pat: ctx.createPattern(c, 'repeat') };
  if (tileCache.size > 80) tileCache.clear();
  tileCache.set(key, t);
  return t;
}

const L0 = 2; // the smallest tile covers 2 m of sea
const BAND = 0.032; // a band is this tall, as a part of its distance under the horizon
/**
 * Lay a tile over the sea from the horizon to the bottom of the picture, band by band, each with the scale of its distance:
 * far bands show the tile stretched into long streaks, near ones show its detail. Two sizes of the tile are mixed in every band.
 * The tile is fixed to the sea (it turns when the boat turns, and comes nearer when the boat moves); `wind` is the bearing the
 * waves run toward. alphaOf(g, d) gives the strength for a band g pixels under the horizon; span(g) may give [x0, x1].
 */
function seaRows(ctx, view, pat, boat, wind, t, alphaOf, span) {
  const { W, H, hz, ppr, cx } = view;
  if (!pm) pm = new DOMMatrix();
  let y = Math.floor(hz) + 1;
  const K = EYE * ppr;
  const th = boat.heading - wind; // the tile's "up" is the way the waves come from
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  // the boat's place in the tile's frame (m)
  const bx = boat.x * Math.cos(wind) - boat.y * Math.sin(wind);
  const by = boat.x * Math.sin(wind) + boat.y * Math.cos(wind);
  while (y < H) {
    const g0 = y - hz;
    const bh = Math.max(1, Math.floor(g0 * BAND));
    const gc = g0 + bh / 2;
    const d = K / gc;
    const al = alphaOf(gc, d);
    if (al > 0.004) {
      const dTop = K / g0;
      const mv = d / gc; // metres for one pixel down the screen
      const kf = Math.log2((mv * T) / L0);
      const k = Math.floor(kf);
      const f = kf - k;
      let xa = 0;
      let xb = W;
      if (span) {
        const sp = span(gc);
        xa = Math.max(0, sp[0]);
        xb = Math.min(W, sp[1]);
      }
      if (xb > xa) {
        for (let o = 0; o < 2; o++) {
          const w1 = smooth(0.3, 0.7, f);
          const wgt = o ? w1 : 1 - w1;
          if (wgt < 0.03) continue;
          const L = L0 * Math.pow(2, k + o);
          const m = T / L; // tile pixels for one metre
          const a = (d / ppr) * m; // tile pixels for one screen pixel across
          const c = mv * m; // and down
          const speed = 1.1 * Math.sqrt((L * 10) / T); // the waves of this size run this fast (m/s)
          const side = ((k + o) & 1 ? 0.3 : -0.3) * speed * t;
          // the tile's coordinates of the point at the middle of the band's top edge
          let U0 = m * (bx + dTop * sn + side);
          let V0 = -m * (by + dTop * cs - speed * t);
          U0 = ((U0 % T) + T) % T;
          V0 = ((V0 % T) + T) % T;
          pm.a = cs / a;
          pm.b = -sn / c;
          pm.c = sn / a;
          pm.d = cs / c;
          pm.e = cx - (pm.a * U0 + pm.c * V0);
          pm.f = y - (pm.b * U0 + pm.d * V0);
          pat.setTransform(pm);
          ctx.globalAlpha = al * wgt;
          ctx.fillStyle = pat;
          ctx.fillRect(xa, y, xb - xa, bh);
        }
      }
    }
    y += bh;
  }
  ctx.globalAlpha = 1;
}

let glintLayer = null;
let maskLayer = null;
function drawSea(ctx, bg, look, t) {
  const { view, pal, sc, bp } = bg;
  const { W, H, hz, u, ppr } = view;
  const HS = H - hz;
  // the body of the sea: its own colour near, the sky's low colour far
  const g = ctx.createLinearGradient(0, hz, 0, H);
  g.addColorStop(0, pal.sea.hz);
  g.addColorStop(0.03, mixHex(pal.sea.hz, pal.sea.far, 0.75));
  g.addColorStop(0.09, pal.sea.far);
  g.addColorStop(0.3, pal.sea.mid);
  g.addColorStop(1, pal.sea.near);
  ctx.fillStyle = g;
  ctx.fillRect(0, hz, W, HS);
  // 鏡の海：空の色と島を映す
  if (look.mirror) {
    const mg = ctx.createLinearGradient(0, hz, 0, hz + HS * 0.9);
    const n = pal.sky.length;
    for (let i = 0; i < n; i++) {
      const [s, col] = pal.sky[n - 1 - i];
      mg.addColorStop(clamp(Math.pow(1 - s, 0.8), 0, 1), rgba(mixHex(col, pal.sea.mid, 0.18 + 0.4 * (1 - s)), look.mirror * (0.95 - 0.5 * (1 - s))));
    }
    ctx.fillStyle = mg;
    ctx.fillRect(0, hz, W, HS);
    const colAt = (d) => mixHex(mixHex(pal.landNear, pal.sea.mid, 0.25), pal.air, 1 - Math.exp(-d / pal.visR));
    for (const run of bg.runs) {
      const p = run.pts;
      const dmin = p.reduce((m, q) => Math.min(m, q.d), Infinity);
      ctx.fillStyle = rgba(colAt(dmin), look.mirror * 0.62);
      ctx.beginPath();
      p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.ys) : ctx.moveTo(q.x, q.ys)));
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        ctx.lineTo(q.x + Math.sin(q.ys * 0.9 + t * 0.8 + i * 0.4) * 1.2 * u, q.ys + (q.ys - q.yt) * 1.05);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  // 太陽（月）の側の海の明るさ
  const rel = wrapPi(sc.body.az - sc.heading);
  const inView = Math.abs(rel) < 1.1;
  const low = sc.isSun ? clamp(1 - sc.body.alt / 0.45, 0, 1) : 1;
  const road = inView ? low * look.glit * (look.overcast ? 0.45 : 1) : 0;
  const roadShape = (c, x0, y0, k) => {
    // a soft shape under the sun: narrow at the horizon, wide near the viewer
    c.save();
    c.translate(x0 + (x0 - view.cx) * 0.12, y0 + HS * 1.12);
    const rx = ppr * 0.3 * look.glitW;
    c.scale(1, (HS * 1.14) / rx);
    const g2 = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    const kn = k * (look.wave === 'calm' ? 0.4 : 0.8);
    g2.addColorStop(0, rgba(pal.glow, kn));
    g2.addColorStop(0.55, rgba(pal.glow, kn * 0.6));
    g2.addColorStop(1, rgba(pal.glow, 0));
    c.fillStyle = g2;
    c.fillRect(-rx, -rx, rx * 2, rx);
    c.restore();
    // and the bright place right under it, at the horizon
    c.save();
    c.translate(x0, y0);
    const r2 = ppr * 0.2 * look.glitW;
    c.scale(1, (HS * 0.42) / r2);
    const g3 = c.createRadialGradient(0, 0, 0, 0, 0, r2);
    g3.addColorStop(0, rgba(pal.glow, k));
    g3.addColorStop(0.4, rgba(pal.glow, k * 0.4));
    g3.addColorStop(1, rgba(pal.glow, 0));
    c.fillStyle = g3;
    c.fillRect(-r2, 0, r2 * 2, r2);
    c.restore();
  };
  if (road > 0.02) {
    ctx.globalCompositeOperation = 'screen';
    const R = HS * 0.95;
    const sg = ctx.createRadialGradient(bp.x, hz, 0, bp.x, hz, R);
    const k = Math.min(0.85, (sc.isSun ? 0.5 : 0.16) * road);
    sg.addColorStop(0, rgba(pal.glow, k));
    sg.addColorStop(0.35, rgba(pal.glow, k * 0.35));
    sg.addColorStop(1, rgba(pal.glow, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(0, hz, W, HS);
    roadShape(ctx, bp.x, hz, Math.min(0.8, (sc.isSun ? 0.5 : 0.2) * road));
    ctx.globalCompositeOperation = 'source-over';
  }
  // 光の筋が落ちる所（雲間の光）
  if (look.rays && !pal.night) {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 6; i++) {
      const X = W * (0.08 + 0.84 * h2(i, 71));
      const Y = hz + HS * (0.015 + 0.1 * h2(i, 72));
      const rx = W * (0.05 + 0.1 * h2(i, 73));
      const ry = HS * (0.006 + 0.012 * h2(i, 74));
      ctx.save();
      ctx.translate(X, Y);
      ctx.scale(1, ry / rx);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      sg.addColorStop(0, rgba(pal.glow, 0.85 * look.rays));
      sg.addColorStop(0.5, rgba(pal.glow, 0.4 * look.rays));
      sg.addColorStop(1, rgba(pal.glow, 0));
      ctx.fillStyle = sg;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  // 波（白波と、高い太陽の細かい光も同じタイルに入れてある）
  const far = (gc) => 0.3 + 0.7 * smooth(0, HS * 0.12, gc);
  const wind = sc.heading - 0.3;
  const spark = road > 0.02 || !sc.isSun || look.overcast ? 0 : Math.min(1, look.dayGlint);
  const wave = seaTile(ctx, look.wave, 'wave', pal.seaDark, pal.seaLight, look.waveDark, look.waveLight, look.poster, 0, '#ffffff', spark, pal.glint);
  seaRows(ctx, view, wave.pat, sc.boat, wind, t, (gc) => far(gc) * (1 - look.haze * 0.35 * (1 - smooth(0, HS * 0.2, gc))), null);
  // 白波（多いときだけ、別に重ねる）
  if (look.whitecap > 0.01) {
    const foam = seaTile(ctx, 'normal', 'foam', pal.night ? '#8a98b0' : lit('#ffffff', pal.light), null, 0.4 + 0.6 * Math.min(1, look.whitecap * 2), 1, false);
    seaRows(ctx, view, foam.pat, sc.boat, wind + 0.08, t * 0.8, (gc) => Math.min(1, 0.4 + look.whitecap * 1.2) * (0.12 + 0.88 * smooth(HS * 0.03, HS * 0.28, gc)) * (1 - 0.6 * smooth(HS * 0.4, HS * 0.95, gc)), null);
  }
  // きらめき：太陽（月）の道。道の幅だけの別の面に描き、やわらかい形で切り抜いてから重ねる
  if (road > 0.02) {
    const glint = seaTile(ctx, 'normal', 'backs', pal.glint, null, 1, 1, false);
    const R = Math.ceil(ppr * 0.32 * look.glitW + Math.abs(bp.x - view.cx) * 0.13);
    const gx0 = Math.floor(bp.x - R);
    const GS = W > 900 ? 0.5 : 1; // the road's layer is half size on a large picture (it is soft anyway)
    const gw = Math.ceil(R * 2 * GS);
    const gh = Math.ceil(HS * GS);
    if (!glintLayer || glintLayer.width !== gw || glintLayer.height !== gh) {
      glintLayer = canvasOf(gw, gh);
      maskLayer = canvasOf(gw, gh);
    }
    const gx = glintLayer.getContext('2d');
    gx.setTransform(1, 0, 0, 1, 0, 0);
    gx.globalCompositeOperation = 'source-over';
    gx.clearRect(0, 0, gw, gh);
    gx.setTransform(GS, 0, 0, GS, -gx0 * GS, -hz * GS);
    seaRows(gx, view, glint.pat, sc.boat, wind, t * 1.6, () => 1, () => [gx0, gx0 + R * 2]);
    const mx = maskLayer.getContext('2d');
    mx.setTransform(1, 0, 0, 1, 0, 0);
    mx.globalCompositeOperation = 'source-over';
    mx.clearRect(0, 0, gw, gh);
    mx.globalCompositeOperation = 'lighter';
    mx.setTransform(GS, 0, 0, GS, -gx0 * GS, -hz * GS);
    roadShape(mx, bp.x, hz, 1);
    gx.setTransform(1, 0, 0, 1, 0, 0);
    gx.globalCompositeOperation = 'destination-in';
    gx.drawImage(maskLayer, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, (sc.isSun ? 1.25 : 0.9) * road);
    ctx.drawImage(glintLayer, gx0, hz, R * 2, HS);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  // 水平線：海と空の境をかすませる
  const hb = ctx.createLinearGradient(0, hz - 3 * u, 0, hz + HS * 0.05);
  hb.addColorStop(0, rgba(pal.haze, 0));
  hb.addColorStop(0.2, rgba(pal.haze, look.hzSoft * 0.8));
  hb.addColorStop(1, rgba(pal.haze, 0));
  ctx.fillStyle = hb;
  ctx.fillRect(0, hz - 3 * u, W, HS * 0.05 + 3 * u);
  if (look.mist > 0.02) {
    const mb = ctx.createLinearGradient(0, hz - H * 0.035, 0, hz + HS * 0.07);
    mb.addColorStop(0, rgba(pal.haze, 0));
    mb.addColorStop(0.4, rgba(pal.haze, look.mist * 0.8));
    mb.addColorStop(1, rgba(pal.haze, 0));
    ctx.fillStyle = mb;
    ctx.fillRect(0, hz - H * 0.035, W, HS * 0.07 + H * 0.035);
  }
}

// ---------------------------------------------------------------- birds
function drawBirds(ctx, bg, t) {
  const { view, pal, sc } = bg;
  if (pal.night) return;
  const { u } = view;
  const rel = wrapPi(sc.body.az - sc.heading);
  const backlit = Math.abs(rel) < 0.7 && sc.body.alt < 0.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const farB = false;
    const ph = t * (farB ? 0.25 : 0.4) + i * 1.7;
    const X = view.cx + view.ppr * ((farB ? -0.25 : 0.22) + (h2(i, 81) - 0.5) * (farB ? 0.16 : 0.3) + Math.sin(ph) * (farB ? 0.012 : 0.05));
    const Y = view.hz - view.ppr * (farB ? 0.004 + h2(i, 82) * 0.014 : 0.02 + h2(i, 82) * 0.075) + Math.cos(ph * 1.3) * (farB ? 1.5 : 7) * u;
    const s = (farB ? 2.1 : 5 + h2(i, 83) * 4.5) * u;
    const flap = Math.sin(t * (farB ? 7 : 5.2) + i * 2.1);
    const up = s * (farB ? 0.45 + 0.35 * flap : 0.15 + 0.4 * flap);
    ctx.strokeStyle = backlit ? rgba('#14161c', farB ? 0.6 : 0.85) : rgba(lit(farB ? '#e8ecf0' : '#f6f7f8', pal.light), farB ? 0.75 : 0.95);
    ctx.lineWidth = Math.max(0.7, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(X - s, Y - up * 0.2);
    ctx.quadraticCurveTo(X - s * 0.45, Y - up - s * 0.12, X, Y);
    ctx.quadraticCurveTo(X + s * 0.45, Y - up - s * 0.12, X + s, Y - up * 0.2);
    ctx.stroke();
    if (!farB && !backlit) {
      ctx.strokeStyle = rgba(lit('#59616c', pal.light), 0.7);
      ctx.lineWidth = Math.max(0.6, s * 0.1);
      ctx.beginPath();
      ctx.moveTo(X - s, Y - up * 0.2);
      ctx.lineTo(X - s * 0.72, Y - up * 0.55 - s * 0.05);
      ctx.moveTo(X + s, Y - up * 0.2);
      ctx.lineTo(X + s * 0.72, Y - up * 0.55 - s * 0.05);
      ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- the boat (和船), with light and shade
const FORE = 0.66;
const CONV = 0.2;
const LIFT = 0.62;
const SIDE = [[0.4, 0], [0.47, -0.2], [0.5, -0.5], [0.5, -1.0], [0.46, -1.3], [0.38, -1.58], [0.26, -1.82], [0.12, -2.0], [0, -2.12]];
const HULL = SIDE.concat(SIDE.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
const inset = (k) => HULL.map(([x, y]) => [x * (1 - k / Math.max(0.2, Math.abs(x) + 0.25)), y === -2.12 ? y + k * 1.6 : y < -1.5 ? y + k * 0.8 : y === 0 ? y - k * 0.5 : y]);
let puff = null;
function foamPuff() {
  if (puff) return puff;
  const N = 64;
  puff = [0, 1, 2].map((v) => {
    const c = canvasOf(N, N);
    const x = c.getContext('2d');
    const img = x.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      for (let xx = 0; xx < N; xx++) {
        const dx = (xx - N / 2) / (N / 2);
        const dy = (y - N / 2) / (N / 2);
        const r = Math.hypot(dx, dy);
        const n = fbm(xx * 0.12 + v * 20, y * 0.12, 90 + v, 4);
        const a = smooth(0.0, 0.55, 1 - r - (0.62 - n) * 0.9);
        const o = (y * N + xx) * 4;
        img.data[o] = 255;
        img.data[o + 1] = 255;
        img.data[o + 2] = 255;
        img.data[o + 3] = 255 * a;
      }
    }
    x.putImageData(img, 0, 0);
    return c;
  });
  return puff;
}
function drawBoat(ctx, bg, look, t, opts) {
  const { view, pal, sc } = bg;
  const { H, u } = view;
  const S = 0.16 * H;
  const amp = look.amp;
  const sunRel = wrapPi(sc.body.az - sc.heading);
  const sunSide = Math.sin(sunRel) >= 0 ? 1 : -1; // +1: the light comes from the right
  const front = Math.cos(sunRel) > 0.2; // the light comes from ahead: the stern is in shade
  const L = (hex) => lit(hex, pal.light);
  const Sh = (hex, k = 1) => mixHex(L(hex), lit(hex, pal.shade), k);
  const midY = 1.06 * S * FORE;
  const P = (x, y, h = 0) => {
    const k = 1 - CONV * (-y / 2.12);
    return [x * S * k, y * S * FORE - h * S * LIFT];
  };
  const path = (pts, close = true) => {
    ctx.beginPath();
    pts.forEach(([x, y, h], i) => {
      const [X, Y] = P(x, y, h || 0);
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    if (close) ctx.closePath();
  };
  ctx.save();
  ctx.translate(view.cx, view.cy + midY + Math.sin(t * 1.3) * 2.2 * u * amp);
  ctx.rotate(Math.sin(t * 0.9 + 1) * 0.02 * amp);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // the dark water round the hull, and the hull's shadow on the side away from the light
  {
    ctx.save();
    ctx.translate(-sunSide * 0.16 * S, -midY + 0.06 * S);
    ctx.scale(1, 1.55 * FORE);
    const g = ctx.createRadialGradient(0, 0, 0.2 * S, 0, 0, 0.98 * S);
    const dk = look.wave === 'calm' ? 0.3 : 0.5;
    g.addColorStop(0, rgba(pal.seaDark, dk));
    g.addColorStop(0.6, rgba(pal.seaDark, dk * 0.45));
    g.addColorStop(1, rgba(pal.seaDark, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-S, -S, S * 2, S * 2);
    ctx.restore();
  }
  // the hull seen in the water under the stern
  for (let j = 0; j < 6; j++) {
    const f = j / 6;
    const w = (0.36 - f * 0.1) * S;
    ctx.fillStyle = rgba(Sh('#e8e6de', 0.7), 0.34 * (1 - f));
    ctx.beginPath();
    ctx.ellipse(Math.sin(t * 1.7 + j * 1.3) * 0.02 * S, (0.05 + f * 0.26) * S, w, 0.016 * S, 0, 0, TAU);
    ctx.fill();
  }
  // foam along the waterline
  {
    const pf = foamPuff();
    const foamC = pal.night ? 0.35 : 0.85;
    for (let k = 0; k < 26; k++) {
      const s = h2(k, 80);
      const sgn = k % 2 ? 1 : -1;
      const life = 0.5 + 0.5 * Math.sin(t * (0.8 + s * 1.4) + k * 1.9);
      const yy = k < 6 ? 0.05 + s * 0.1 : -s * 1.9;
      const xx = k < 6 ? (s - 0.5) * 0.7 : sgn * (0.5 + 0.035 * Math.sin(t * 1.2 + k)) * (yy < -1.5 ? 1 - (-yy - 1.5) * 1.3 : 1);
      const [X, Y] = P(xx, yy);
      const r = (0.07 + 0.07 * life) * S * (0.6 + 0.4 * amp);
      ctx.globalAlpha = foamC * (0.25 + 0.5 * life) * Math.min(1, 0.55 + 0.45 * amp);
      ctx.drawImage(pf[k % 3], X - r, Y - r * 0.5, r * 2, r);
    }
    ctx.globalAlpha = 1;
  }

  const hg = 0.17; // the gunwale's height
  const hd = 0.04; // the floor's height
  const gun = HULL.map(([x, y]) => [x, y, hg]);
  const floor = inset(0.075).map(([x, y]) => [x * 0.97, y, hd]);
  // the hull under the gunwale (seen at the stern and a little at the quarters)
  path(HULL.map(([x, y]) => [x * 0.95, y, 0]));
  ctx.fillStyle = Sh('#cfd3d2', 0.8);
  ctx.fill();
  // the transom
  {
    const [x0, y0] = P(-0.4, 0, hg);
    const [x1, y1] = P(0.4, 0, 0);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    const c = front ? Sh('#f0efe8', 0.85) : L('#f4f3ec');
    g.addColorStop(0, c);
    g.addColorStop(0.75, mixHex(c, lit('#f0efe8', pal.shade), 0.35));
    g.addColorStop(1, mixHex(c, pal.seaDark, 0.5));
    ctx.fillStyle = g;
    path([[-0.4, 0, hg], [0.4, 0, hg], [0.38, 0, 0], [-0.38, 0, 0]]);
    ctx.fill();
    // the red line above the water
    ctx.fillStyle = Sh('#8a2b26', front ? 0.8 : 0.1);
    path([[-0.385, 0, 0.045], [0.385, 0, 0.045], [0.38, 0, 0], [-0.38, 0, 0]]);
    ctx.fill();
    void x0;
    void x1;
  }
  // the inside of the sides
  path(gun);
  ctx.fillStyle = Sh('#d9dedb', 0.45);
  ctx.fill();
  ctx.save();
  path(gun);
  ctx.clip();
  {
    const g = ctx.createLinearGradient(-0.55 * S, 0, 0.55 * S, 0);
    const dark = rgba(lit('#6f7a8c', pal.shade), 0.55);
    const bright = rgba(L('#ffffff'), 0.3);
    g.addColorStop(0, sunSide > 0 ? bright : dark);
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, sunSide > 0 ? dark : bright);
    ctx.fillStyle = g;
    ctx.fillRect(-S, -3 * S, 2 * S, 4 * S);
  }
  // the floor boards
  path(floor);
  {
    const [, yb] = P(0, 0, hd);
    const [, yf] = P(0, -2.1, hd);
    const g = ctx.createLinearGradient(0, yb, 0, yf);
    g.addColorStop(0, Sh('#a48a6a', 0.25));
    g.addColorStop(1, Sh('#b89c7c', 0.1));
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.save();
  path(floor);
  ctx.clip();
  // the boards: each a little different, with thin gaps
  const PL = [-0.42, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.42];
  for (let i = 0; i + 1 < PL.length; i++) {
    const tone = h2(i, 7);
    ctx.fillStyle = tone > 0.5 ? rgba(L('#e8d8bc'), (tone - 0.5) * 0.36) : rgba(lit('#3a2c20', pal.light), (0.5 - tone) * 0.3);
    path([[PL[i], -0.02, hd], [PL[i + 1], -0.02, hd], [PL[i + 1] * 0.86, -1.62, hd], [PL[i] * 0.86, -1.62, hd]]);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(lit('#3a2a1c', pal.light), 0.5);
  ctx.lineWidth = Math.max(0.5, 0.7 * u);
  for (const px of PL.slice(1, -1)) {
    path([[px, -0.02, hd], [px * 0.86, -1.62, hd]], false);
    ctx.stroke();
  }
  // worn places
  for (let i = 0; i < 9; i++) {
    const [X, Y] = P((h2(i, 21) - 0.5) * 0.7, -0.1 - h2(i, 22) * 1.4, hd);
    ctx.fillStyle = rgba(i % 2 ? L('#efe4cc') : lit('#2a2018', pal.light), 0.1);
    ctx.beginPath();
    ctx.ellipse(X, Y, (0.04 + h2(i, 23) * 0.07) * S, (0.015 + h2(i, 24) * 0.03) * S, 0, 0, TAU);
    ctx.fill();
  }
  // the dark line where the side meets the floor
  path(floor);
  ctx.strokeStyle = rgba(lit('#1c2030', pal.shade), 0.55);
  ctx.lineWidth = 0.03 * S;
  ctx.stroke();
  // the side's shadow on the floor
  {
    const g = ctx.createLinearGradient(sunSide * 0.5 * S, 0, sunSide * 0.08 * S, 0);
    g.addColorStop(0, rgba(lit('#3a4460', pal.shade), 0.6));
    g.addColorStop(1, rgba(lit('#3a4460', pal.shade), 0));
    ctx.fillStyle = g;
    ctx.fillRect(-S, -3 * S, 2 * S, 4 * S);
  }
  ctx.restore();
  ctx.restore();

  // a box: its top at height h, the face toward the viewer under it
  const box = (x0, y0, x1, y1, h, top, face, base = hd) => {
    // shadow on the floor
    ctx.fillStyle = rgba(lit('#2a3048', pal.shade), 0.42);
    path([[x0 - sunSide * 0.07, y0 + 0.02, base], [x1 - sunSide * 0.07, y0 + 0.02, base], [x1 - sunSide * 0.07, y1, base], [x0 - sunSide * 0.07, y1, base]]);
    ctx.fill();
    path([[x0, y0, h], [x1, y0, h], [x1, y0, base], [x0, y0, base]]);
    ctx.fillStyle = front ? Sh(face, 0.85) : Sh(face, 0.2);
    ctx.fill();
    path([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]]);
    const [xa] = P(x0, y0, h);
    const [xb] = P(x1, y0, h);
    const g = ctx.createLinearGradient(xa, 0, xb, 0);
    g.addColorStop(0, sunSide > 0 ? Sh(top, 0.3) : L(top));
    g.addColorStop(1, sunSide > 0 ? L(top) : Sh(top, 0.3));
    ctx.fillStyle = g;
    ctx.fill();
  };
  // bow deck
  path([[0.37, -1.6, hg], [0.26, -1.82, hg], [0.12, -2.0, hg], [0, -2.1, hg], [-0.12, -2.0, hg], [-0.26, -1.82, hg], [-0.37, -1.6, hg]]);
  ctx.fillStyle = L('#ecebe4');
  ctx.fill();
  path([[0.37, -1.6, hg], [-0.37, -1.6, hg], [-0.365, -1.6, hg - 0.1], [0.365, -1.6, hg - 0.1]]);
  ctx.fillStyle = Sh('#d8d6cc', front ? 0.85 : 0.3);
  ctx.fill();
  // thwarts
  box(-0.47, -1.2, 0.47, -1.29, 0.135, '#c9b594', '#94805e');
  box(-0.46, -0.62, 0.46, -0.71, 0.135, '#c9b594', '#94805e');
  // fish box (a cooler with a blue lid)
  box(-0.15, -0.82, 0.15, -1.06, 0.2, '#3a6f9e', '#e9ecea');
  {
    // the lid's rim and handle
    path([[-0.15, -0.82, 0.2], [0.15, -0.82, 0.2], [0.15, -1.06, 0.2], [-0.15, -1.06, 0.2]]);
    ctx.strokeStyle = rgba(L('#ffffff'), 0.5);
    ctx.lineWidth = Math.max(0.5, 0.008 * S);
    ctx.stroke();
    path([[-0.05, -0.94, 0.205], [0.05, -0.94, 0.205]], false);
    ctx.strokeStyle = L('#d8dde0');
    ctx.lineWidth = 0.016 * S;
    ctx.stroke();
  }
  // a bucket by the stern, a coil of rope and a float in the bow
  {
    const [X, Y] = P(-0.27, -0.33, hd + 0.1);
    const r = 0.068 * S;
    ctx.fillStyle = rgba(lit('#2a3048', pal.shade), 0.4);
    ctx.beginPath();
    ctx.ellipse(X - sunSide * 0.05 * S, Y + 0.05 * S, r * 1.05, r * 0.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = Sh('#2f62a8', 0.5);
    ctx.beginPath();
    ctx.moveTo(X - r, Y);
    ctx.lineTo(X - r * 0.82, Y + 0.07 * S);
    ctx.lineTo(X + r * 0.82, Y + 0.07 * S);
    ctx.lineTo(X + r, Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = L('#3f7ac4');
    ctx.beginPath();
    ctx.ellipse(X, Y, r, r * 0.66, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = Sh('#16305a', 0.6);
    ctx.beginPath();
    ctx.ellipse(X, Y + r * 0.06, r * 0.82, r * 0.52, 0, 0, TAU);
    ctx.fill();
    const [rx, ry] = P(0.17, -1.46, hd);
    ctx.strokeStyle = Sh('#d9cdb0', 0.25);
    ctx.lineWidth = 0.016 * S;
    for (const rr of [0.075, 0.052, 0.03]) {
      ctx.beginPath();
      ctx.ellipse(rx, ry, rr * S, rr * S * 0.66, 0, 0, TAU);
      ctx.stroke();
    }
    const [fx, fy] = P(-0.2, -1.5, hd + 0.05);
    const fg = ctx.createRadialGradient(fx + sunSide * 0.015 * S, fy - 0.02 * S, 0.004 * S, fx, fy, 0.055 * S);
    fg.addColorStop(0, L('#ffb066'));
    fg.addColorStop(1, Sh('#c8501e', 0.5));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 0.05 * S, 0.042 * S, 0, 0, TAU);
    ctx.fill();
  }
  // 竿：右舷と左舷
  const rod = (sgn, active) => {
    const hold = P(sgn * 0.46, -0.98, hg + 0.02);
    const dip = active ? 0.02 + 0.012 * Math.sin(t * 2.2 + sgn) : 0;
    const tip = P(sgn * 1.02, -1.12, 0.42 - dip);
    ctx.strokeStyle = L('#2a221c');
    ctx.lineWidth = Math.max(1, 1.9 * u);
    ctx.beginPath();
    ctx.moveTo(hold[0], hold[1]);
    ctx.quadraticCurveTo((hold[0] + tip[0]) / 2, (hold[1] + tip[1]) / 2 - 5 * u, tip[0], tip[1]);
    ctx.stroke();
    ctx.strokeStyle = rgba(L('#c8b8a0'), 0.55);
    ctx.lineWidth = Math.max(0.5, 0.6 * u);
    ctx.beginPath();
    ctx.moveTo(hold[0], hold[1] - 1 * u);
    ctx.quadraticCurveTo((hold[0] + tip[0]) / 2, (hold[1] + tip[1]) / 2 - 6 * u, tip[0], tip[1] - 0.6 * u);
    ctx.stroke();
    // reel
    ctx.fillStyle = L('#3a3e44');
    ctx.beginPath();
    ctx.arc(hold[0], hold[1] - 0.012 * S, 0.028 * S, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(L('#ffffff'), 0.5);
    ctx.beginPath();
    ctx.arc(hold[0] - sunSide * -0.008 * S, hold[1] - 0.02 * S, 0.01 * S, 0, TAU);
    ctx.fill();
    if (active) {
      const wy = P(sgn * 1.02, -1.12, 0)[1] + 0.1 * S;
      const wx = tip[0] + sgn * 4 * u;
      ctx.strokeStyle = rgba(pal.night ? '#aab4c8' : '#f4f4ee', 0.6);
      ctx.lineWidth = Math.max(0.5, 0.7 * u);
      ctx.beginPath();
      ctx.moveTo(tip[0], tip[1]);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      for (let k = 0; k < 2; k++) {
        const ph = (t * 0.5 + k * 0.5 + (sgn > 0 ? 0.2 : 0)) % 1;
        ctx.strokeStyle = rgba(pal.seaLight, 0.6 * (1 - ph));
        ctx.lineWidth = Math.max(0.5, 0.9 * u);
        ctx.beginPath();
        ctx.ellipse(wx, wy, (3 + ph * 14) * u, (1 + ph * 4) * u, 0, 0, TAU);
        ctx.stroke();
      }
    }
  };
  rod(1, true);
  rod(-1, true);
  // the gunwale's cap, brighter on the side the light reaches
  path(gun);
  ctx.strokeStyle = Sh('#f6f5ef', 0.35);
  ctx.lineWidth = 0.034 * S;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(sunSide > 0 ? 0 : -S, -3 * S, S, 4 * S);
  ctx.clip();
  path(gun);
  ctx.strokeStyle = rgba(L('#ffffff'), 0.9);
  ctx.lineWidth = 0.014 * S;
  ctx.stroke();
  ctx.restore();
  // 人：舵のそば。肩と腕、麦わら帽
  {
    const wx = 0.08;
    const wy = -0.36;
    const [X, Y0] = P(wx, wy, hd);
    ctx.fillStyle = rgba(lit('#2a3048', pal.shade), 0.45);
    ctx.beginPath();
    ctx.ellipse(X - sunSide * 0.1 * S, Y0, 0.17 * S, 0.075 * S, 0, 0, TAU);
    ctx.fill();
    const Y = Y0 - 0.09 * S;
    // arm to the tiller
    const [ax, ay] = P(0.02, -0.1, 0.2);
    ctx.strokeStyle = Sh('#28466a', 0.4);
    ctx.lineWidth = 0.062 * S;
    ctx.beginPath();
    ctx.moveTo(X + 0.08 * S, Y);
    ctx.lineTo(lerp(X, ax, 0.75), lerp(Y, ay, 0.75));
    ctx.stroke();
    const jg = ctx.createLinearGradient(X - 0.17 * S, 0, X + 0.17 * S, 0);
    jg.addColorStop(0, sunSide > 0 ? Sh('#28466a', 0.9) : L('#35608c'));
    jg.addColorStop(1, sunSide > 0 ? L('#35608c') : Sh('#28466a', 0.9));
    ctx.fillStyle = jg;
    ctx.beginPath();
    ctx.ellipse(X, Y, 0.165 * S, 0.1 * S, 0, 0, TAU);
    ctx.fill();
    // hat
    const hy = Y - 0.085 * S;
    const hgd = ctx.createRadialGradient(X + sunSide * 0.05 * S, hy - 0.03 * S, 0.01 * S, X, hy, 0.15 * S);
    hgd.addColorStop(0, L('#ead9a8'));
    hgd.addColorStop(1, Sh('#b89c5c', 0.5));
    ctx.fillStyle = hgd;
    ctx.beginPath();
    ctx.ellipse(X, hy, 0.138 * S, 0.1 * S, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = Sh('#d2bd84', 0.25);
    ctx.beginPath();
    ctx.ellipse(X, hy - 0.022 * S, 0.062 * S, 0.047 * S, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(lit('#4a3a20', pal.light), 0.55);
    ctx.lineWidth = Math.max(0.5, 0.012 * S);
    ctx.beginPath();
    ctx.ellipse(X, hy - 0.012 * S, 0.066 * S, 0.05 * S, 0, 0, TAU);
    ctx.stroke();
  }
  // outboard motor
  {
    const [X, Y] = P(0, 0.02, hg);
    ctx.fillStyle = L('#3a4046');
    ctx.fillRect(X - 0.035 * S, Y - 0.02 * S, 0.07 * S, 0.13 * S);
    const w = 0.19 * S;
    const h = 0.2 * S;
    const g = ctx.createLinearGradient(X - w / 2, 0, X + w / 2, 0);
    const c0 = '#22282e';
    g.addColorStop(0, sunSide > 0 ? Sh(c0, 0.8) : L('#59636c'));
    g.addColorStop(0.5, L(c0));
    g.addColorStop(1, sunSide > 0 ? L('#59636c') : Sh(c0, 0.8));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(X - w / 2, Y - h * 0.62, w, h, 0.04 * S);
    ctx.fill();
    ctx.fillStyle = rgba(L('#ffffff'), front ? 0.12 : 0.32);
    ctx.beginPath();
    ctx.roundRect(X - w * 0.42, Y - h * 0.58, w * 0.84, h * 0.2, 0.03 * S);
    ctx.fill();
    ctx.fillStyle = L('#b8402e');
    ctx.fillRect(X - w / 2, Y - h * 0.18, w, h * 0.1);
  }
  // 灯りの柱と灯り
  {
    const [x0, y0] = P(0, -1.36, hd);
    const [x1, y1] = P(0, -1.36, 0.5);
    ctx.strokeStyle = L('#8a8f96');
    ctx.lineWidth = Math.max(1, 1.8 * u);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.fillStyle = pal.night ? '#fff3c8' : L('#e8e4d4');
    ctx.beginPath();
    ctx.arc(x1, y1, 0.03 * S, 0, TAU);
    ctx.fill();
    if (pal.night) {
      ctx.globalCompositeOperation = 'lighter';
      const R = 1.25 * S;
      const g = ctx.createRadialGradient(x1, y1, 0, x1, y1, R);
      g.addColorStop(0, 'rgba(255,226,150,0.5)');
      g.addColorStop(0.08, 'rgba(255,220,140,0.2)');
      g.addColorStop(0.35, 'rgba(255,214,130,0.08)');
      g.addColorStop(1, 'rgba(255,214,130,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x1 - R, y1 - R, R * 2, R * 2);
      for (const [xx, hex] of [[-0.46, '#ff5a4a'], [0.46, '#5aff8a']]) {
        const [X, Y] = P(xx, -1.3, hg + 0.03);
        const gg = ctx.createRadialGradient(X, Y, 0, X, Y, 7 * u);
        gg.addColorStop(0, rgba(hex, 0.95));
        gg.addColorStop(1, rgba(hex, 0));
        ctx.fillStyle = gg;
        ctx.fillRect(X - 7 * u, Y - 7 * u, 14 * u, 14 * u);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  // the light catches the edge on the sun's side (low sun ahead)
  if (front && sc.body.alt < 0.35 && !look.overcast) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-S, -3 * S, 2 * S, 3 * S - 0.3 * S * FORE);
    ctx.clip();
    path(gun);
    ctx.strokeStyle = rgba(pal.glow, pal.night ? 0.3 : 0.6);
    ctx.lineWidth = 0.012 * S;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  void opts;
}

// ---------------------------------------------------------------- over the whole picture
let grainTile = null;
function post(ctx, bg, look) {
  const { view, pal, bp, sc } = bg;
  const { W, H } = view;
  // the sun's flare over everything
  if (look.flare && sc.isSun && bp.y > -H * 0.3 && !look.overcast) {
    ctx.globalCompositeOperation = 'screen';
    const R = H * 0.9;
    const g = ctx.createRadialGradient(bp.x, bp.y, 0, bp.x, bp.y, R);
    g.addColorStop(0, rgba(pal.glow, 0.5 * look.flare));
    g.addColorStop(0.3, rgba(pal.glow, 0.16 * look.flare));
    g.addColorStop(1, rgba(pal.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const [op, col, a] of look.grade) {
    ctx.globalCompositeOperation = op;
    ctx.fillStyle = rgba(col, a);
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-over';
  if (look.vignette > 0.01) {
    const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.35, W / 2, H * 0.48, Math.hypot(W, H) * 0.56);
    g.addColorStop(0, 'rgba(0,0,10,0)');
    g.addColorStop(1, `rgba(0,0,10,${look.vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  if (look.grain > 0.01) {
    if (!grainTile) {
      const N = 160;
      const c = canvasOf(N, N);
      const x = c.getContext('2d');
      const img = x.createImageData(N, N);
      for (let i = 0; i < N * N; i++) {
        const v = 128 + (h1(i * 3 + 7) + h1(i * 5 + 99991) + h1(i * 7 + 31337) - 1.5) * 70;
        img.data[i * 4] = v;
        img.data[i * 4 + 1] = v;
        img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      grainTile = c;
    }
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = Math.min(1, look.grain * 1.3);
    ctx.fillStyle = ctx.createPattern(grainTile, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------------------------------------------------------------- a stand-in instrument window, to judge how the picture sits beside the instruments
let panelCache = null;
function panel(W, H) {
  const key = `${W}x${H}`;
  if (panelCache && panelCache.key === key) return panelCache.c;
  const c = canvasOf(W, H);
  const x = c.getContext('2d');
  const u = H / 540;
  const px = W * 0.735;
  const py = H * 0.06;
  const pw = W * 0.245;
  const ph = H * 0.88;
  x.fillStyle = 'rgba(12,22,32,0.94)';
  x.strokeStyle = '#33485c';
  x.lineWidth = 1.5 * u;
  x.beginPath();
  x.roundRect(px, py, pw, ph, 8 * u);
  x.fill();
  x.stroke();
  x.fillStyle = '#9fb4c4';
  x.font = `${12 * u}px sans-serif`;
  x.fillText('魚探（見本）', px + 10 * u, py + 19 * u);
  const sx = px + 8 * u;
  const sy = py + 28 * u;
  const sw = pw - 16 * u;
  const sh = ph - 36 * u;
  x.fillStyle = '#04102a';
  x.fillRect(sx, sy, sw, sh);
  x.save();
  x.beginPath();
  x.rect(sx, sy, sw, sh);
  x.clip();
  const cols = ['#701410', '#d8281c', '#f08a1c', '#f0e02c', '#48c040', '#28a0c8', '#2050b0'];
  const bw = 2 * u;
  for (let i = 0; i < sw / bw; i++) {
    const bx = sx + i * bw;
    const by = sy + sh * (0.74 + 0.03 * Math.sin(i * 0.11) + 0.012 * Math.sin(i * 0.5));
    cols.forEach((cc, k) => {
      x.fillStyle = cc;
      x.fillRect(bx, by + k * 5 * u, bw, 5 * u + 1);
    });
    for (let k = 0; k < 3; k++) {
      if (h2(i, 90 + k) > 0.93) {
        x.fillStyle = '#2050b0';
        x.fillRect(bx, sy + h2(i, 95 + k) * sh * 0.7, bw, 2 * u);
      }
    }
  }
  for (const [fx, fy, fr] of [[0.38, 0.5, 0.2], [0.7, 0.32, 0.11]]) {
    const g = x.createRadialGradient(sx + sw * fx, sy + sh * fy, 0, sx + sw * fx, sy + sh * fy, sw * fr);
    g.addColorStop(0, '#d8281c');
    g.addColorStop(0.35, '#f0e02c');
    g.addColorStop(0.6, '#48c040');
    g.addColorStop(0.85, '#2050b0');
    g.addColorStop(1, 'rgba(32,80,176,0)');
    x.fillStyle = g;
    x.save();
    x.translate(sx + sw * fx, sy + sh * fy);
    x.scale(1, 0.45);
    x.translate(-(sx + sw * fx), -(sy + sh * fy));
    x.fillRect(sx, sy - sh, sw, sh * 3);
    x.restore();
  }
  x.restore();
  x.fillStyle = '#e8f0f4';
  x.font = `bold ${20 * u}px sans-serif`;
  x.fillText('36.0m', sx + 8 * u, sy + sh - 10 * u);
  x.font = `${10 * u}px sans-serif`;
  for (let k = 1; k <= 4; k++) x.fillText(`－${k * 10}`, sx + sw - 26 * u, sy + (sh * 0.74 * k) / 4.2);
  panelCache = { key, c };
  return c;
}

// ---------------------------------------------------------------- one frame
function draw(ctx, W, H, id, time, t, opts = {}) {
  const look = lookOf(id);
  const first = !bgCache.has(`${look.id}:${time}:${W}x${H}`);
  const bg = background(look, time, W, H);
  if (first) {
    // the land goes onto the kept picture once
    drawLand(bg.c.getContext('2d'), bg, look);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  const sk = opts.skip || '';
  if (!sk.includes('sea')) drawSea(ctx, bg, sk ? { ...look, whitecap: sk.includes('cap') ? 0 : look.whitecap, glit: sk.includes('glint') ? 0 : look.glit, dayGlint: sk.includes('glint') ? 0 : look.dayGlint } : look, t);
  // the sky and the land lie over the sea's top edge
  ctx.drawImage(bg.c, 0, 0, W, Math.ceil(bg.view.hz) + 1, 0, 0, W, Math.ceil(bg.view.hz) + 1);
  // land that reaches below the horizon (its shore is nearer than the horizon)
  ctx.save();
  ctx.beginPath();
  for (const run of bg.runs) {
    const p = run.pts;
    p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.yt) : ctx.moveTo(q.x, q.yt)));
    for (let i = p.length - 1; i >= 0; i--) ctx.lineTo(p[i].x, p[i].ys + 0.5);
    ctx.closePath();
  }
  ctx.clip();
  ctx.drawImage(bg.c, 0, 0);
  ctx.restore();
  drawShoreLights(ctx, bg, look, t);
  drawBirds(ctx, bg, t);
  if (!sk.includes('boat')) drawBoat(ctx, bg, look, t, opts);
  if (!sk.includes('post')) post(ctx, bg, look);
  if (opts.panel) ctx.drawImage(panel(W, H), 0, 0);
}

export const Real = {
  draw,
  LIST: LOOKS.map((l) => ({ id: l.id, no: l.id, name: l.name, group: l.group, note: l.note })),
  TIMES: ['morning', 'day', 'evening', 'night'],
};
if (typeof window !== 'undefined') window.Real = Real;
