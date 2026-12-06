// 景色（2.5D・リアル調）の「1度だけ作って取っておく絵」（PLAN_R18）：雲の全周の絵、波の模様、木立ちのむら、泡。
// どれもハッシュのノイズから計算する（シミュレーションの乱数は使わない）。色は付けずに「形と明るさ」だけを作り、
// 時刻や天気で色が変わったら、重ね描きで色を付け直す（計算し直さない）。
import { TAU, h1, h2, clamp, lerp, rgb, rgba } from './scenery.js';

export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// ---------------------------------------------------------------- noise
export function vn(x, y, s) {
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
export function vnp(x, y, s, px, py) {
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
export function fbm(x, y, s, oct) {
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

// ---------------------------------------------------------------- clouds: which layers stand in the sky
const CUMULUS = { type: 'cumulus', base: 0.012, top: 0.105, envF: 2.3, f: 15, thr0: 0.4, thr1: 0.66, alpha: 0.97, baseShade: 0.62, seed: 3 };
const CIRRUS = { type: 'plane', kind: 'cirrus', f: 1.0, thr: 0.5, alpha: 0.4, dir: 0.5, seed: 21, fadeLow: 0.07 };
const LAYERS = {
  // 晴れ：季節ごとの雲
  fine: {
    '': [{ ...CIRRUS, alpha: 0.32 }, CUMULUS],
    spring: [{ type: 'plane', kind: 'strato', f: 0.5, thr: 0.42, alpha: 0.4, seed: 8, fadeLow: 0.05, darkCore: 0.15 }, { ...CUMULUS, top: 0.06, thr0: 0.47, thr1: 0.72, alpha: 0.8, seed: 6 }],
    summer: [{ ...CIRRUS, alpha: 0.22, seed: 23 }, { ...CUMULUS, top: 0.2, envF: 1.3, f: 10, thr0: 0.33, thr1: 0.5, baseShade: 0.5, seed: 9, tower: 1 }],
    autumn: [{ ...CIRRUS, alpha: 0.3, thr: 0.54 }, { type: 'plane', kind: 'alto', f: 1.25, thr: 0.36, alpha: 0.9, seed: 5, fadeLow: 0.05 }],
    winter: [{ type: 'plane', kind: 'strato', f: 1.5, thr: 0.54, alpha: 0.95, seed: 31, fadeLow: 0.03, darkCore: 0.6 }, { ...CUMULUS, top: 0.05, thr0: 0.5, thr1: 0.7, baseShade: 0.5, seed: 12 }],
  },
  // くもり：厚い雲が空をおおう。切れ目が少しある
  cloudy: [{ type: 'plane', kind: 'strato', f: 0.42, thr: 0.36, alpha: 1, seed: 12, fadeLow: 0.02, darkCore: 1 }, { ...CUMULUS, top: 0.06, thr0: 0.4, thr1: 0.6, baseShade: 0.4, seed: 4 }],
  // 時化：低く暗い雲がちぎれて流れる
  rough: [{ type: 'plane', kind: 'strato', f: 0.5, thr: 0.3, alpha: 1, seed: 17, fadeLow: 0.015, darkCore: 1.25 }, { ...CUMULUS, top: 0.09, envF: 3.1, f: 12, thr0: 0.36, thr1: 0.56, baseShade: 0.3, seed: 15 }],
  // 霧：雲は見えない（白いベールだけ）
  fog: [{ type: 'plane', kind: 'strato', f: 0.5, thr: 0.4, alpha: 0.3, seed: 8, fadeLow: 0.08, darkCore: 0.1 }],
};
/** The cloud layers for a season and a weather, and a key that names them. */
export function cloudLayers(season, weather) {
  if (weather === 'cloudy' || weather === 'rough' || weather === 'fog') return { key: weather, layers: LAYERS[weather] };
  const s = LAYERS.fine[season] ? season : '';
  return { key: `fine:${s}`, layers: LAYERS.fine[s] };
}

// one point of a layer: out = [density, light 0..1, how thin 0..1]
function cumulusAt(az, e, L, out) {
  const env = vn(az * L.envF + L.seed * 3.7, 0.5, L.seed);
  const gap = L.tower ? smooth(0.35, 0.62, vn(az * 1.9 + 40, 2.5, L.seed + 1)) : 1;
  const top = L.base + (L.top - L.base) * (L.tower ? 0.22 + 0.78 * gap * (0.7 + 0.3 * env) : 0.25 + 0.75 * env * env * (3 - 2 * env));
  const hf = (e - L.base) / (top - L.base);
  if (hf < -0.2 || hf > 1.2) {
    out[0] = 0;
    return;
  }
  const f = L.f;
  const u = az * f;
  const w = e * f * 1.25;
  const wx = (vn(u * 0.6 + 9, w * 0.6, L.seed + 5) - 0.5) * 0.9;
  const wy = (vn(u * 0.6, w * 0.6 + 7, L.seed + 6) - 0.5) * 0.6;
  const n = fbm(u + wx, w + wy, L.seed, 5);
  const thr = lerp(L.thr0, L.thr1, clamp(hf, 0, 1));
  const dens = smooth(0, L.edge || 0.09, n - thr) * smooth(-0.14, 0.05, hf) * (1 - smooth(0.78, 1.15, hf));
  if (dens <= 0.004) {
    out[0] = 0;
    return;
  }
  // light from above: brighter where the cloud is thicker than it is a little higher up
  const nl = fbm(u + wx, w + wy + 0.5, L.seed, 4);
  let lt = clamp(0.56 + (n - nl) * 3.6, 0, 1);
  lt *= lerp(L.baseShade, 1, smooth(0, 0.6, hf));
  out[0] = dens * L.alpha;
  out[1] = lt;
  out[2] = 1 - smooth(0, 0.2, n - thr);
}
function planeAt(az, e, L, out) {
  const fade = smooth(0, L.fadeLow || 0.05, e);
  if (fade <= 0) {
    out[0] = 0;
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
    // うろこ雲：小さな雲が列になって並ぶ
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
    n = rows * 0.55 + vn(X * L.f * 3.7 + 4, Y * L.f * 3.7, L.seed + 1) * 0.45;
    thr = 0.42;
    dens = smooth(0.4, 0.6, n) * smooth(L.thr, L.thr + 0.2, patch);
  } else {
    n = fbm(X * L.f, Y * L.f, L.seed, 5);
    dens = smooth(thr, thr + 0.14, n);
  }
  if (dens <= 0.004) {
    out[0] = 0;
    return;
  }
  const core = smooth(0, 0.28, n - thr);
  out[0] = dens * L.alpha * fade;
  out[1] = clamp(1 - core * (L.darkCore == null ? 0.45 : L.darkCore), 0, 1);
  out[2] = 1 - core;
}

const SEAM = 0.6; // the last part of the circle before north-by-south (az = π) is blended into its start
const tmpA = [0, 0, 0];
const tmpB = [0, 0, 0];
function layerAt(az, e, L, out) {
  if (L.type !== 'cumulus') {
    planeAt(az, e, L, out);
    return;
  }
  cumulusAt(az, e, L, out);
  if (az > Math.PI - SEAM) {
    const w = (az - (Math.PI - SEAM)) / SEAM;
    cumulusAt(az - TAU, e, L, tmpB);
    const d0 = out[0] * (1 - w);
    const d1 = tmpB[0] * w;
    const d = d0 + d1;
    if (d > 0) {
      out[1] = (out[1] * d0 + tmpB[1] * d1) / d;
      out[2] = (out[2] * d0 + tmpB[2] * d1) / d;
    }
    out[0] = d;
  }
}

const CHUNK = 8;
/**
 * The clouds all round the horizon, kept as three pictures of the same size (how dense, how lit, how thin) and one coloured
 * picture made from them. It is worked out a few columns at a time: what the view needs now at once, the rest a little every frame.
 */
export function createSky() {
  let key = '';
  let PW = 0;
  let PH = 0;
  let cs = 2;
  let ppr = 1;
  let layers = [];
  let dens = null;
  let lite = null;
  let thin = null;
  let col = null; // the coloured picture
  let scratch = null;
  let done = null; // per chunk
  let left = 0;
  let chunkImg = null;
  let dirty = true;
  let colKey = '';
  let next = 0;

  function setup(view, lay) {
    const k = `${view.W}x${view.H}:${Math.ceil(view.hz / 16)}:${lay.key}`;
    if (k === key) return;
    key = k;
    layers = lay.layers;
    ppr = view.ppr;
    cs = clamp(view.H / 360, 1.25, 3);
    PW = Math.ceil((TAU * ppr) / cs / CHUNK) * CHUNK;
    PH = Math.ceil((Math.ceil(view.hz / 16) * 16) / cs) + 1;
    dens = canvasOf(PW, PH);
    lite = canvasOf(PW, PH);
    thin = canvasOf(PW, PH);
    col = canvasOf(PW, PH);
    scratch = canvasOf(PW, PH);
    done = new Uint8Array(PW / CHUNK);
    left = done.length;
    chunkImg = [0, 1, 2].map(() => dens.getContext('2d').createImageData(CHUNK, PH));
    for (const im of chunkImg) im.data.fill(255);
    dirty = true;
    colKey = '';
  }
  const azOf = (c) => -Math.PI + ((c + 0.5) * TAU) / PW;
  function compute(ci) {
    if (done[ci]) return;
    done[ci] = 1;
    left--;
    const [dI, lI, tI] = chunkImg;
    const eStep = cs / ppr;
    for (let x = 0; x < CHUNK; x++) {
      const az = azOf(ci * CHUNK + x);
      for (let y = 0; y < PH; y++) {
        const e = (PH - y - 0.5) * eStep;
        let a = 0;
        let lt = 0;
        let th = 0;
        for (const L of layers) {
          layerAt(az, e, L, tmpA);
          const la = tmpA[0];
          if (la <= 0) continue;
          const na = la + a * (1 - la);
          lt = (tmpA[1] * la + lt * a * (1 - la)) / na;
          th = (tmpA[2] * la + th * a * (1 - la)) / na;
          a = na;
        }
        const o = (y * CHUNK + x) * 4 + 3;
        dI.data[o] = a * 255;
        lI.data[o] = lt * 255;
        tI.data[o] = th * 255;
      }
    }
    dens.getContext('2d').putImageData(dI, ci * CHUNK, 0);
    lite.getContext('2d').putImageData(lI, ci * CHUNK, 0);
    thin.getContext('2d').putImageData(tI, ci * CHUNK, 0);
    dirty = true;
  }
  /** Column (may be a fraction, may lie outside 0..PW) of a bearing. */
  const colOf = (az) => ((az + Math.PI) / TAU) * PW;

  /**
   * Make sure the part of the sky from bearing az0 to az1 is worked out, then spend up to `budget` ms on the rest.
   * Returns true when the coloured picture needs making again.
   */
  function ensure(view, lay, az0, az1, budget) {
    setup(view, lay);
    const n = done.length;
    const c0 = Math.floor(colOf(az0) / CHUNK) - 1;
    const c1 = Math.ceil(colOf(az1) / CHUNK) + 1;
    for (let c = c0; c <= c1; c++) compute(((c % n) + n) % n);
    if (left > 0 && budget > 0) {
      const t0 = performance.now();
      // outward from the view, both ways
      let guard = n;
      while (left > 0 && guard-- > 0 && performance.now() - t0 < budget) {
        const side = next & 1 ? c1 + 1 + (next >> 1) : c0 - 1 - (next >> 1);
        next++;
        compute(((side % n) + n) % n);
      }
      if (left === 0) next = 0;
    }
    return dirty;
  }

  /**
   * Colour the clouds. p: the palette. body: { az, alt, isSun, show } or null (the sun or the moon, for the silver lining).
   * The work is done only when the colours, the body's place or the clouds themselves have changed.
   */
  function colour(p, body, driftAz) {
    const bc = body ? ((Math.round(colOf(body.az - driftAz)) % PW) + PW) % PW : -1;
    const br = body ? Math.round(PH - (body.alt * ppr) / cs) : -1;
    const k = `${p.id}:${bc}:${br}:${body ? body.isSun : ''}`;
    if (!dirty && k === colKey) return;
    dirty = false;
    colKey = k;
    const x = col.getContext('2d');
    const s = scratch.getContext('2d');
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.clearRect(0, 0, PW, PH);
    // the shaded colour, as dense as the cloud
    x.fillStyle = p.cloudSh;
    x.fillRect(0, 0, PW, PH);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(dens, 0, 0);
    // the lit colour over it, as strong as the light
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, PW, PH);
    s.fillStyle = p.cloudLit;
    s.fillRect(0, 0, PW, PH);
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(lite, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.drawImage(scratch, 0, 0);
    // the air near the horizon
    const g = x.createLinearGradient(0, PH, 0, PH - (0.14 * ppr) / cs);
    for (const [e, st] of [[0, 0], [0.01, 0.07], [0.03, 0.21], [0.06, 0.43], [0.14, 1]]) g.addColorStop(st, rgba(p.haze, p.hazeK * Math.exp(-e / 0.032)));
    x.fillStyle = g;
    x.fillRect(0, 0, PW, PH);
    // near the sun or the moon: the thick parts go dark, the thin parts and the rims shine
    if (body && body.show > 0.05 && br > -PH) {
      const R = Math.round((0.55 * ppr) / cs);
      for (const cc of [bc, bc - PW, bc + PW]) {
        if (cc + R < 0 || cc - R > PW) continue;
        const kS = (body.isSun ? 1 : 0.55) * body.show;
        let rg = x.createRadialGradient(cc, br, 0, cc, br, R);
        rg.addColorStop(0, rgba(p.cloudSh, 0.6 * kS));
        rg.addColorStop(0.5, rgba(p.cloudSh, 0.3 * kS));
        rg.addColorStop(1, rgba(p.cloudSh, 0));
        x.globalCompositeOperation = 'source-atop';
        x.fillStyle = rg;
        x.fillRect(cc - R, 0, R * 2, PH);
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, PW, PH);
        rg = s.createRadialGradient(cc, br, 0, cc, br, R);
        rg.addColorStop(0, rgba(p.sunC, 0.95 * kS));
        rg.addColorStop(0.35, rgba(p.glow, 0.6 * kS));
        rg.addColorStop(1, rgba(p.glow, 0));
        s.fillStyle = rg;
        s.fillRect(cc - R, 0, R * 2, PH);
        s.globalCompositeOperation = 'destination-in';
        s.drawImage(thin, 0, 0);
        x.drawImage(scratch, 0, 0);
        // the disc itself shines through
        x.globalCompositeOperation = 'destination-out';
        const r2 = Math.max(3, Math.round((0.07 * ppr) / cs));
        rg = x.createRadialGradient(cc, br, 0, cc, br, r2);
        rg.addColorStop(0, `rgba(0,0,0,${0.8 * body.show})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = rg;
        x.fillRect(cc - r2, br - r2, r2 * 2, r2 * 2);
      }
    }
    x.globalCompositeOperation = 'source-over';
  }

  /** Draw the clouds of the view onto ctx: the bearing at the view's centre is `heading`; the sky has turned by driftAz. */
  function draw(ctx, view, heading, driftAz, alpha) {
    if (!col || alpha <= 0.01) return;
    const pxPerCol = (TAU * view.ppr) / PW;
    const c0 = colOf(heading - driftAz) - view.cx / pxPerCol;
    const cols = view.W / pxPerCol;
    const y0 = view.hz - PH * cs;
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    let a = ((c0 % PW) + PW) % PW;
    let dx = 0;
    let rest = cols;
    for (let i = 0; i < 3 && rest > 0.01; i++) {
      const take = Math.min(rest, PW - a);
      ctx.drawImage(col, a, 0, take, PH, dx, y0, take * pxPerCol, PH * cs);
      dx += take * pxPerCol;
      rest -= take;
      a = 0;
    }
    ctx.globalAlpha = 1;
  }

  return { ensure, colour, draw, info: () => ({ PW, PH, left, cs }) };
}

// ---------------------------------------------------------------- the sea: the slope of a field of waves, as masks
export const T = 256;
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
const maskCache = new Map();
/** White pictures whose alpha is: the dark faces, the light backs, the sharpest backs (sparkle), the backs for the sun's road. */
function seaMasks(kind) {
  let m = maskCache.get(kind);
  if (m) return m;
  const s = seaField(kind);
  const make = (fn) => {
    const c = canvasOf(T, T);
    const x = c.getContext('2d');
    const img = x.createImageData(T, T);
    img.data.fill(255);
    for (let i = 0; i < T * T; i++) img.data[i * 4 + 3] = 255 * clamp(fn(s[i]), 0, 1);
    x.putImageData(img, 0, 0);
    return c;
  };
  m = {
    dark: make((n) => (n > 0 ? Math.min(1, n * 0.5) : 0)),
    light: make((n) => (n < 0 ? Math.pow(Math.min(1, -n * 0.55), 1.5) : 0)),
    spark: make((n) => smooth(1.5, 2.6, -n)),
    backs: make((n) => Math.min(1, Math.pow(Math.max(0, -n * 0.62 + 0.12), 1.25) + smooth(1.0, 2.1, -n))),
  };
  maskCache.set(kind, m);
  return m;
}
let foamMasks = null;
/** White patches that lie along the waves: 3 amounts (few, some, many). */
function foamMask(level) {
  if (!foamMasks) {
    foamMasks = [0.0, 0.5, 1].map((a1) => {
      const c = canvasOf(T, T);
      const x = c.getContext('2d');
      const img = x.createImageData(T, T);
      img.data.fill(255);
      for (let y = 0; y < T; y++) {
        for (let xx = 0; xx < T; xx++) {
          let v = 0;
          let amp = 0.5;
          let n = 0;
          for (let o = 0; o < 4; o++) {
            const fx = 8 << o;
            const fy = 28 << o;
            v += amp * vnp((xx * fx) / T, (y * fy) / T, 70 + o, fx, fy);
            n += amp;
            amp *= 0.55;
          }
          v /= n;
          // a crest breaks into streaks and lace, it is not one white sheet
          const lace = 0.6 * vnp((xx * 40) / T, (y * 96) / T, 91, 40, 96) + 0.4 * vnp((xx * 96) / T, (y * 192) / T, 92, 96, 192);
          img.data[(y * T + xx) * 4 + 3] = 255 * smooth(0.725 - a1 * 0.07, 0.81 - a1 * 0.07, v) * (0.35 + 0.65 * smooth(0.32, 0.62, lace));
        }
      }
      x.putImageData(img, 0, 0);
      return c;
    });
  }
  return foamMasks[clamp(Math.round(level * 2), 0, 2)];
}
let tintScratch = null;
const tileCache = new Map();
/**
 * A pattern made of masks, each in its colour and strength: parts = [[mask name, colour, alpha], ...] with the names
 * 'dark' | 'light' | 'spark' | 'backs' | 'foam0' | 'foam1' | 'foam2'. Kept by what it is made of.
 */
export function seaTile(ctx, kind, parts) {
  const key = kind + '|' + parts.map((q) => q.join(',')).join('|');
  let t = tileCache.get(key);
  if (t) return t;
  if (!tintScratch) tintScratch = canvasOf(T, T);
  const c = canvasOf(T, T);
  const x = c.getContext('2d');
  const s = tintScratch.getContext('2d');
  const masks = seaMasks(kind);
  for (const [name, colour, alpha] of parts) {
    if (alpha <= 0.003) continue;
    const mask = name.startsWith('foam') ? foamMask(+name.slice(4) / 2) : masks[name];
    s.globalCompositeOperation = 'source-over';
    s.fillStyle = colour;
    s.fillRect(0, 0, T, T);
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(mask, 0, 0);
    x.globalAlpha = Math.min(1, alpha);
    x.drawImage(tintScratch, 0, 0);
  }
  t = { c, pat: ctx.createPattern(c, 'repeat') };
  if (tileCache.size > 40) tileCache.clear();
  tileCache.set(key, t);
  return t;
}

// ---------------------------------------------------------------- land: the mottle of trees on a hillside
const landTiles = new Map();
/** Dark gaps and lit crowns; `accent` (or null) colours a part `accentK` of the crowns (blossom, autumn leaves, bare trees). */
export function landTile(ctx, dark, lit, accent, accentK) {
  const key = `${dark}:${lit}:${accent}:${accentK}`;
  let t = landTiles.get(key);
  if (t) return t;
  const N = 128;
  const c = canvasOf(N, N);
  const x = c.getContext('2d');
  const img = x.createImageData(N, N);
  const dk = rgb(dark);
  const lt = rgb(lit);
  const ac = accent ? rgb(accent) : lt;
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
      let c2 = v > 0.5 ? lt : dk;
      if (v > 0.5 && accent) {
        // patches of the other colour, in clumps
        const clump = vnp((xx * 5) / N + 0.3, (y * 5) / N, 61, 5, 5) * 0.6 + vnp((xx * 19) / N, (y * 19) / N + 0.7, 62, 19, 19) * 0.4;
        if (clump > 1 - accentK * 1.9) c2 = ac;
      }
      img.data[o4] = c2[0];
      img.data[o4 + 1] = c2[1];
      img.data[o4 + 2] = c2[2];
      img.data[o4 + 3] = 255 * (v > 0.5 ? smooth(0.52, 0.72, v) * (c2 === ac && accent ? 0.75 : 0.5) : smooth(0.48, 0.3, v) * 0.6);
    }
  }
  x.putImageData(img, 0, 0);
  t = { c, pat: ctx.createPattern(c, 'repeat') };
  if (landTiles.size > 24) landTiles.clear();
  landTiles.set(key, t);
  return t;
}

// ---------------------------------------------------------------- foam: soft white puffs with ragged edges
let puffs = null;
export function foamPuffs() {
  if (puffs) return puffs;
  const N = 64;
  puffs = [0, 1, 2].map((v) => {
    const c = canvasOf(N, N);
    const x = c.getContext('2d');
    const img = x.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      for (let xx = 0; xx < N; xx++) {
        const dx = (xx - N / 2) / (N / 2);
        const dy = (y - N / 2) / (N / 2);
        const r = Math.hypot(dx, dy);
        const n = fbm(xx * 0.12 + v * 20, y * 0.12, 90 + v, 4);
        const o = (y * N + xx) * 4;
        img.data[o] = 255;
        img.data[o + 1] = 255;
        img.data[o + 2] = 255;
        img.data[o + 3] = 255 * smooth(0.0, 0.55, 1 - r - (0.62 - n) * 0.9);
      }
    }
    x.putImageData(img, 0, 0);
    return c;
  });
  return puffs;
}
/** A puff tinted (for foam that is not white: at night, in the evening light). Kept per colour. */
const tintedPuffs = new Map();
export function foamPuffsIn(colour) {
  let t = tintedPuffs.get(colour);
  if (t) return t;
  t = foamPuffs().map((src) => {
    const c = canvasOf(src.width, src.height);
    const x = c.getContext('2d');
    x.fillStyle = colour;
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(src, 0, 0);
    return c;
  });
  if (tintedPuffs.size > 12) tintedPuffs.clear();
  tintedPuffs.set(colour, t);
  return t;
}

/** Fine grain for fog and spray: a small tile of soft specks. */
let speckTile = null;
export function specks(ctx) {
  if (speckTile) return speckTile;
  const N = 128;
  const c = canvasOf(N, N);
  const x = c.getContext('2d');
  const img = x.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = fbm((i % N) * 0.09, ((i / N) | 0) * 0.09, 33, 3);
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = 255 * smooth(0.35, 0.8, v);
  }
  x.putImageData(img, 0, 0);
  speckTile = { c, pat: ctx.createPattern(c, 'repeat') };
  return speckTile;
}
