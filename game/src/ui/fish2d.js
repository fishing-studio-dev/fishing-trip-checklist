// Fish as they lie on the deck or hang from the line: a side view, drawn small but told apart by shape and colour (PLAN_R18 段4, C400).
// Canvas 2D only. Nothing here reads the simulation; the scene gives a species id and a weight.

import { TAU, clamp, lerp, mixHex, rgba, lit, h2 } from './scenery.js';

/**
 * How each species looks. form: 'fish' | 'squid'.
 * k: length in cm = k × cbrt(kg). d: body depth / length. head: 0 pointed … 1 blunt. tail: 'fork' | 'moon' | 'round' | 'cut'.
 * back / side / belly: colours along the body from the top. fin: fin colour. dorsal: 'short' | 'spiny' | 'long' | 'two'.
 * mark: [kind, colour, strength] — 'spots' | 'dots' | 'bars' | 'stripe' | 'waves' | 'lines' | 'mottle' | 'slant'.
 */
export const FISH_LOOK = {
  aji: { k: 43, d: 0.26, head: 0.35, tail: 'fork', back: '#5f7a6a', side: '#c9d2c4', belly: '#f1f1ea', fin: '#c8b860', dorsal: 'two', mark: ['stripe', '#d8c860', 0.5], tailC: '#cdb84e' },
  iwashi: { k: 47, d: 0.19, head: 0.3, tail: 'fork', back: '#2f5f78', side: '#c4d0d6', belly: '#f2f4f4', fin: '#8aa0aa', dorsal: 'short', mark: ['dots', '#22384a', 0.8] },
  masaba: { k: 44, d: 0.22, head: 0.3, tail: 'fork', back: '#2c6a72', side: '#bfd0cc', belly: '#f0f2ee', fin: '#7c9698', dorsal: 'two', mark: ['waves', '#143a44', 0.85] },
  isaki: { k: 41, d: 0.3, head: 0.4, tail: 'fork', back: '#6a6a4a', side: '#a8a684', belly: '#deddc8', fin: '#7a7858', dorsal: 'spiny', mark: ['lines', '#4a4830', 0.5] },
  sawara: { k: 62, d: 0.15, head: 0.2, tail: 'moon', back: '#4a6a82', side: '#c2ccd4', belly: '#f2f4f4', fin: '#5a6e80', dorsal: 'two', mark: ['spots', '#3a5068', 0.7] },
  buri: { k: 46, d: 0.24, head: 0.35, tail: 'moon', back: '#3d6a66', side: '#c8d0cc', belly: '#f2f2ec', fin: '#b0a04c', dorsal: 'two', mark: ['stripe', '#d6c452', 0.75], tailC: '#b8a644' },
  hiramasa: { k: 49, d: 0.21, head: 0.3, tail: 'moon', back: '#356a74', side: '#ccd4d2', belly: '#f4f4ee', fin: '#c2ae3e', dorsal: 'two', mark: ['stripe', '#e8d038', 1], tailC: '#d2ba36' },
  kanpachi: { k: 43, d: 0.29, head: 0.45, tail: 'moon', back: '#7a6258', side: '#c8b8a8', belly: '#efe8de', fin: '#6a5a50', dorsal: 'two', mark: ['slant', '#4a3a34', 0.6] },
  yokowa: { k: 39, d: 0.3, head: 0.35, tail: 'moon', back: '#1c3250', side: '#aab6c2', belly: '#eceff0', fin: '#34465c', dorsal: 'two', mark: ['dots', '#d8c040', 0.6, 'finlets'] },
  shiira: { k: 66, d: 0.2, head: 1, tail: 'fork', back: '#2f7f6a', side: '#c8c456', belly: '#e8e29a', fin: '#2a6a8a', dorsal: 'long', mark: ['dots', '#2a6aa8', 0.7], taper: 1 },
  madai: { k: 37, d: 0.4, head: 0.6, tail: 'fork', back: '#c8584e', side: '#e89a8c', belly: '#f6e2da', fin: '#d0604e', dorsal: 'spiny', mark: ['dots', '#4a9ad8', 0.75] },
  akaamadai: { k: 40, d: 0.28, head: 1, tail: 'cut', back: '#d8746a', side: '#f0aea0', belly: '#f8e6de', fin: '#e0907a', dorsal: 'long', mark: ['lines', '#e8d060', 0.5], tailC: '#e6c060' },
  shiroamadai: { k: 40, d: 0.28, head: 1, tail: 'cut', back: '#d8b0a4', side: '#f0dcd2', belly: '#faf2ee', fin: '#e0c0b4', dorsal: 'long', mark: null },
  kasago: { k: 36, d: 0.36, head: 0.85, tail: 'round', back: '#8a3e2e', side: '#b8644a', belly: '#e0b8a0', fin: '#a04e38', dorsal: 'spiny', mark: ['mottle', '#e8c8a8', 0.6], bigHead: 1 },
  kijihata: { k: 38, d: 0.32, head: 0.7, tail: 'round', back: '#6a5238', side: '#96785a', belly: '#d8c4a8', fin: '#7a6246', dorsal: 'spiny', mark: ['spots', '#e08a30', 0.95] },
  oomonhata: { k: 38, d: 0.32, head: 0.7, tail: 'round', back: '#6e5c48', side: '#a08e74', belly: '#dcd0bc', fin: '#7c6a54', dorsal: 'spiny', mark: ['spots', '#3a2c20', 0.85, 'big'] },
  akahata: { k: 38, d: 0.32, head: 0.7, tail: 'round', back: '#c8482e', side: '#e87a54', belly: '#f4c8ac', fin: '#d0583a', dorsal: 'spiny', mark: ['bars', '#9a2a1c', 0.6] },
  ara: { k: 42, d: 0.29, head: 0.25, tail: 'cut', back: '#5a5650', side: '#8e8a82', belly: '#d6d2ca', fin: '#4c4844', dorsal: 'spiny', mark: ['lines', '#3a3632', 0.35] },
  kue: { k: 39, d: 0.33, head: 0.7, tail: 'round', back: '#4e4436', side: '#7c7058', belly: '#c4b8a0', fin: '#5a4e3e', dorsal: 'spiny', mark: ['slant', '#2e281e', 0.7] },
  kensaki: { form: 'squid', k: 46, d: 0.2, body: '#e8c4b4', spot: '#b4583e', fin: 0.55, finW: 1.5 },
  yari: { form: 'squid', k: 52, d: 0.15, body: '#ecd4c8', spot: '#a8604c', fin: 0.5, finW: 1.25 },
};

