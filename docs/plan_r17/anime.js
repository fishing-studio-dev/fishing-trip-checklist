/* 景色の見本・その2：アニメふうの5パターン × 4つの時間。Canvas 2D だけで描く（絵の素材なし）。
   Anime.draw(ctx, W, H, variant, time, t, opts)  variant: 'A'..'E', time: 'morning'|'day'|'evening'|'night', t: seconds
   A 澄んだデジタル背景 / B 手描きの背景画（ポスターカラー）/ C セル画（昔のテレビアニメ）/ D 光の強い今どき / E 淡い色の日常 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  let HZ = 0.44; // horizon, fraction of the height (a pattern may set its own)

  function h1(n) {
    let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  const h2 = (a, b) => h1(a * 7919 + b * 104729 + 13);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t, alpha) {
    const A = rgb(a);
    const B = rgb(b);
    const c = [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], clamp(t, 0, 1))));
    return alpha == null ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }
  const rgba = (hex, a) => mix(hex, hex, 0, a);
  function mixHex(a, b, t) {
    const A = rgb(a);
    const B = rgb(b);
    return '#' + [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], clamp(t, 0, 1))).toString(16).padStart(2, '0')).join('');
  }
  /** Colour of a list of [stop, hex] at position p (0..1). */
  function rampHex(stops, p) {
    if (p <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (p <= stops[i][0]) return mixHex(stops[i - 1][1], stops[i][1], (p - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    }
    return stops[stops.length - 1][1];
  }

  const SUN = { morning: { x: 0.31, y: -0.012 }, evening: { x: 0.7, y: -0.014 } };
  const MOON = { x: 0.73, y: 0.15 };

  // ------------------------------------------------------------------ the five patterns
  // sky: stops from the top of the picture (0) to the horizon (1). tint: the light that falls on the boat.
  const V = {
    A: {
      clouds: 'soft', outline: 0, grain: 0, fps: 0,
      pal: {
        morning: { sky: [[0, '#3672c8'], [0.5, '#8fc0ee'], [0.82, '#ffd9b0'], [1, '#fff0c8']], body: '#fff6d8', seaFar: '#6fb4dc', seaNear: '#1a5ea4', crest: '#ffffff', path: '#ffe9b0', islFar: '#7fa6cf', islNear: '#35628f', line: '#1c355c', cloud: '#fff4e6', cloudSh: '#f0a6a0', tint: ['#ffd0a0', 0.1], dark: 0 },
        day: { sky: [[0, '#0f5cc0'], [0.55, '#3f9be6'], [1, '#a8e0f8']], body: null, seaFar: '#48b0e0', seaNear: '#0b58a8', crest: '#ffffff', path: null, islFar: '#74acd0', islNear: '#2f7a6a', line: '#123a66', cloud: '#ffffff', cloudSh: '#b3cfee', tint: ['#ffffff', 0], dark: 0 },
        evening: { sky: [[0, '#231f6a'], [0.42, '#7a3f8f'], [0.75, '#ff7f52'], [1, '#ffd36c']], body: '#fff2c0', seaFar: '#d0705f', seaNear: '#2a2468', crest: '#ffe6c0', path: '#ffc060', islFar: '#6a3f78', islNear: '#2a1c4c', line: '#1a1038', cloud: '#ff9a6a', cloudSh: '#6a3a80', tint: ['#ff8a3c', 0.2], dark: 0.15 },
        night: { sky: [[0, '#030820'], [0.6, '#0b2260'], [1, '#1f4a94']], body: '#fffff0', seaFar: '#0f3a80', seaNear: '#020c2a', crest: '#bfe0ff', path: '#cfe6ff', islFar: '#0a1c48', islNear: '#030a20', line: '#01050f', cloud: '#1a3270', cloudSh: '#0a1840', tint: ['#06103a', 0.5], dark: 0.35 },
      },
    },
    B: {
      clouds: 'painted', outline: 1.5, boil: 0.55, grain: 0.55, fps: 0,
      pal: {
        morning: { sky: [[0, '#5f8fc4'], [0.5, '#a8c8dc'], [0.82, '#f4d9b0'], [1, '#f8e8c4']], body: '#fff0c8', seaFar: '#93bccb', seaNear: '#2f6890', crest: '#fbf6e8', path: '#f8dca8', islFar: '#8aa8bc', islNear: '#4a7068', line: '#3a2c24', cloud: '#fff6e4', cloudSh: '#c2aab8', cloudHi: '#ffe6b8', tint: ['#f4c898', 0.1], dark: 0 },
        day: { sky: [[0, '#3f7fc0'], [0.55, '#7ab0dc'], [1, '#cfe6ee']], body: null, seaFar: '#62aac6', seaNear: '#1f5f90', crest: '#fbfaf0', path: null, islFar: '#7fa6b4', islNear: '#3f7a52', line: '#33281f', cloud: '#fdfcf4', cloudSh: '#a4bcd4', cloudHi: '#ffffff', tint: ['#ffffff', 0], dark: 0 },
        evening: { sky: [[0, '#4a4a8a'], [0.42, '#b8727c'], [0.76, '#f4a860'], [1, '#fbd88a']], body: '#ffe8a8', seaFar: '#c48c78', seaNear: '#3a3468', crest: '#ffe9c8', path: '#f8c070', islFar: '#6a5a80', islNear: '#33284a', line: '#2a1c24', cloud: '#ffc890', cloudSh: '#84587e', cloudHi: '#ffe4a8', tint: ['#f09848', 0.18], dark: 0.12 },
        night: { sky: [[0, '#0c1838'], [0.6, '#1c3460'], [1, '#34558a']], body: '#f6f0d0', seaFar: '#1c3c68', seaNear: '#081830', crest: '#b8c8d8', path: '#d8d8b8', islFar: '#12244a', islNear: '#081228', line: '#04080f', cloud: '#2c4470', cloudSh: '#162848', cloudHi: '#48608c', tint: ['#0c1838', 0.5], dark: 0.32 },
      },
    },
    C: {
      clouds: 'cel', outline: 2.4, grain: 0, fps: 8, steps: 6,
      pal: {
        morning: { sky: [[0, '#4f8fe0'], [0.5, '#8cbcf4'], [0.82, '#ffc8a0'], [1, '#ffe6b0']], body: '#ff6a3c', seaFar: '#5aa8e0', seaNear: '#2c64a8', crest: '#ffffff', path: '#ffd890', islFar: '#7098d0', islNear: '#2f5f9f', line: '#1a1a2a', cloud: '#ffffff', cloudSh: '#f4b4b0', tint: ['#ffc8a0', 0.08], dark: 0 },
        day: { sky: [[0, '#2f7fe6'], [0.6, '#6fb4f6'], [1, '#b8e4ff']], body: null, seaFar: '#3fa0e8', seaNear: '#1c60b0', crest: '#ffffff', path: null, islFar: '#68a8d8', islNear: '#2f9060', line: '#1a1a2a', cloud: '#ffffff', cloudSh: '#a8c8f0', tint: ['#ffffff', 0], dark: 0 },
        evening: { sky: [[0, '#5a3f9f'], [0.42, '#c0508f'], [0.76, '#ff8050'], [1, '#ffc850']], body: '#ffe060', seaFar: '#e07860', seaNear: '#4a3080', crest: '#ffe8b0', path: '#ffd060', islFar: '#7a4890', islNear: '#3a2060', line: '#1a1028', cloud: '#ffa070', cloudSh: '#a04880', tint: ['#ff8a40', 0.18], dark: 0.1 },
        night: { sky: [[0, '#0a1040'], [0.6, '#182470'], [1, '#3050a0']], body: '#fff8c0', seaFar: '#1c3c90', seaNear: '#0a1840', crest: '#c8dcff', path: '#e8e8a0', islFar: '#101c58', islNear: '#080c30', line: '#04040f', cloud: '#3048a0', cloudSh: '#182868', tint: ['#101c60', 0.45], dark: 0.3 },
      },
    },
    D: {
      clouds: 'vivid', outline: 0, grain: 0, fps: 0,
      pal: {
        morning: { sky: [[0, '#1f4fb8'], [0.5, '#6fa8f0'], [0.82, '#ffc0a0'], [1, '#fff0d0']], body: '#fffbe8', seaFar: '#84c4ea', seaNear: '#0f4a98', crest: '#ffffff', path: '#fff0c0', islFar: '#6a90d0', islNear: '#24487f', line: '#0f2450', cloud: '#fff8f0', cloudSh: '#a888d0', cloudHi: '#ffe8b0', tint: ['#ffc890', 0.14], dark: 0.05 },
        day: { sky: [[0, '#0848b8'], [0.55, '#2f8cf0'], [1, '#9fe0ff']], body: null, seaFar: '#38b0f0', seaNear: '#0540a0', crest: '#ffffff', path: '#ffffff', islFar: '#5fa0d8', islNear: '#1f7860', line: '#0a2a5a', cloud: '#ffffff', cloudSh: '#6f9ce8', cloudHi: '#ffffff', tint: ['#ffffff', 0], dark: 0 },
        evening: { sky: [[0, '#14104f'], [0.42, '#6a2f90'], [0.76, '#ff6040'], [1, '#ffd060']], body: '#fff6d0', seaFar: '#ec6c48', seaNear: '#1c1458', crest: '#ffe8c0', path: '#ffc860', islFar: '#54286c', islNear: '#200f38', line: '#12082a', cloud: '#ff8a58', cloudSh: '#4c2478', cloudHi: '#ffe090', tint: ['#ff7a30', 0.26], dark: 0.22 },
        night: { sky: [[0, '#01051a'], [0.6, '#081c5a'], [1, '#1c50a8']], body: '#ffffff', seaFar: '#0c40a0', seaNear: '#010820', crest: '#bfe8ff', path: '#bfe8ff', islFar: '#081848', islNear: '#020818', line: '#010308', cloud: '#183070', cloudSh: '#081840', cloudHi: '#5078c8', tint: ['#04103c', 0.55], dark: 0.4 },
      },
    },
    E: {
      clouds: 'fluffy', outline: 1.2, grain: 0, fps: 0,
      pal: {
        morning: { sky: [[0, '#a8c8f0'], [0.5, '#d0e0f8'], [0.82, '#ffe0d8'], [1, '#fff4e0']], body: '#fff4d8', seaFar: '#c4e2f0', seaNear: '#88b8e0', crest: '#ffffff', path: '#fff0d0', islFar: '#b0c8e0', islNear: '#88a8c8', line: '#8a7a80', cloud: '#ffffff', cloudSh: '#f8d8e0', tint: ['#ffe0c8', 0.12], dark: 0, pastel: 0.3 },
        day: { sky: [[0, '#88c0f4'], [0.55, '#b0d8f8'], [1, '#e0f4ff']], body: null, seaFar: '#a8dcf0', seaNear: '#68b0e0', crest: '#ffffff', path: null, islFar: '#a8d0d8', islNear: '#80c0a0', line: '#7a8088', cloud: '#ffffff', cloudSh: '#d0e4f8', tint: ['#ffffff', 0], dark: 0, pastel: 0.3 },
        evening: { sky: [[0, '#b0a0e0'], [0.42, '#f0b0c0'], [0.76, '#ffd0a8'], [1, '#ffeab8']], body: '#fff0c8', seaFar: '#f0c0c0', seaNear: '#9088c8', crest: '#fff4e0', path: '#ffe0b0', islFar: '#b098c8', islNear: '#8070a8', line: '#7a6078', cloud: '#ffe0c8', cloudSh: '#d8a8c8', tint: ['#ffc8a0', 0.16], dark: 0.04, pastel: 0.26 },
        night: { sky: [[0, '#28386f'], [0.6, '#40589a'], [1, '#6888c0']], body: '#fffbe0', seaFar: '#4868a8', seaNear: '#202f68', crest: '#d8e4ff', path: '#f0f0d8', islFar: '#30457f', islNear: '#202f5a', line: '#141c40', cloud: '#6080c0', cloudSh: '#40589a', tint: ['#28386f', 0.42], dark: 0.18, pastel: 0.1 },
      },
    },
  };

  const ISL_FAR = [{ x: 0.13, w: 0.11, h: 0.05, s: 11 }, { x: 0.52, w: 0.15, h: 0.03, s: 12 }, { x: 0.93, w: 0.12, h: 0.062, s: 13 }];
  const ISL_NEAR = [{ x: 0.9, w: 0.13, h: 0.105, s: 21 }, { x: 0.035, w: 0.075, h: 0.05, s: 22 }];
  const CLOUDS = {
    morning: [[0.64, 0.93, 0.18, 0.6], [0.9, 0.95, 0.08, 0.24], [0.07, 0.94, 0.07, 0.2]],
    day: [[0.2, 0.93, 0.2, 0.62], [0.6, 0.95, 0.12, 0.3], [0.83, 0.92, 0.09, 0.22]],
    evening: [[0.22, 0.93, 0.19, 0.6], [0.47, 0.95, 0.07, 0.2], [0.93, 0.94, 0.07, 0.24]],
    night: [[0.2, 0.9, 0.14, 0.4]],
  };

  function ridgePath(ctx, W, H, isl) {
    const hz = H * HZ;
    const cx = isl.x * W;
    const hw = isl.w * W;
    const ph = isl.h * H;
    const a = h1(isl.s) * TAU;
    const b = h1(isl.s + 50) * TAU;
    const n = 40;
    ctx.beginPath();
    ctx.moveTo(cx - hw, hz);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const env = Math.pow(Math.sin(Math.PI * u), 0.75);
      const y = ph * env * (0.62 + 0.24 * Math.sin(u * 6.5 + a) + 0.14 * Math.sin(u * 15 + b));
      ctx.lineTo(cx - hw + 2 * hw * u, hz - Math.max(0, y));
    }
    ctx.lineTo(cx + hw, hz);
    ctx.closePath();
  }

  function cloudBlobs(ci, cx, base, cw, ch, W, hz, u) {
    const by = base * hz;
    const blobs = [];
    for (let b = 0; b < 46; b++) {
      const fx = h2(ci * 13 + b, 50) - 0.5;
      const up = Math.pow(h2(ci * 13 + b, 51), 0.9) * (1 - Math.abs(fx) * 1.5);
      blobs.push({ x: cx * W + fx * cw * W * 2, y: by - Math.max(0, up) * ch * hz, r: (16 + h2(ci * 13 + b, 52) * 30) * u * (0.7 + cw * 2.2) });
    }
    return blobs;
  }
  function tempCanvas(W, H) {
    const t = document.createElement('canvas');
    t.width = W;
    t.height = Math.max(1, Math.ceil(H));
    return t;
  }
  /** A short brush stroke: a fat line with round ends. */
  function dab(ctx, x, y, len, wid, ang, col) {
    ctx.strokeStyle = col;
    ctx.lineWidth = wid;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - (Math.cos(ang) * len) / 2, y - (Math.sin(ang) * len) / 2);
    ctx.lineTo(x + (Math.cos(ang) * len) / 2, y + (Math.sin(ang) * len) / 2);
    ctx.stroke();
  }

  let grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const img = x.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const v = 236 + h1(i * 2 + 1) * 19 - h1(((i / 256) | 0) * 3 + 7) * 5;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v - 5;
      img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grainTile = c;
    return c;
  }

  // ------------------------------------------------------------------ the still part: sky, sun and moon, clouds, islands, the sea's ground colour
  const bgCache = new Map();
  function background(W, H, vid, time) {
    const key = `${W}x${H}:${vid}:${time}`;
    let c = bgCache.get(key);
    if (c) return c;
    if (bgCache.size > 6) bgCache.clear();
    c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const v = V[vid];
    const K = v.like || vid;
    const p = v.pal[time];
    const hz = H * HZ;
    const u = H / 540;
    const low = p.sky[p.sky.length - 1][1];
    const body = time === 'night' ? { x: MOON.x * W, y: MOON.y * H * (HZ / 0.44), moon: true } : SUN[time] ? { x: SUN[time].x * W, y: hz + SUN[time].y * H } : null;

    if (v.bg) {
      v.bg(ctx, W, H, p, time, { hz, u, body, low });
      bgCache.set(key, c);
      return c;
    }
    // sky
    if (v.steps) {
      // painted in flat steps, as on a cel-era background
      for (let k = 0; k < v.steps; k++) {
        ctx.fillStyle = rampHex(p.sky, (k + 0.5) / v.steps);
        const y0 = (hz * Math.pow(k / v.steps, 0.85)) | 0;
        ctx.fillRect(0, y0, W, hz - y0 + 2);
      }
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, hz);
      for (const [s, col] of p.sky) g.addColorStop(s, col);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, hz + 2);
    }
    if (K === 'B') {
      // poster-colour brush marks, running sideways
      for (let i = 0; i < 520; i++) {
        const y = h2(i, 2) * hz;
        const base = rampHex(p.sky, y / hz);
        const j = h2(i, 3);
        const col = j < 0.5 ? mix(base, '#ffffff', 0.05 + j * 0.16, 0.5) : mix(base, p.sky[0][1], (j - 0.5) * 0.3, 0.45);
        dab(ctx, h2(i, 1) * W, y, (50 + h2(i, 4) * 170) * u, (5 + h2(i, 5) * 11) * u, (h2(i, 6) - 0.5) * 0.12, col);
      }
    }

    // stars
    if (time === 'night') {
      const n = K === 'D' ? 520 : K === 'A' ? 380 : K === 'C' ? 60 : K === 'E' ? 90 : 160;
      for (let i = 0; i < n; i++) {
        let x = h2(i, 5) * W;
        let y = Math.pow(h2(i, 6), 1.3) * hz * 0.92;
        if ((K === 'D' || K === 'A') && i % 2 === 0) {
          const t = h2(i, 8);
          x = t * W;
          y = clamp(hz * (0.08 + 0.5 * t) + (h2(i, 9) - 0.5) * hz * 0.22, 0, hz * 0.9);
        }
        const r = (K === 'C' ? 1.3 + h2(i, 7) * 1.2 : K === 'E' ? 1 + h2(i, 7) : 0.4 + h2(i, 7) * 1.1) * u;
        ctx.fillStyle = rgba(K === 'C' ? '#fff8c0' : '#ffffff', K === 'C' ? 1 : 0.35 + h2(i, 10) * 0.6);
        if (K === 'C' && i % 7 === 0) {
          // a four-point twinkle
          ctx.beginPath();
          ctx.moveTo(x, y - r * 3);
          ctx.lineTo(x + r * 0.7, y - r * 0.7);
          ctx.lineTo(x + r * 3, y);
          ctx.lineTo(x + r * 0.7, y + r * 0.7);
          ctx.lineTo(x, y + r * 3);
          ctx.lineTo(x - r * 0.7, y + r * 0.7);
          ctx.lineTo(x - r * 3, y);
          ctx.lineTo(x - r * 0.7, y - r * 0.7);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
        }
      }
      if (K === 'D') {
        // the pale river of the galaxy
        const g = ctx.createLinearGradient(0, hz * 0.05, W, hz * 0.6);
        g.addColorStop(0, 'rgba(120,150,255,0)');
        g.addColorStop(0.5, 'rgba(140,170,255,0.16)');
        g.addColorStop(1, 'rgba(120,150,255,0)');
        ctx.save();
        ctx.translate(W / 2, hz * 0.33);
        ctx.rotate(0.22);
        ctx.fillStyle = g;
        ctx.fillRect(-W, -hz * 0.12, W * 2, hz * 0.24);
        ctx.restore();
      }
    }

    // sun or moon
    if (body && p.body) {
      const br = (body.moon ? 0.036 : 0.036) * H;
      if (K === 'C') {
        // flat rings, hard edges
        const rings = body.moon ? [[2.6, 0.18], [1.7, 0.3]] : [[3.2, 0.25], [2.1, 0.45]];
        for (const [k, a] of rings) {
          ctx.fillStyle = rgba(p.body, a);
          ctx.beginPath();
          ctx.arc(body.x, body.y, br * k, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = p.body;
        ctx.beginPath();
        ctx.arc(body.x, body.y, br * 1.15, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba(p.line, 0.9);
        ctx.lineWidth = 1.6 * u;
        ctx.stroke();
      } else if (K === 'B') {
        for (let i = 0; i < 40; i++) {
          const a = h2(i, 20) * TAU;
          const d = br * (1 + h2(i, 21) * 3.4);
          dab(ctx, body.x + Math.cos(a) * d, body.y + Math.sin(a) * d * 0.7, (20 + h2(i, 22) * 40) * u, (5 + h2(i, 23) * 8) * u, (h2(i, 24) - 0.5) * 0.2, rgba(p.body, 0.16 * (1 - d / (br * 4.6))));
        }
        const g = ctx.createRadialGradient(body.x, body.y, br * 0.7, body.x, body.y, br * 1.15);
        g.addColorStop(0, rgba(p.body, 1));
        g.addColorStop(1, rgba(p.body, 0));
        ctx.fillStyle = g;
        ctx.fillRect(body.x - br * 1.2, body.y - br * 1.2, br * 2.4, br * 2.4);
      } else {
        const k = K === 'D' ? 11 : K === 'E' ? 6 : 9;
        const g = ctx.createRadialGradient(body.x, body.y, 0, body.x, body.y, br * k);
        g.addColorStop(0, rgba('#ffffff', 1));
        g.addColorStop(K === 'E' ? 0.16 : 0.1, rgba(p.body, 0.95));
        g.addColorStop(0.2, rgba(p.body, K === 'D' ? 0.48 : 0.42));
        g.addColorStop(0.5, rgba(p.body, K === 'D' ? 0.15 : 0.12));
        g.addColorStop(1, rgba(p.body, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, hz + 2);
      }
    }

    // clouds
    const list = CLOUDS[time];
    list.forEach(([cx, base, cw, ch], ci) => {
      if (v.clouds === 'none') return;
      const blobs = cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      const by = base * hz;
      if (v.clouds === 'streak') {
        // long thin bars of cloud lying low in the sky
        for (let k = 0; k < 5; k++) {
          const y = by - (0.06 + h2(ci * 9 + k, 40) * ch * 0.9) * hz;
          const w = cw * W * (1.2 + h2(ci * 9 + k, 41) * 1.6);
          const x0 = cx * W + (h2(ci * 9 + k, 42) - 0.5) * cw * W * 2;
          ctx.fillStyle = rgba(k % 2 ? p.cloud : p.cloudSh, time === 'night' ? 0.5 : 0.85);
          ctx.beginPath();
          ctx.ellipse(x0, y, w, (3 + h2(ci * 9 + k, 43) * 5) * u, 0, 0, TAU);
          ctx.fill();
        }
        return;
      }
      if (v.clouds === 'painted') {
        // dabs of paint: grey-violet below, cream above, a few warm lights on top
        const top = by - ch * hz;
        const dabs = [];
        blobs.forEach((b, bi) => {
          for (let k = 0; k < 7; k++) {
            const a = h2(bi * 17 + k, 60 + ci) * TAU;
            const d = b.r * h2(bi * 17 + k, 61 + ci) * 0.9;
            const y = Math.min(by, b.y + Math.sin(a) * d * 0.8);
            dabs.push({ x: b.x + Math.cos(a) * d, y, len: b.r * (0.7 + h2(bi * 17 + k, 62) * 0.8), wid: b.r * (0.32 + h2(bi * 17 + k, 63) * 0.3), ang: (h2(bi * 17 + k, 64) - 0.5) * 0.5, lit: clamp((by - y) / Math.max(1, by - top) + (h2(bi * 17 + k, 65) - 0.5) * 0.35, 0, 1) });
          }
        });
        dabs.sort((a, b2) => a.lit - b2.lit);
        for (const d of dabs) dab(ctx, d.x, d.y, d.len, d.wid, d.ang, d.lit > 0.86 ? rgba(p.cloudHi, 0.9) : mix(p.cloudSh, p.cloud, clamp(d.lit * 1.7, 0, 1), 0.9));
        return;
      }
      const t = tempCanvas(W, hz);
      const x = t.getContext('2d');
      const fillBlobs = (col, grow = 0, dx = 0, dy = 0) => {
        x.fillStyle = col;
        for (const b of blobs) {
          x.beginPath();
          x.arc(b.x + dx, b.y + dy, b.r + grow, 0, TAU);
          x.fill();
        }
      };
      if (v.clouds === 'cel') {
        // two flat tones and an ink line: the shade is the rim the cloud leaves when it is slid up and to the left
        const sh = tempCanvas(W, hz);
        const sx = sh.getContext('2d');
        sx.fillStyle = p.cloudSh;
        for (const b of blobs) {
          sx.beginPath();
          sx.arc(b.x, b.y, b.r, 0, TAU);
          sx.fill();
        }
        sx.globalCompositeOperation = 'destination-out';
        for (const b of blobs) {
          sx.beginPath();
          sx.arc(b.x - 7 * u, b.y - 13 * u, b.r, 0, TAU);
          sx.fill();
        }
        if (!v.noCloudLine) fillBlobs(rgba(p.line, 0.95), 2 * u);
        fillBlobs(p.cloud);
        x.drawImage(sh, 0, 0);
        ctx.drawImage(t, 0, 0);
        return;
      }
      if (v.clouds === 'fluffy') {
        x.fillStyle = p.cloud;
        blobs.forEach((b, bi) => {
          if (bi % 2) return;
          x.beginPath();
          x.arc(b.x, lerp(b.y, by, 0.25), b.r * 1.25, 0, TAU);
          x.fill();
        });
        x.globalCompositeOperation = 'source-atop';
        const sg = x.createLinearGradient(0, by - ch * hz * 0.5, 0, by);
        sg.addColorStop(0, rgba(p.cloudSh, 0));
        sg.addColorStop(1, rgba(p.cloudSh, 0.8));
        x.fillStyle = sg;
        x.fillRect(0, 0, W, hz);
        // the base fades out instead of ending on a line
        x.globalCompositeOperation = 'destination-out';
        const fg = x.createLinearGradient(0, by - 26 * u, 0, by + 4 * u);
        fg.addColorStop(0, 'rgba(0,0,0,0)');
        fg.addColorStop(1, 'rgba(0,0,0,1)');
        x.fillStyle = fg;
        x.fillRect(0, by - 26 * u, W, hz);
        ctx.globalAlpha = time === 'night' ? 0.6 : 0.92;
        ctx.drawImage(t, 0, 0);
        ctx.globalAlpha = 1;
        return;
      }
      // soft (A) and vivid (D): white puffs, shade gathered below, a flat base
      fillBlobs(p.cloud);
      x.globalCompositeOperation = 'source-atop';
      const sg = x.createLinearGradient(0, by - ch * hz * (v.clouds === 'vivid' ? 0.72 : 0.55), 0, by);
      sg.addColorStop(0, rgba(p.cloudSh, 0));
      sg.addColorStop(1, rgba(p.cloudSh, v.clouds === 'vivid' ? 1 : 0.9));
      x.fillStyle = sg;
      x.fillRect(0, 0, W, hz);
      // each puff catches the light on its upper left; the shade stays in the hollows between them
      const lit = blobs.filter((b, bi) => bi % 2 === 0 && b.y < by - b.r * 0.15).sort((a, b2) => b2.y - a.y);
      for (const b of lit) {
        const lx = b.x - b.r * 0.22;
        const ly = b.y - b.r * 0.32;
        const pg = x.createRadialGradient(lx, ly, 0, lx, ly, b.r * 1.02);
        pg.addColorStop(0, rgba(p.cloud, v.clouds === 'vivid' ? 0.9 : 0.8));
        pg.addColorStop(0.55, rgba(p.cloud, 0.4));
        pg.addColorStop(1, rgba(p.cloud, 0));
        x.fillStyle = pg;
        x.beginPath();
        x.arc(lx, ly, b.r * 1.02, 0, TAU);
        x.fill();
      }
      if (v.clouds === 'vivid' && body) {
        // the side that faces the light glows
        const lg = x.createRadialGradient(body.x, body.y, 0, body.x, body.y, W * 0.5);
        lg.addColorStop(0, rgba(p.cloudHi, 0.95));
        lg.addColorStop(0.5, rgba(p.cloudHi, 0.35));
        lg.addColorStop(1, rgba(p.cloudHi, 0));
        x.fillStyle = lg;
        x.fillRect(0, 0, W, hz);
      }
      x.globalCompositeOperation = 'destination-out';
      x.fillRect(0, by, W, hz);
      ctx.globalAlpha = time === 'night' ? 0.55 : 1;
      ctx.drawImage(t, 0, 0);
      ctx.globalAlpha = 1;
    });

    // haze where the sky meets the sea
    if (K === 'A' || K === 'D' || K === 'E') {
      const g = ctx.createLinearGradient(0, hz - 26 * u, 0, hz);
      g.addColorStop(0, rgba(low, 0));
      g.addColorStop(1, rgba(low, 0.85));
      ctx.fillStyle = g;
      ctx.fillRect(0, hz - 26 * u, W, 26 * u);
    }

    // islands
    for (const [isls, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of isls) {
        const topY = hz - isl.h * H;
        ridgePath(ctx, W, H, isl);
        if (K === 'C') {
          ctx.fillStyle = col;
          ctx.fill();
          if (!far) {
            ctx.save();
            ridgePath(ctx, W, H, isl);
            ctx.clip();
            ctx.fillStyle = mix(col, '#ffffff', 0.22);
            ctx.beginPath();
            ctx.ellipse((isl.x - isl.w * 0.35) * W, topY, isl.w * W * 0.75, isl.h * H * 0.62, -0.25, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
          ridgePath(ctx, W, H, isl);
          ctx.strokeStyle = rgba(p.line, 0.95);
          ctx.lineWidth = (far ? 1.4 : 2) * u;
          ctx.lineJoin = 'round';
          ctx.stroke();
        } else if (K === 'B') {
          ctx.fillStyle = col;
          ctx.fill();
          ctx.save();
          ridgePath(ctx, W, H, isl);
          ctx.clip();
          for (let i = 0; i < 70; i++) {
            const fx = h2(isl.s * 3 + i, 70);
            const fy = h2(isl.s * 3 + i, 71);
            const light = fy < 0.55 && fx < 0.6;
            dab(ctx, (isl.x - isl.w + 2 * isl.w * fx) * W, topY + fy * isl.h * H, (10 + h2(i, 72) * 22) * u, (3 + h2(i, 73) * 5) * u, -0.5 + h2(i, 74) * 0.5, light ? mix(col, '#fff4d0', far ? 0.2 : 0.3, 0.7) : mix(col, p.line, 0.25, 0.5));
          }
          ctx.restore();
        } else {
          const g = ctx.createLinearGradient(0, topY, 0, hz);
          g.addColorStop(0, mix(col, '#ffffff', far ? 0.12 : 0.18));
          g.addColorStop(1, mix(col, low, far ? 0.5 : K === 'D' ? 0.3 : 0.15));
          ctx.fillStyle = g;
          ctx.fill();
          if (K === 'D' && body && !far) {
            // a thin edge of light on the side that faces the sun or moon
            ctx.save();
            ridgePath(ctx, W, H, isl);
            ctx.clip();
            const lg = ctx.createRadialGradient(body.x, body.y, 0, body.x, body.y, W * 0.32);
            lg.addColorStop(0, rgba(p.cloudHi, 0.7));
            lg.addColorStop(1, rgba(p.cloudHi, 0));
            ctx.fillStyle = lg;
            ctx.fillRect(0, topY, W, hz - topY);
            ctx.restore();
          }
        }
      }
    }

    // the sea's ground colour
    if (v.steps) {
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = mixHex(p.seaFar, p.seaNear, k / 2);
        const y0 = hz + (H - hz) * [0, 0.22, 0.58][k];
        ctx.fillRect(0, y0, W, H - y0);
      }
    } else {
      const g = ctx.createLinearGradient(0, hz, 0, H);
      g.addColorStop(0, p.seaFar);
      g.addColorStop(1, p.seaNear);
      ctx.fillStyle = g;
      ctx.fillRect(0, hz, W, H - hz);
    }
    if (K === 'B') {
      for (let i = 0; i < 620; i++) {
        const q = Math.pow(h2(i, 81), 1.4);
        const y = hz + (H - hz) * q;
        const base = mixHex(p.seaFar, p.seaNear, q);
        const j = h2(i, 83);
        dab(ctx, h2(i, 80) * W, y, (30 + 150 * q + h2(i, 84) * 60) * u, (2.5 + 9 * q) * u, (h2(i, 85) - 0.5) * 0.06, j < 0.5 ? mix(base, '#ffffff', 0.06 + j * 0.2, 0.5) : mix(base, p.line, (j - 0.5) * 0.4, 0.4));
      }
    }
    if (K === 'D') {
      // the sky's light lying on the far water
      const g = ctx.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.4);
      g.addColorStop(0, rgba(low, 0.55));
      g.addColorStop(1, rgba(low, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, hz, W, (H - hz) * 0.4);
      if (time === 'day') {
        // shafts of light from a sun high on the left
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 7; k++) {
          const a = 0.5 + k * 0.11 + h2(k, 90) * 0.04;
          const g2 = ctx.createLinearGradient(0, 0, Math.cos(a) * H, Math.sin(a) * H);
          g2.addColorStop(0, 'rgba(255,255,240,0.1)');
          g2.addColorStop(1, 'rgba(255,255,240,0)');
          ctx.fillStyle = g2;
          ctx.beginPath();
          ctx.moveTo(-W * 0.02, -H * 0.05);
          ctx.lineTo(Math.cos(a - 0.022) * H * 1.5, Math.sin(a - 0.022) * H * 1.5);
          ctx.lineTo(Math.cos(a + 0.022) * H * 1.5, Math.sin(a + 0.022) * H * 1.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
    if (K === 'C') {
      ctx.fillStyle = rgba(p.line, 0.9);
      ctx.fillRect(0, hz - 1 * u, W, 2 * u);
    } else if (K === 'A' || K === 'D') {
      ctx.fillStyle = rgba('#ffffff', time === 'night' ? 0.12 : 0.4);
      ctx.fillRect(0, hz - 0.5 * u, W, 1.2 * u);
    }
    if (v.bgAfter) v.bgAfter(ctx, W, H, p, time, { hz, u, body, low });
    bgCache.set(key, c);
    return c;
  }

  // ------------------------------------------------------------------ the moving sea
  const BANDS = 15;
  function bandY(i, H) {
    const hz = H * HZ;
    return hz + (H - hz) * Math.pow(i / BANDS, 1.75);
  }
  function bandOf(i, t, H) {
    const q = i / BANDS;
    const u = H / 540;
    const L = (38 + 190 * q) * u;
    const dir = i % 2 ? 1 : -0.7;
    return { q, L, amp: (0.6 + 7.5 * q * q) * u, sh: t * (6 + 34 * q) * u * dir + h1(i) * 500 };
  }
  function waveY(i, x, t, H) {
    const b = bandOf(i, t, H);
    return bandY(i, H) + b.amp * Math.sin(((x + b.sh) / b.L) * TAU) + b.amp * 0.45 * Math.sin(((x * 1.9 - b.sh * 1.4) / b.L) * TAU + i);
  }
  function wavePath(ctx, i, t, W, H, close) {
    const step = Math.max(6, W / 160);
    ctx.beginPath();
    ctx.moveTo(-4, waveY(i, -4, t, H));
    for (let x = 0; x <= W + step; x += step) ctx.lineTo(x, waveY(i, x, t, H));
    if (close) {
      ctx.lineTo(W + 4, H + 4);
      ctx.lineTo(-4, H + 4);
      ctx.closePath();
    }
  }
  /** Marks that ride a band: fn(x, y, seed, m) for every mark now on the screen; a mark keeps its seed as it drifts. */
  function ride(i, t, W, H, spacing, fn) {
    const b = bandOf(i, t, H);
    const sp = b.L * spacing;
    const m0 = Math.floor(b.sh / sp);
    const n = Math.ceil(W / sp) + 2;
    for (let j = -1; j < n; j++) {
      const m = m0 + j;
      const seed = h2(i * 131 + 7, m);
      const x = m * sp - b.sh + (h2(i * 131 + 9, m) - 0.5) * sp * 0.6;
      fn(x, waveY(i, x, t, H), seed, m, b);
    }
  }

  function drawSea(ctx, W, H, vid, time, t) {
    const v = V[vid];
    const K = v.like || vid;
    const p = v.pal[time];
    const hz = H * HZ;
    const u = H / 540;
    const tw = v.fps ? Math.floor(t * v.fps) / v.fps : t;
    const body = time === 'night' ? { x: MOON.x * W } : SUN[time] ? { x: SUN[time].x * W } : K === 'D' ? { x: 0.16 * W } : null;

    for (let i = 1; i < BANDS; i++) {
      const q = i / BANDS;
      const base = mixHex(p.seaFar, p.seaNear, q);
      if (K === 'A' || K === 'D') {
        if (!v.noBands) {
          wavePath(ctx, i, tw, W, H, true);
          const k = K === 'D' ? 1.7 : 1;
          ctx.fillStyle = i % 2 ? rgba('#ffffff', (0.035 + 0.02 * q) * k) : rgba(p.line, (0.05 + 0.05 * q) * k);
          ctx.fill();
        }
      } else if (K === 'E') {
        wavePath(ctx, i, tw * 0.6, W, H, false);
        ctx.setLineDash([bandOf(i, 0, H).L * 0.8, bandOf(i, 0, H).L * 0.7]);
        ctx.lineDashOffset = bandOf(i, tw * 0.6, H).sh;
        ctx.strokeStyle = rgba('#ffffff', 0.3 + 0.25 * q);
        ctx.lineWidth = (0.8 + 1.4 * q) * u;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (K === 'B') {
        ride(i, tw, W, H, 0.42, (x, y, s, m, b) => {
          const len = b.L * (0.22 + s * 0.3);
          const col = s < 0.42 ? mix(base, p.line, 0.2 + s * 0.3, 0.55) : s < 0.8 ? mix(base, '#ffffff', 0.1 + s * 0.16, 0.55) : rgba(p.crest, 0.8);
          dab(ctx, x, y + (s - 0.5) * 4 * u, len, (1.6 + 6.5 * q) * u * (s >= 0.8 ? 0.7 : 1), (h2(m, i) - 0.5) * 0.1, col);
        });
      } else if (K === 'C') {
        // drawn marks: a dark hollow under each crest and a white line on it, moved on eights
        ride(i, tw, W, H, 0.7, (x, y, s, m, b) => {
          if (s < 0.3) return;
          const len = b.L * (0.2 + s * 0.2);
          ctx.lineCap = 'round';
          ctx.strokeStyle = mix(base, p.line, 0.45);
          ctx.lineWidth = (1.2 + 3 * q) * u;
          ctx.beginPath();
          ctx.moveTo(x - len, y + 3 * u);
          ctx.quadraticCurveTo(x, y + (5 + 6 * q) * u, x + len, y + 3 * u);
          ctx.stroke();
          if (s > 0.55) {
            ctx.strokeStyle = p.crest;
            ctx.lineWidth = (1.4 + 3.4 * q) * u;
            ctx.beginPath();
            ctx.moveTo(x - len * 0.7, y);
            ctx.quadraticCurveTo(x, y - (2 + 4 * q) * u, x + len * 0.7, y);
            ctx.stroke();
          }
        });
      }

      // crests on the nearer waves (A, D, E)
      if ((K === 'A' || K === 'D' || K === 'E') && q > 0.22) {
        ride(i, K === 'E' ? tw * 0.6 : tw, W, H, 1, (x, y, s, m, b) => {
          if (s < (K === 'E' ? 0.7 : 0.62)) return;
          const len = b.L * (0.16 + s * 0.16);
          const life = 0.5 + 0.5 * Math.sin(t * (0.6 + s) + s * 40);
          ctx.beginPath();
          ctx.moveTo(x - len, y + 1.5 * u);
          ctx.quadraticCurveTo(x, y - (1.5 + 3 * q) * u, x + len, y + 1.5 * u);
          ctx.strokeStyle = rgba(p.crest, (0.25 + 0.5 * life) * (time === 'night' ? 0.5 : 1));
          ctx.lineWidth = (0.8 + 1.6 * q) * u * (K === 'E' ? 1.3 : 1);
          ctx.lineCap = 'round';
          ctx.stroke();
        });
      }

      // the road of light under the sun or moon
      if (body && p.path) {
        const y = bandY(i, H);
        const next = bandY(i + 1, H);
        const half = (10 + 150 * q * q) * u * (K === 'D' ? 1.5 : 1.2);
        if (K === 'C') {
          const n = 2 + ((q * 5) | 0);
          for (let k = 0; k < n; k++) {
            const s = h2(i * 31 + k, 60);
            const wob = Math.sin(tw * (0.8 + s) * 3 + s * 30);
            const len = half * (0.3 + s * 0.5);
            ctx.strokeStyle = p.path;
            ctx.lineWidth = (2 + 3.4 * q) * u;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(body.x + (s - 0.5) * half * 1.5 + wob * 5 * u - len / 2, y + k * 3.4 * u);
            ctx.lineTo(body.x + (s - 0.5) * half * 1.5 + wob * 5 * u + len / 2, y + k * 3.4 * u);
            ctx.stroke();
          }
        } else if (K === 'B') {
          const n = 3 + ((q * 7) | 0);
          for (let k = 0; k < n; k++) {
            const s = h2(i * 33 + k, 61);
            const wob = 0.5 + 0.5 * Math.sin(t * (1 + s * 2) + s * 60);
            const off = (h2(i * 33 + k, 62) - 0.5) * 2;
            dab(ctx, body.x + off * Math.abs(off) * half, y + h2(i * 33 + k, 63) * (next - y), (8 + 30 * q) * u, (1.6 + 3.4 * q) * u, 0, rgba(p.path, 0.3 + 0.55 * wob));
          }
        } else if (K === 'E') {
          if (i === 1) {
            const g = ctx.createLinearGradient(0, hz, 0, H);
            g.addColorStop(0, rgba(p.path, 0.42));
            g.addColorStop(1, rgba(p.path, 0.1));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(body.x - 10 * u, hz);
            ctx.lineTo(body.x + 10 * u, hz);
            ctx.lineTo(body.x + 150 * u, H);
            ctx.lineTo(body.x - 150 * u, H);
            ctx.closePath();
            ctx.fill();
          }
          const wob = 0.5 + 0.5 * Math.sin(t * 1.4 + i);
          ctx.fillStyle = rgba('#ffffff', 0.2 + 0.3 * wob);
          ctx.fillRect(body.x - half * 0.5 + Math.sin(t + i * 2) * half * 0.3, y, half * (0.5 + 0.4 * wob), (1 + 1.2 * q) * u);
        } else {
          const n = (K === 'D' ? 9 : 5) + ((q * (K === 'D' ? 26 : 16)) | 0);
          if (K === 'D') ctx.globalCompositeOperation = 'lighter';
          for (let k = 0; k < n; k++) {
            const s = h2(i * 37 + k, 61);
            const twk = Math.pow(0.5 + 0.5 * Math.sin(t * (2 + s * 5) + s * 90), 3);
            const off = (h2(i * 37 + k, 62) - 0.5) * 2;
            const x = body.x + off * Math.abs(off) * half;
            const yy = y + h2(i * 37 + k, 63) * (next - y);
            ctx.fillStyle = rgba(k % 3 ? p.path : '#ffffff', (0.25 + 0.75 * twk) * (K === 'D' ? 0.8 : 1));
            ctx.fillRect(x - (3 + 9 * q) * u, yy, (6 + 18 * q) * u, (1 + 1.4 * q) * u);
          }
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    }
  }

  // ------------------------------------------------------------------ another boat on the horizon, a flock of birds
  function drawFarBoat(ctx, W, H, vid, time, t) {
    const v = V[vid];
    const K = v.like || vid;
    const p = v.pal[time];
    const u = H / 540;
    const tw = v.fps ? Math.floor(t * v.fps) / v.fps : t;
    const x = 0.235 * W;
    const y = H * HZ + 1.5 * u + Math.sin(tw * 1.1) * 0.8 * u;
    const s = 15 * u;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(tw * 0.9) * 0.03);
    ctx.fillStyle = K === 'E' ? mix(p.islNear, p.line, 0.4) : mix(p.islNear, p.line, 0.6);
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.22);
    ctx.lineTo(s * 1.15, -s * 0.3);
    ctx.lineTo(s * 0.85, s * 0.12);
    ctx.lineTo(-s * 0.85, s * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-s * 0.55, -s * 0.62, s * 0.6, s * 0.42);
    ctx.fillRect(s * 0.2, -s * 1.1, s * 0.06, s * 0.85);
    if (K === 'C' && time !== 'night') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-s * 0.5, -s * 0.58, s * 0.5, s * 0.16);
    }
    if (time === 'night') {
      for (let k = 0; k < 3; k++) {
        const lx = -s * 0.5 + k * s * 0.5;
        const g = ctx.createRadialGradient(lx, -s * 0.85, 0, lx, -s * 0.85, s * (K === 'D' ? 2 : 1.3));
        g.addColorStop(0, 'rgba(255,250,220,0.95)');
        g.addColorStop(0.15, 'rgba(255,240,190,0.5)');
        g.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = g;
        ctx.fillRect(lx - s * 2, -s * 2.9, s * 4, s * 4);
      }
    }
    ctx.restore();
    if (time === 'night') {
      for (let k = 0; k < 6; k++) {
        const w = (10 + k * 5) * u * (0.7 + 0.3 * Math.sin(tw * 2 + k));
        ctx.fillStyle = `rgba(255,240,190,${0.4 - k * 0.05})`;
        ctx.fillRect(x - w / 2, y + (4 + k * 4) * u, w, 1.4 * u);
      }
    }
  }

  function drawBirds(ctx, W, H, vid, time, t) {
    if (time === 'night') return;
    const v = V[vid];
    const K = v.like || vid;
    const p = v.pal[time];
    const u = H / 540;
    const tw = v.fps ? Math.floor(t * v.fps) / v.fps : t;
    const cx = 0.66 * W;
    const cy = H * HZ - 0.045 * H;
    // the sea boiling under the flock
    for (let k = 0; k < 16; k++) {
      const s = h2(k, 70);
      const on = Math.sin(tw * (3 + s * 4) + s * 50);
      if (on < 0.1) continue;
      ctx.fillStyle = rgba(p.crest, 0.5 + 0.4 * on);
      ctx.fillRect(cx + (h2(k, 71) - 0.5) * 0.085 * W, H * HZ + (3 + h2(k, 72) * 11) * u, (3 + s * 6) * u, (K === 'C' ? 2 : 1.3) * u);
    }
    const bright = (K === 'A' || K === 'D') && (time === 'day' || time === 'morning');
    for (let k = 0; k < 15; k++) {
      const s = h2(k, 73);
      const a = tw * (0.35 + s * 0.4) * (k % 2 ? 1 : -1) + s * TAU;
      const x = cx + Math.cos(a) * (0.012 + h2(k, 74) * 0.045) * W;
      const dive = k % 5 === 0 ? Math.max(0, Math.sin(tw * 0.9 + s * 9)) * 0.03 * H : 0;
      const y = cy + Math.sin(a) * (0.006 + h2(k, 75) * 0.032) * H - h2(k, 76) * 0.02 * H + dive;
      const w = (4.5 + s * 4) * u * (K === 'C' ? 1.25 : 1);
      const flap = Math.sin(tw * (7 + s * 4) + s * 20) * 0.55;
      ctx.strokeStyle = bright ? rgba('#ffffff', 0.95) : K === 'E' ? rgba(p.line, 0.7) : rgba(p.line, 0.92);
      ctx.lineWidth = (K === 'C' ? 2 : K === 'B' ? 1.6 : 1.2) * u;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x - w, y - w * flap);
      ctx.quadraticCurveTo(x - w * 0.45, y - w * (0.35 + flap * 0.4), x, y);
      ctx.quadraticCurveTo(x + w * 0.45, y - w * (0.35 + flap * 0.4), x + w, y - w * flap);
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------------ the player's boat (a small 和船 seen from astern and above)
  function drawBoat(ctx, W, H, vid, time, t) {
    const v = V[vid];
    const K = v.like || vid;
    const p = v.pal[time];
    const u = H / 540;
    const B = v.boat || {};
    const S = (B.s || 0.2) * H;
    const conv = B.conv == null ? 0.2 : B.conv;
    const fore = B.fore == null ? 0.74 : B.fore;
    const tw = v.fps ? Math.floor(t * v.fps) / v.fps : t;
    const boilFrame = v.boil ? Math.floor(t * 6) : 0; // a hand-drawn line never sits quite still
    const col = (hex) => {
      if (v.lineOnly) return 'rgba(0,0,0,0)';
      if (v.mono) return p.line;
      let c = mixHex(hex, p.tint[0], p.tint[1]);
      if (p.dark) c = mixHex(c, '#000010', p.dark);
      if (p.pastel) c = mixHex(c, '#ffffff', p.pastel);
      return v.colMap ? v.colMap(c, time) : c;
    };
    let pi = 0;
    const persp = (x, y) => {
      const k = 1 - conv * (-y / 2.12);
      let X = x * S * k;
      let Y = y * S * fore;
      if (v.boil) {
        pi++;
        X += (h2(pi, boilFrame) - 0.5) * v.boil * 2 * u;
        Y += (h2(pi + 500, boilFrame) - 0.5) * v.boil * 2 * u;
      }
      return [X, Y];
    };
    const path = (pts, close = true) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const [X, Y] = persp(x, y);
        if (i === 0) ctx.moveTo(X, Y);
        else ctx.lineTo(X, Y);
      });
      if (close) ctx.closePath();
    };
    const side = [[0.4, 0], [0.47, -0.2], [0.5, -0.5], [0.5, -1.0], [0.46, -1.3], [0.38, -1.58], [0.26, -1.82], [0.12, -2.0], [0, -2.12]];
    const hull = side.concat(side.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
    const inset = (k) => hull.map(([x, y]) => [x * (1 - k / Math.max(0.2, Math.abs(x) + 0.25)), y === -2.12 ? y + k * 1.6 : y < -1.5 ? y + k * 0.8 : y === 0 ? y - k * 0.5 : y]);
    const outline = (k = 1, a = 0.95) => {
      if (!v.outline || v.fillOnly) return;
      ctx.strokeStyle = rgba(p.line, a);
      ctx.lineWidth = v.outline * k * u;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };

    ctx.save();
    ctx.translate((B.x == null ? 0.5 : B.x) * W, (B.y == null ? 0.955 : B.y) * H + Math.sin(tw * 1.3) * 2.2 * u);
    ctx.rotate(Math.sin(tw * 0.9 + 1) * 0.022);

    // foam round the hull
    const savedBoil = v.boil;
    v.boil = 0;
    for (let k = 0; k < (v.lineOnly ? 0 : 22); k++) {
      const s = h2(k, 80);
      const sgn = k % 2 ? 1 : -1;
      const [X, Y] = persp(sgn * (0.56 + 0.07 * Math.sin(tw * 1.5 + k)), -s * 1.7);
      const life = 0.5 + 0.5 * Math.sin(tw * (1 + s * 2) + k);
      ctx.strokeStyle = rgba(p.crest, 0.5 + 0.35 * life);
      ctx.lineWidth = (K === 'C' ? 2.6 : K === 'B' ? 2.6 : 1.6) * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.quadraticCurveTo(X + sgn * 7 * u, Y + 4 * u, X + sgn * (8 + s * 12) * u, Y + (10 + s * 6) * u);
      ctx.stroke();
    }
    v.boil = savedBoil;

    if (v.shadow) {
      // a cut-out lifts off the sheet below and throws a shadow
      ctx.save();
      ctx.translate(5 * u, 6 * u);
      path(hull);
      ctx.fillStyle = 'rgba(0,0,20,0.28)';
      ctx.fill();
      ctx.restore();
    }
    // stern board
    const sb = B.low ? 0.5 : 0.2;
    path([[-0.4, 0], [0.4, 0], [0.33, sb], [-0.33, sb]]);
    ctx.fillStyle = col('#3b2f2a');
    ctx.fill();
    outline();
    // outboard motor
    ctx.fillStyle = col('#2c3338');
    ctx.beginPath();
    ctx.roundRect(-0.085 * S, -0.05 * S, 0.17 * S, 0.24 * S, 0.03 * S);
    ctx.fill();
    outline(0.8);
    ctx.fillStyle = col('#c8472f');
    ctx.fillRect(-0.085 * S, -0.012 * S, 0.17 * S, 0.035 * S);

    // gunwale and deck
    path(hull);
    ctx.fillStyle = col('#d9b98a');
    ctx.fill();
    outline(1);
    path(inset(0.055));
    ctx.fillStyle = col('#a9825a');
    ctx.fill();
    outline(0.6, 0.7);
    // shade: one flat tone over the starboard half (the light comes from the upper left)
    ctx.save();
    v.boil = 0;
    path(inset(0.055));
    ctx.clip();
    ctx.fillStyle = v.lineOnly ? 'rgba(0,0,0,0)' : K === 'D' ? 'rgba(10,10,60,0.34)' : K === 'E' ? 'rgba(90,70,120,0.12)' : 'rgba(20,20,60,0.2)';
    path([[0.12, 0], [0.6, 0], [0.6, -2.2], [0.2, -2.2]]);
    ctx.fill();
    ctx.restore();
    if (K === 'D') {
      // a rim of light along the port gunwale
      path(side.map(([x, y]) => [-x, y]), false);
      ctx.strokeStyle = rgba(time === 'night' ? '#bfe0ff' : p.cloudHi, 0.85);
      ctx.lineWidth = 2 * u;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    v.boil = savedBoil;
    // planks
    ctx.strokeStyle = rgba(p.line, v.fillOnly ? 0 : K === 'E' ? 0.2 : 0.3);
    ctx.lineWidth = 0.8 * u;
    for (const px of [-0.26, -0.13, 0, 0.13, 0.26]) {
      path([[px, -0.05], [px * 0.9, -1.5]], false);
      ctx.stroke();
    }
    // bow deck and thwarts
    path([[0.37, -1.6], [0.26, -1.82], [0.12, -2.0], [0, -2.1], [-0.12, -2.0], [-0.26, -1.82], [-0.37, -1.6]]);
    ctx.fillStyle = col('#e2c79c');
    ctx.fill();
    outline(0.6, 0.8);
    for (const ty of [-0.62, -1.2]) {
      path([[-0.47, ty], [0.47, ty], [0.47, ty - 0.085], [-0.47, ty - 0.085]]);
      ctx.fillStyle = col('#e2c79c');
      ctx.fill();
      outline(0.6, 0.8);
    }
    // fish box
    path([[-0.3, -0.78], [0.02, -0.78], [0.02, -1.08], [-0.3, -1.08]]);
    ctx.fillStyle = col('#f2f2ec');
    ctx.fill();
    outline(0.6, 0.8);
    path([[-0.3, -0.98], [0.02, -0.98], [0.02, -1.08], [-0.3, -1.08]]);
    ctx.fillStyle = col('#3f7fb8');
    ctx.fill();
    outline(0.5, 0.7);
    // rope coil in the bow
    v.boil = 0;
    {
      const [X, Y] = persp(0.12, -1.48);
      ctx.strokeStyle = col('#e8dcc0');
      ctx.lineWidth = 2 * u;
      for (const r of [0.07, 0.04]) {
        ctx.beginPath();
        ctx.ellipse(X, Y, r * S, r * S * 0.7, 0, 0, TAU);
        ctx.stroke();
      }
    }

    // rod and line out over the starboard side
    const [rx0, ry0] = persp(0.2, -0.36);
    const [rx1, ry1] = persp(1.0, -0.86);
    const dip = Math.sin(tw * 2.2) * 3 * u;
    ctx.strokeStyle = col('#3a2a1c');
    ctx.lineWidth = (v.outline > 2 ? 2.6 : 1.8) * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx0, ry0);
    ctx.quadraticCurveTo((rx0 + rx1) / 2, (ry0 + ry1) / 2 - 6 * u, rx1, ry1 + dip);
    ctx.stroke();
    ctx.strokeStyle = rgba(time === 'night' ? '#cfd8e8' : '#f6f6f0', v.lineOnly ? 0 : 0.8);
    ctx.lineWidth = 0.9 * u;
    ctx.beginPath();
    ctx.moveTo(rx1, ry1 + dip);
    ctx.lineTo(rx1 + 4 * u, ry1 + 0.3 * S);
    ctx.stroke();
    for (let k = 0; k < (v.lineOnly ? 0 : 2); k++) {
      const ph = (tw * 0.5 + k * 0.5) % 1;
      ctx.strokeStyle = rgba(p.crest, 0.7 * (1 - ph));
      ctx.lineWidth = (K === 'C' ? 1.8 : 1) * u;
      ctx.beginPath();
      ctx.ellipse(rx1 + 4 * u, ry1 + 0.3 * S, (3 + ph * 14) * u, (1.2 + ph * 5) * u, 0, 0, TAU);
      ctx.stroke();
    }

    // the fisher, seen from behind: jacket, arm, straw hat
    {
      const [X, Y] = persp(0.08, -0.33);
      if (B.low) {
        // from a low eye the fisher sits upright, back to us
        ctx.fillStyle = col('#2f5f8a');
        ctx.beginPath();
        ctx.roundRect(X - 0.17 * S, Y - 0.42 * S, 0.34 * S, 0.47 * S, 0.1 * S);
        ctx.fill();
        outline(0.8, 0.9);
        ctx.strokeStyle = col('#2f5f8a');
        ctx.lineWidth = 0.08 * S;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(X + 0.13 * S, Y - 0.3 * S);
        ctx.lineTo(rx0 + 0.02 * S, ry0);
        ctx.stroke();
        ctx.fillStyle = col('#c9a654');
        ctx.beginPath();
        ctx.ellipse(X, Y - 0.47 * S, 0.105 * S, 0.11 * S, 0, Math.PI, TAU);
        ctx.fill();
        outline(0.8, 0.9);
        ctx.fillStyle = col('#e6c878');
        ctx.beginPath();
        ctx.ellipse(X, Y - 0.46 * S, 0.2 * S, 0.05 * S, 0, 0, TAU);
        ctx.fill();
        outline(0.8, 0.9);
      } else {
        ctx.fillStyle = col('#2f5f8a');
        ctx.beginPath();
        ctx.ellipse(X, Y, 0.2 * S, 0.125 * S, 0, 0, TAU);
        ctx.fill();
        outline(0.8, 0.9);
        ctx.strokeStyle = col('#2f5f8a');
        ctx.lineWidth = 0.07 * S;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(X + 0.15 * S, Y - 0.02 * S);
        ctx.lineTo(rx0 + 0.02 * S, ry0);
        ctx.stroke();
        ctx.fillStyle = col('#e6c878');
        ctx.beginPath();
        ctx.ellipse(X, Y - 0.07 * S, 0.14 * S, 0.105 * S, 0, 0, TAU);
        ctx.fill();
        outline(0.8, 0.9);
        ctx.fillStyle = col('#c9a654');
        ctx.beginPath();
        ctx.ellipse(X, Y - 0.085 * S, 0.062 * S, 0.047 * S, 0, 0, TAU);
        ctx.fill();
        if (K !== 'E' && K !== 'B') {
          // the hat's own shade, one flat crescent
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(X, Y - 0.07 * S, 0.14 * S, 0.105 * S, 0, 0, TAU);
          ctx.clip();
          ctx.fillStyle = 'rgba(40,20,60,0.22)';
          ctx.beginPath();
          ctx.ellipse(X + 0.07 * S, Y - 0.03 * S, 0.14 * S, 0.105 * S, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // a work lamp on a short post (lit in the dark)
    {
      const [X, Y] = persp(-0.34, -1.32);
      ctx.strokeStyle = col('#4a3a2a');
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.lineTo(X, Y - 0.34 * S);
      ctx.stroke();
      const lit = time === 'night' && !v.lineOnly;
      ctx.fillStyle = lit ? '#fff3c8' : col('#e8e0c8');
      ctx.beginPath();
      ctx.arc(X, Y - 0.36 * S, 0.035 * S, 0, TAU);
      ctx.fill();
      if (lit) {
        const R = (K === 'D' ? 1.5 : 1.0) * S;
        if (K === 'C') {
          for (const [k, a] of [[0.5, 0.2], [0.28, 0.3]]) {
            ctx.fillStyle = `rgba(255,230,150,${a})`;
            ctx.beginPath();
            ctx.arc(X, Y - 0.36 * S, S * k, 0, TAU);
            ctx.fill();
          }
        } else {
          const g = ctx.createRadialGradient(X, Y - 0.36 * S, 0, X, Y - 0.36 * S, R);
          g.addColorStop(0, `rgba(255,225,150,${K === 'D' ? 0.7 : 0.5})`);
          g.addColorStop(0.3, 'rgba(255,215,130,0.14)');
          g.addColorStop(1, 'rgba(255,215,130,0)');
          ctx.fillStyle = g;
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillRect(X - R, Y - 0.36 * S - R, R * 2, R * 2);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    }
    v.boil = savedBoil;
    ctx.restore();
  }

  // ------------------------------------------------------------------ what lies over the whole picture
  function post(ctx, W, H, vid, time) {
    const v = V[vid];
    const K = v.like || vid;
    const hz = H * HZ;
    if (v.grain) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = v.grain;
      ctx.fillStyle = ctx.createPattern(grain(), 'repeat');
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (K === 'D') {
      const p = v.pal[time];
      const body = time === 'night' ? { x: MOON.x * W, y: MOON.y * H * (HZ / 0.44) } : SUN[time] ? { x: SUN[time].x * W, y: hz + SUN[time].y * H } : null;
      if (body) {
        // bloom, a streak across the lens, and ghosts on the line through the middle of the picture
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(body.x, body.y, 0, body.x, body.y, H * 0.75);
        g.addColorStop(0, rgba(p.body, time === 'night' ? 0.16 : 0.2));
        g.addColorStop(1, rgba(p.body, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        const sg = ctx.createLinearGradient(body.x - W * 0.42, 0, body.x + W * 0.42, 0);
        sg.addColorStop(0, rgba(p.body, 0));
        sg.addColorStop(0.5, rgba(p.body, time === 'night' ? 0.3 : 0.6));
        sg.addColorStop(1, rgba(p.body, 0));
        ctx.fillStyle = sg;
        ctx.fillRect(body.x - W * 0.42, body.y - H * 0.004, W * 0.84, H * 0.008);
        if (time !== 'night') {
          for (const [k, r, a] of [[0.45, 0.014, 0.12], [0.8, 0.03, 0.06], [1.25, 0.02, 0.08], [1.6, 0.05, 0.04]]) {
            const fx = body.x + (W / 2 - body.x) * k * 2;
            const fy = body.y + (H / 2 - body.y) * k * 2;
            ctx.fillStyle = rgba(k > 1 ? '#a0d0ff' : '#ffd0a0', a);
            ctx.beginPath();
            ctx.arc(fx, fy, r * H, 0, TAU);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      // darker corners draw the eye in
      const vg = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.45, W / 2, H * 0.52, H * 1.05);
      vg.addColorStop(0, 'rgba(0,0,20,0)');
      vg.addColorStop(1, 'rgba(0,0,20,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
    if (K === 'E') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,255,255,0.1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ------------------------------------------------------------------ a stand-in instrument window, to judge how the picture sits beside the instruments
  let panelCache = null;
  function panel(W, H) {
    const key = `${W}x${H}`;
    if (panelCache && panelCache.key === key) return panelCache.c;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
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

  // ------------------------------------------------------------------ one frame
  function draw(ctx, W, H, vid, time, t, opts = {}) {
    const v = V[vid];
    HZ = v.hz || 0.44;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (v.draw) {
      v.draw(ctx, W, H, time, t, vid);
    } else {
      ctx.drawImage(background(W, H, vid, time), 0, 0);
      (v.sea || drawSea)(ctx, W, H, vid, time, t);
      if (!v.noFar) drawFarBoat(ctx, W, H, vid, time, t);
      drawBirds(ctx, W, H, vid, time, t);
      (v.boatDraw || drawBoat)(ctx, W, H, vid, time, t);
      (v.post || post)(ctx, W, H, vid, time, t);
    }
    if (opts.panel) ctx.drawImage(panel(W, H), 0, 0);
  }

  window.Anime = {
    draw,
    TIMES: ['morning', 'day', 'evening', 'night'],
    VARIANTS: ['A', 'B', 'C', 'D', 'E'],
    // for the further patterns in more.js
    _: { TAU, V, SUN, MOON, ISL_FAR, ISL_NEAR, CLOUDS, h1, h2, lerp, clamp, rgb, mix, rgba, mixHex, rampHex, dab, grain, tempCanvas, ridgePath, cloudBlobs, background, bandY, bandOf, waveY, wavePath, ride, drawSea, drawFarBoat, drawBirds, drawBoat, post, hz: () => HZ, setHz: (h) => { HZ = h; } },
  };
})();