const lookOf = (id) => FISH_LOOK[id] || FISH_LOOK.aji;

/** The fish's length in cm from its weight. */
export function fishCm(species, kg) {
  return lookOf(species).k * Math.cbrt(Math.max(0.02, kg || 0.3));
}

/**
 * Draw one fish, head toward +x, centred on (0, 0), `len` pixels long.
 * o: { light, shade (hex: the scene's light and shade), wet (0..1 shine), flap (-1..1 the tail's bend), seed, belly: true (lying belly toward the viewer) }
 */
export function drawFish(ctx, species, len, o = {}) {
  const F = lookOf(species);
  const light = o.light || '#ffffff';
  const L = (hex) => lit(hex, light);
  if (F.form === 'squid') return drawSquid(ctx, F, len, o, L);
  const half = len / 2;
  const dep = len * F.d * 0.5; // half depth
  const flap = (o.flap || 0) * 0.35;
  const seed = o.seed || 0;
  const xT = -half * 0.62; // where the tail stalk starts
  const stalk = dep * (F.tail === 'moon' ? 0.16 : F.tail === 'fork' ? 0.22 : 0.42);
  const nose = half * (1 - 0.04 * F.head);
  // the outline: the back (top) and the belly (bottom); a blunt head rises steeply from the nose
  const top = (t) => {
    // t: 0 at the nose … 1 at the tail stalk
    const rise = Math.pow(Math.sin(Math.min(1, t / (0.18 + 0.3 * (1 - F.head))) * Math.PI * 0.5), 0.75 + 0.6 * (1 - F.head));
    const fall = F.taper ? 1 - 0.78 * Math.pow(t, 1.1) : 1 - Math.pow(Math.max(0, (t - 0.42) / 0.58), 1.7) * (1 - stalk / dep);
    return dep * Math.min(rise, 1) * fall;
  };
  const bot = (t) => {
    const rise = Math.pow(Math.sin(Math.min(1, t / 0.34) * Math.PI * 0.5), 0.9);
    const fall = F.taper ? 1 - 0.7 * Math.pow(t, 1.2) : 1 - Math.pow(Math.max(0, (t - 0.45) / 0.55), 1.6) * (1 - stalk / dep);
    return dep * 0.92 * rise * fall;
  };
  const X = (t) => lerp(nose, xT, t);
  const bendY = (x) => (x < 0 ? flap * dep * Math.pow(-x / half, 2) * 2.4 : 0);
  const N = 14;
  const body = () => {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = X(t);
      if (i) ctx.lineTo(x, -top(t) + bendY(x));
      else ctx.moveTo(x, bendY(x));
    }
    for (let i = N; i >= 0; i--) {
      const t = i / N;
      const x = X(t);
      ctx.lineTo(x, bot(t) + bendY(x));
    }
    ctx.closePath();
  };
  const finC = L(F.fin);
  const tailC = L(F.tailC || F.fin);
  // the tail
  {
    const x0 = xT + half * 0.02;
    const y0 = bendY(x0);
    const xe = -half;
    const ye = bendY(xe) * 1.25;
    const sp = dep * (F.tail === 'moon' ? 1.05 : F.tail === 'fork' ? 0.92 : F.tail === 'cut' ? 0.7 : 0.62);
    ctx.fillStyle = tailC;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - stalk);
    if (F.tail === 'moon') {
      ctx.quadraticCurveTo(lerp(x0, xe, 0.5), ye - sp * 0.7, xe - half * 0.04, ye - sp);
      ctx.quadraticCurveTo(lerp(x0, xe, 0.45), ye, xe - half * 0.04, ye + sp);
      ctx.quadraticCurveTo(lerp(x0, xe, 0.5), ye + sp * 0.7, x0, y0 + stalk);
    } else if (F.tail === 'fork') {
      ctx.lineTo(xe, ye - sp);
      ctx.quadraticCurveTo(lerp(x0, xe, 0.55), ye, xe, ye + sp);
      ctx.lineTo(x0, y0 + stalk);
    } else if (F.tail === 'cut') {
      ctx.lineTo(xe, ye - sp);
      ctx.lineTo(xe, ye + sp);
      ctx.lineTo(x0, y0 + stalk);
    } else {
      ctx.quadraticCurveTo(lerp(x0, xe, 0.7), ye - sp * 1.1, xe, ye);
      ctx.quadraticCurveTo(lerp(x0, xe, 0.7), ye + sp * 1.1, x0, y0 + stalk);
    }
    ctx.closePath();
    ctx.fill();
  }
  // the fins on the back and under the belly (behind the body)
  ctx.fillStyle = finC;
  const fin = (t0, t1, h, onTop, spiny) => {
    ctx.beginPath();
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const t = lerp(t0, t1, i / n);
      const x = X(t);
      const base = (onTop ? -top(t) : bot(t)) + bendY(x);
      if (i) ctx.lineTo(x, base);
      else ctx.moveTo(x, base);
    }
    for (let i = n; i >= 0; i--) {
      const f = i / n;
      const t = lerp(t0, t1, f);
      const x = X(t);
      const base = (onTop ? -top(t) : bot(t)) + bendY(x);
      const up = h * dep * 0.55 * Math.sin(Math.PI * Math.pow(f, 0.6)) * (spiny && i % 2 ? 0.72 : 1);
      ctx.lineTo(x - dep * 0.12, base + (onTop ? -up : up));
    }
    ctx.closePath();
    ctx.fill();
  };
  if (F.dorsal === 'long') fin(F.head > 0.8 ? 0.1 : 0.22, 0.95, F.taper ? 0.5 : 0.36, true, false);
  else if (F.dorsal === 'spiny') fin(0.24, 0.9, 0.42, true, true);
  else if (F.dorsal === 'two') {
    fin(0.28, 0.46, 0.34, true, true);
    fin(0.52, 0.92, 0.24, true, false);
  } else fin(0.42, 0.6, 0.36, true, false);
  fin(F.dorsal === 'long' ? 0.5 : 0.62, 0.92, 0.26, false, false); // 尻びれ
  fin(0.3, 0.4, 0.34, false, false); // 腹びれ
  // the body: back, side, belly
  body();
  {
    const g = ctx.createLinearGradient(0, -dep, 0, dep);
    g.addColorStop(0, L(F.back));
    g.addColorStop(0.36, L(mixHex(F.back, F.side, 0.55)));
    g.addColorStop(0.56, L(F.side));
    g.addColorStop(1, L(F.belly));
    ctx.fillStyle = g;
    ctx.fill();
  }
  // its marks
  ctx.save();
  body();
  ctx.clip();
  const M = F.mark;
  if (M) {
    const [kind, col, k, extra] = M;
    const c = L(col);
    if (kind === 'stripe') {
      ctx.strokeStyle = rgba(c, 0.85 * k);
      ctx.lineWidth = Math.max(0.8, dep * 0.2);
      ctx.beginPath();
      ctx.moveTo(nose - half * 0.3, -dep * 0.04);
      ctx.quadraticCurveTo(0, -dep * 0.12 + bendY(0), xT, bendY(xT));
      ctx.stroke();
    } else if (kind === 'spots' || kind === 'dots') {
      const n = kind === 'dots' ? (extra === 'finlets' ? 0 : 9) : extra === 'big' ? 9 : 16;
      ctx.fillStyle = rgba(c, 0.9 * k);
      for (let i = 0; i < n; i++) {
        const t = kind === 'dots' && !F.taper && species !== 'madai' ? 0.2 + (i / n) * 0.7 : 0.16 + h2(i, 31 + seed) * 0.8;
        const x = X(t);
        const yy = kind === 'dots' && !F.taper && species !== 'madai' ? -top(t) * 0.12 : lerp(-top(t) * 0.85, bot(t) * (kind === 'dots' ? 0.2 : 0.45), h2(i, 47 + seed));
        const r = Math.max(0.45, dep * (extra === 'big' ? 0.2 : kind === 'dots' ? 0.07 : 0.11));
        ctx.beginPath();
        ctx.arc(x, yy + bendY(x), r, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 'bars' || kind === 'slant') {
      ctx.strokeStyle = rgba(c, 0.6 * k);
      ctx.lineWidth = Math.max(1, len * 0.05);
      for (let i = 0; i < 5; i++) {
        const x = X(0.22 + i * 0.16);
        ctx.beginPath();
        ctx.moveTo(x + (kind === 'slant' ? dep * 0.9 : 0), -dep);
        ctx.lineTo(x - (kind === 'slant' ? dep * 0.5 : 0), dep * (kind === 'slant' ? 0.5 : 0.7));
        ctx.stroke();
      }
    } else if (kind === 'waves') {
      ctx.strokeStyle = rgba(c, 0.8 * k);
      ctx.lineWidth = Math.max(0.6, len * 0.016);
      for (let i = 0; i < 9; i++) {
        const x = X(0.16 + i * 0.09);
        ctx.beginPath();
        ctx.moveTo(x, -dep);
        ctx.quadraticCurveTo(x - dep * 0.5, -dep * 0.55, x - dep * 0.1, -dep * 0.12);
        ctx.stroke();
      }
    } else if (kind === 'lines') {
      ctx.strokeStyle = rgba(c, 0.7 * k);
      ctx.lineWidth = Math.max(0.5, dep * 0.07);
      for (const f of [0.62, 0.34, 0.06]) {
        ctx.beginPath();
        ctx.moveTo(nose - half * 0.25, -dep * f * 0.8);
        ctx.quadraticCurveTo(0, -dep * f, xT, -stalk * f + bendY(xT));
        ctx.stroke();
      }
    } else if (kind === 'mottle') {
      for (let i = 0; i < 12; i++) {
        const t = 0.1 + h2(i, 61 + seed) * 0.85;
        const x = X(t);
        ctx.fillStyle = rgba(i % 3 ? c : L(F.back), 0.5 * k);
        ctx.beginPath();
        ctx.ellipse(x, lerp(-top(t), bot(t) * 0.6, h2(i, 67 + seed)) + bendY(x), dep * 0.22, dep * 0.13, h2(i, 71) * 3, 0, TAU);
        ctx.fill();
      }
    }
    if (extra === 'finlets') {
      // マグロ類：尾の手前の小さな黄色いひれ
      ctx.fillStyle = rgba(c, 0.9);
      for (let i = 0; i < 5; i++) {
        const t = 0.78 + i * 0.045;
        const x = X(t);
        ctx.fillRect(x - 0.6, -top(t) + bendY(x) - 0.4, Math.max(1, len * 0.014), Math.max(1, dep * 0.12));
        ctx.fillRect(x - 0.6, bot(t) + bendY(x) - Math.max(1, dep * 0.12) + 0.4, Math.max(1, len * 0.014), Math.max(1, dep * 0.12));
      }
    }
  }
  // the wet shine along the back, the shade under the belly
  const wet = o.wet == null ? 0.6 : o.wet;
  if (wet > 0) {
    ctx.strokeStyle = rgba(L('#ffffff'), 0.5 * wet);
    ctx.lineWidth = Math.max(0.6, dep * 0.14);
    ctx.beginPath();
    ctx.moveTo(X(0.14), -top(0.14) * 0.62);
    ctx.quadraticCurveTo(X(0.45), -top(0.45) * 0.72 + bendY(X(0.45)), X(0.85), -top(0.85) * 0.6 + bendY(X(0.85)));
    ctx.stroke();
  }
  {
    const g = ctx.createLinearGradient(0, dep * 0.3, 0, dep);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, rgba(lit('#1a2030', o.shade || '#8090a8'), 0.28));
    ctx.fillStyle = g;
    ctx.fillRect(-half, 0, len, dep);
  }
  ctx.restore();
  // the gill cover, the breast fin, the eye
  const hx = X(F.bigHead ? 0.3 : 0.23);
  ctx.strokeStyle = rgba(L(mixHex(F.back, '#101418', 0.5)), 0.55);
  ctx.lineWidth = Math.max(0.5, len * 0.012);
  ctx.beginPath();
  ctx.ellipse(hx + dep * 0.25, 0, dep * 0.3, dep * 0.72, 0, -1.2, 1.2);
  ctx.stroke();
  ctx.fillStyle = rgba(finC, 0.9);
  ctx.beginPath();
  ctx.ellipse(hx - dep * 0.3, dep * 0.22, dep * 0.42, dep * 0.15, 0.35, 0, TAU);
  ctx.fill();
  const ex = X(F.bigHead ? 0.12 : 0.085 + 0.02 * F.head);
  const ey = -top(0.1) * 0.3;
  const er = Math.max(0.7, dep * (F.bigHead ? 0.2 : 0.15));
  ctx.fillStyle = L('#f0e8c8');
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#10131a';
  ctx.beginPath();
  ctx.arc(ex, ey, er * 0.58, 0, TAU);
  ctx.fill();
  return null;
}

function drawSquid(ctx, F, len, o, L) {
  // the mantle's point toward −x (as it comes up tail first), arms toward +x
  const m = len * 0.62; // the mantle's length
  const w = len * F.d * 0.5;
  const x0 = -len / 2;
  const seed = o.seed || 0;
  const pulse = 1 + 0.06 * (o.flap || 0);
  // arms and the two long tentacles
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 7 - 0.5) * 0.9;
    const l = len * (i === 2 || i === 5 ? 0.42 : 0.24);
    ctx.strokeStyle = L(mixHex(F.body, F.spot, 0.25));
    ctx.lineWidth = Math.max(0.6, w * 0.16);
    ctx.beginPath();
    ctx.moveTo(x0 + m + len * 0.08, a * w * 0.9);
    ctx.quadraticCurveTo(x0 + m + len * 0.08 + l * 0.6, a * w * 2.4 + Math.sin(seed + i) * w * 0.3, x0 + m + len * 0.08 + l, a * w * 3.2 + (o.flap || 0) * w * 0.5 * (i % 2 ? 1 : -1));
    ctx.stroke();
  }
  // the head and the eye
  ctx.fillStyle = L(mixHex(F.body, F.spot, 0.2));
  ctx.beginPath();
  ctx.ellipse(x0 + m + len * 0.04, 0, len * 0.07, w * 0.75, 0, 0, TAU);
  ctx.fill();
  // the fins at the point of the mantle
  ctx.fillStyle = L(mixHex(F.body, '#ffffff', 0.25));
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  ctx.quadraticCurveTo(x0 + m * F.fin * 0.5, -w * F.finW * 1.6, x0 + m * F.fin, -w * 0.7);
  ctx.lineTo(x0 + m * F.fin, w * 0.7);
  ctx.quadraticCurveTo(x0 + m * F.fin * 0.5, w * F.finW * 1.6, x0, 0);
  ctx.fill();
  // the mantle
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  ctx.quadraticCurveTo(x0 + m * 0.5, -w * 1.25 * pulse, x0 + m, -w * 0.95 * pulse);
  ctx.lineTo(x0 + m, w * 0.95 * pulse);
  ctx.quadraticCurveTo(x0 + m * 0.5, w * 1.25 * pulse, x0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, L(mixHex(F.body, F.spot, 0.55)));
  g.addColorStop(0.5, L(F.body));
  g.addColorStop(1, L(mixHex(F.body, '#ffffff', 0.5)));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rgba(L(F.spot), 0.55);
  for (let i = 0; i < 22; i++) {
    ctx.beginPath();
    ctx.arc(x0 + h2(i, 81 + seed) * m, (h2(i, 83 + seed) - 0.6) * w * 1.6, Math.max(0.4, w * 0.09), 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = rgba(L('#ffffff'), 0.45);
  ctx.lineWidth = Math.max(0.6, w * 0.2);
  ctx.beginPath();
  ctx.moveTo(x0 + m * 0.15, -w * 0.35);
  ctx.lineTo(x0 + m * 0.85, -w * 0.5);
  ctx.stroke();
  ctx.restore();
  const er = Math.max(0.7, w * 0.26);
  ctx.fillStyle = L('#e8e4d8');
  ctx.beginPath();
  ctx.arc(x0 + m + len * 0.05, -w * 0.3, er, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#10131a';
  ctx.beginPath();
  ctx.arc(x0 + m + len * 0.05, -w * 0.3, er * 0.6, 0, TAU);
  ctx.fill();
  return null;
}

/** Keep `clamp` for callers that scale a fish to the boat: cm → boat units (the 和船's beam, 2 m, is 1 unit). */
export function fishUnits(species, kg) {
  return clamp(fishCm(species, kg) / 200, 0.07, 0.6);
}
