/* 景色の見本：3つの画風 × 4つの時間。Canvas 2D だけで描く（絵の素材なし）。
   Scenes.draw(ctx, W, H, style, time, t, opts)  style: 1|2|3, time: 'morning'|'day'|'evening'|'night', t: seconds */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const HZ = 0.44; // horizon, fraction of the height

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
    const c = [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], t)));
    return alpha == null ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }
  const rgba = (hex, a) => mix(hex, hex, 0, a);
  function mixHex(a, b, t) {
    const A = rgb(a);
    const B = rgb(b);
    return '#' + [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], t)).toString(16).padStart(2, '0')).join('');
  }

  // ------------------------------------------------------------------ palettes
  // sky: stops from the top of the picture (0) to the horizon (1)
  const PAL = {
    1: {
      morning: { sky: [[0, '#24467a'], [0.45, '#7fa9c6'], [0.8, '#f0c6a4'], [1, '#f6dfb0']], sun: { x: 0.31, y: -0.012, r: 0.05, c: '#e2533a' }, seaFar: '#5d86a0', seaNear: '#1d3e60', crest: '#f6ecd8', path: '#f3b48c', islFar: '#6f8fae', islNear: '#274262', line: '#16233f', cloud: '#f4d2ae', cloudSh: '#cf9a94', tint: ['#f0b08a', 0.1], dark: 0 },
      day: { sky: [[0, '#235f9c'], [0.5, '#6ea9d2'], [0.85, '#cfe3e6'], [1, '#e9efe0']], sun: null, seaFar: '#4b8fb0', seaNear: '#134a6c', crest: '#f8f2e2', path: null, islFar: '#84a8be', islNear: '#2d5c58', line: '#14263f', cloud: '#f7f0e0', cloudSh: '#b7c8d6', tint: ['#ffffff', 0], dark: 0 },
      evening: { sky: [[0, '#2c2f63'], [0.4, '#7a5a86'], [0.72, '#e08a66'], [1, '#f7c25a']], sun: { x: 0.7, y: -0.02, r: 0.055, c: '#f1832a' }, seaFar: '#8a6a80', seaNear: '#23284f', crest: '#fbe3c0', path: '#f6b25a', islFar: '#5a4f78', islNear: '#231f40', line: '#150f2c', cloud: '#f2a070', cloudSh: '#8a4f72', tint: ['#f0903c', 0.18], dark: 0.12 },
      night: { sky: [[0, '#070f26'], [0.55, '#122446'], [1, '#2b4669']], moon: { x: 0.73, y: 0.15, r: 0.042, c: '#f4e8b6' }, seaFar: '#17304f', seaNear: '#060f22', crest: '#b8c6c8', path: '#d9d3a0', islFar: '#0f2038', islNear: '#050b1a', line: '#02060f', cloud: '#22385a', cloudSh: '#101e38', tint: ['#0b1530', 0.5], dark: 0.35 },
    },
    2: {
      morning: { sky: [[0, '#a9c3df'], [0.5, '#f1d3c6'], [1, '#fbe6ba']], sun: { x: 0.31, y: -0.01, r: 0.045, c: '#f39a6a' }, seaFar: '#b4cdd6', seaNear: '#6f9db6', crest: '#fbf6ea', path: '#fbd0a8', islFar: '#9db0c2', islNear: '#6c8a9c', line: '#5b5a66', cloud: '#fffaf0', cloudSh: '#e3b8b4', tint: ['#f6c8a8', 0.08], dark: 0 },
      day: { sky: [[0, '#8fc2e6'], [0.6, '#c4e2f0'], [1, '#eef6ee']], sun: null, seaFar: '#9fd0d8', seaNear: '#3f8eae', crest: '#fdfaf0', path: null, islFar: '#9fc0b4', islNear: '#5f8f7c', line: '#55606a', cloud: '#fffdf6', cloudSh: '#b9cfe0', tint: ['#ffffff', 0], dark: 0 },
      evening: { sky: [[0, '#a99acb'], [0.5, '#f0b3a4'], [1, '#fbd68e']], sun: { x: 0.7, y: -0.015, r: 0.05, c: '#f59a4a' }, seaFar: '#d7a9b4', seaNear: '#6c6a9c', crest: '#fff3dc', path: '#fbcb86', islFar: '#9a86ac', islNear: '#5c5080', line: '#4c4460', cloud: '#fde0c0', cloudSh: '#b88aa8', tint: ['#f4a868', 0.14], dark: 0.05 },
      night: { sky: [[0, '#2b3a6c'], [0.6, '#4a5f96'], [1, '#7084b0']], moon: { x: 0.73, y: 0.15, r: 0.04, c: '#fffbe6' }, seaFar: '#4f6c9c', seaNear: '#1f2f5c', crest: '#dfe8f4', path: '#f4f0d0', islFar: '#33477a', islNear: '#1c2a52', line: '#141c3a', cloud: '#6d7fae', cloudSh: '#3a4a7a', tint: ['#2b3a6c', 0.4], dark: 0.2 },
    },
    3: {
      morning: { sky: [[0, '#3672c8'], [0.5, '#8fc0ee'], [0.82, '#ffd9b0'], [1, '#fff0c8']], sun: { x: 0.31, y: -0.01, r: 0.035, c: '#fff6d8' }, seaFar: '#6fb4dc', seaNear: '#1a5ea4', crest: '#ffffff', path: '#ffe9b0', islFar: '#7fa6cf', islNear: '#35628f', line: '#1c355c', cloud: '#fff4e6', cloudSh: '#f0a6a0', tint: ['#ffd0a0', 0.1], dark: 0 },
      day: { sky: [[0, '#0f5cc0'], [0.55, '#3f9be6'], [1, '#a8e0f8']], sun: null, seaFar: '#48b0e0', seaNear: '#0b58a8', crest: '#ffffff', path: null, islFar: '#74acd0', islNear: '#2f7a6a', line: '#123a66', cloud: '#ffffff', cloudSh: '#b3cfee', tint: ['#ffffff', 0], dark: 0 },
      evening: { sky: [[0, '#231f6a'], [0.42, '#7a3f8f'], [0.75, '#ff7f52'], [1, '#ffd36c']], sun: { x: 0.7, y: -0.012, r: 0.038, c: '#fff2c0' }, seaFar: '#d0705f', seaNear: '#2a2468', crest: '#ffe6c0', path: '#ffc060', islFar: '#6a3f78', islNear: '#2a1c4c', line: '#1a1038', cloud: '#ff9a6a', cloudSh: '#6a3a80', tint: ['#ff8a3c', 0.2], dark: 0.15 },
      night: { sky: [[0, '#030820'], [0.6, '#0b2260'], [1, '#1f4a94']], moon: { x: 0.73, y: 0.15, r: 0.036, c: '#fffff0' }, seaFar: '#0f3a80', seaNear: '#020c2a', crest: '#bfe0ff', path: '#cfe6ff', islFar: '#0a1c48', islNear: '#030a20', line: '#01050f', cloud: '#1a3270', cloudSh: '#0a1840', tint: ['#06103a', 0.5], dark: 0.35 },
    },
  };

  const ISL_FAR = [{ x: 0.13, w: 0.11, h: 0.05, s: 11 }, { x: 0.52, w: 0.15, h: 0.03, s: 12 }, { x: 0.93, w: 0.12, h: 0.062, s: 13 }];
  const ISL_NEAR = [{ x: 0.9, w: 0.13, h: 0.105, s: 21 }, { x: 0.035, w: 0.075, h: 0.05, s: 22 }];

  function ridgePath(ctx, W, H, isl, wob) {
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
      let y = ph * env * (0.62 + 0.24 * Math.sin(u * 6.5 + a) + 0.14 * Math.sin(u * 15 + b));
      if (wob) y += wob * (h2(isl.s, i) - 0.5);
      ctx.lineTo(cx - hw + 2 * hw * u, hz - Math.max(0, y));
    }
    ctx.lineTo(cx + hw, hz);
    ctx.closePath();
  }

  function skyGradient(ctx, H, p) {
    const g = ctx.createLinearGradient(0, 0, 0, H * HZ);
    for (const [s, c] of p.sky) g.addColorStop(s, c);
    return g;
  }

  let grainTile = null;
  function grain() {
    if (grainTile) return grainTile;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const img = x.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      // paper fibres: fine noise plus faint horizontal streaks
      const row = h1(((i / 256) | 0) * 3 + 7) * 7;
      const v = 232 + h1(i * 2 + 1) * 23 - row;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v - 6;
      img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grainTile = c;
    return c;
  }

  // ------------------------------------------------------------------ static background (sky, sun/moon, clouds, islands)
  const bgCache = new Map();
  function background(W, H, style, time) {
    const key = `${W}x${H}:${style}:${time}`;
    let c = bgCache.get(key);
    if (c) return c;
    if (bgCache.size > 14) bgCache.clear();
    c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const p = PAL[style][time];
    const hz = H * HZ;
    const u = H / 540;
    ctx.fillStyle = style === 2 ? '#fbf6ea' : p.sky[p.sky.length - 1][1];
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = skyGradient(ctx, H, p);
    if (style === 2) ctx.globalAlpha = 0.92;
    ctx.fillRect(0, 0, W, hz + 2);
    ctx.globalAlpha = 1;

    if (style === 2) {
      // washes: uneven pools of pigment, and patches where the paper shows
      for (let i = 0; i < 26; i++) {
        const x = h2(i, 1) * W;
        const y = h2(i, 2) * hz;
        const r = (60 + h2(i, 3) * 150) * u;
        const col = i % 3 === 0 ? '#fffdf4' : p.sky[Math.min(p.sky.length - 1, (h2(i, 4) * p.sky.length) | 0)][1];
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(col, i % 3 === 0 ? 0.3 : 0.22));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }

    // stars
    if (time === 'night') {
      const n = style === 3 ? 420 : style === 1 ? 70 : 110;
      for (let i = 0; i < n; i++) {
        let x = h2(i, 5) * W;
        let y = Math.pow(h2(i, 6), 1.3) * hz * 0.92;
        if (style === 3 && i % 2 === 0) {
          // a band of thicker stars across the sky
          const t = h2(i, 8);
          x = t * W;
          y = clamp(hz * (0.08 + 0.5 * t) + (h2(i, 9) - 0.5) * hz * 0.22, 0, hz * 0.9);
        }
        const r = (style === 3 ? 0.4 + h2(i, 7) * 1.1 : 0.7 + h2(i, 7) * 0.9) * u;
        ctx.fillStyle = rgba(style === 1 ? '#f3e9c0' : '#ffffff', 0.35 + h2(i, 10) * 0.6);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
    }

    // sun / moon
    const body = p.sun || p.moon;
    if (body) {
      const bx = body.x * W;
      const by = p.sun ? hz + body.y * H : body.y * H;
      const br = body.r * H;
      if (style === 1) {
        if (p.moon) {
          const g = ctx.createRadialGradient(bx, by, br, bx, by, br * 3.2);
          g.addColorStop(0, rgba(body.c, 0.22));
          g.addColorStop(1, rgba(body.c, 0));
          ctx.fillStyle = g;
          ctx.fillRect(bx - br * 4, by - br * 4, br * 8, br * 8);
        }
        ctx.fillStyle = body.c;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TAU);
        ctx.fill();
      } else if (style === 2) {
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br * 3.4);
        g.addColorStop(0, rgba(body.c, 0.95));
        g.addColorStop(0.28, rgba(body.c, 0.8));
        g.addColorStop(0.42, rgba(body.c, 0.3));
        g.addColorStop(1, rgba(body.c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(bx - br * 4, by - br * 4, br * 8, br * 8);
      } else {
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br * 9);
        g.addColorStop(0, rgba('#ffffff', 1));
        g.addColorStop(0.1, rgba(body.c, 0.95));
        g.addColorStop(0.2, rgba(body.c, 0.42));
        g.addColorStop(0.5, rgba(body.c, 0.12));
        g.addColorStop(1, rgba(body.c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, hz + 2);
      }
    }

    // clouds
    if (style === 1) {
      // long flat streaks, each a few stacked bars, with a darker lower edge
      const list = time === 'day' ? [[0.2, 0.2, 0.3], [0.62, 0.11, 0.24], [0.8, 0.3, 0.3], [0.42, 0.34, 0.2]] : [[0.24, 0.26, 0.3], [0.68, 0.17, 0.28], [0.5, 0.33, 0.34], [0.86, 0.36, 0.18]];
      list.forEach(([cx, cy, cw], ci) => {
        const bars = 3 + ((h2(ci, 30) * 3) | 0);
        for (let pass = 0; pass < 2; pass++) {
          ctx.fillStyle = pass === 0 ? p.cloudSh : p.cloud;
          for (let b = 0; b < bars; b++) {
            const bw = cw * W * (0.45 + h2(ci * 9 + b, 31) * 0.55);
            const bh = (7 + h2(ci * 9 + b, 32) * 6) * u;
            const x = cx * W + (h2(ci * 9 + b, 33) - 0.5) * cw * W * 0.5 - bw / 2;
            const y = cy * hz + b * 6.5 * u + (pass === 0 ? 3 * u : 0);
            ctx.beginPath();
            ctx.roundRect(x, y, bw, bh, bh / 2);
            ctx.fill();
          }
        }
      });
    } else if (style === 2) {
      const list = time === 'day' ? [[0.2, 0.3, 0.14], [0.6, 0.2, 0.17], [0.84, 0.42, 0.1]] : time === 'night' ? [[0.2, 0.3, 0.14], [0.47, 0.5, 0.12]] : [[0.22, 0.34, 0.13], [0.62, 0.24, 0.15], [0.86, 0.46, 0.09]];
      list.forEach(([cx, cy, cw], ci) => {
        for (let pass = 0; pass < 2; pass++) {
          for (let b = 0; b < 9; b++) {
            const x = cx * W + (h2(ci * 11 + b, 40) - 0.5) * cw * W * 1.6;
            const y = cy * hz + (h2(ci * 11 + b, 41) - 0.5) * 24 * u + (pass === 0 ? 12 * u : 0);
            const r = (26 + h2(ci * 11 + b, 42) * 34) * u;
            const col = pass === 0 ? p.cloudSh : p.cloud;
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, rgba(col, pass === 0 ? 0.3 : 0.85));
            g.addColorStop(0.6, rgba(col, pass === 0 ? 0.16 : 0.5));
            g.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = g;
            ctx.fillRect(x - r, y - r, r * 2, r * 2);
          }
        }
      });
    } else {
      // towering clouds with a flat base, lit from above
      const list = time === 'night' ? [[0.2, 0.9, 0.14, 0.4]] : [[0.2, 0.93, 0.2, 0.62], [0.6, 0.95, 0.12, 0.3], [0.83, 0.92, 0.09, 0.22]];
      list.forEach(([cx, base, cw, ch], ci) => {
        const t = document.createElement('canvas');
        t.width = W;
        t.height = Math.ceil(hz);
        const x = t.getContext('2d');
        const by = base * hz;
        const blobs = [];
        for (let b = 0; b < 46; b++) {
          const fx = h2(ci * 13 + b, 50) - 0.5;
          const up = Math.pow(h2(ci * 13 + b, 51), 0.9) * (1 - Math.abs(fx) * 1.5);
          blobs.push({ x: cx * W + fx * cw * W * 2, y: by - Math.max(0, up) * ch * hz, r: (16 + h2(ci * 13 + b, 52) * 30) * u * (0.7 + cw * 2.2) });
        }
        x.fillStyle = p.cloud;
        for (const b of blobs) {
          x.beginPath();
          x.arc(b.x, b.y, b.r, 0, TAU);
          x.fill();
        }
        // shade: the lower part of the cloud, and the underside of some puffs
        x.globalCompositeOperation = 'source-atop';
        const sg = x.createLinearGradient(0, by - ch * hz * 0.55, 0, by);
        sg.addColorStop(0, rgba(p.cloudSh, 0));
        sg.addColorStop(1, rgba(p.cloudSh, 0.9));
        x.fillStyle = sg;
        x.fillRect(0, 0, W, hz);
        for (let k = 0; k < blobs.length; k += 3) {
          const b = blobs[k];
          const pg = x.createRadialGradient(b.x - b.r * 0.2, b.y - b.r * 0.5, b.r * 0.7, b.x, b.y, b.r * 1.25);
          pg.addColorStop(0, rgba(p.cloudSh, 0));
          pg.addColorStop(1, rgba(p.cloudSh, 0.35));
          x.fillStyle = pg;
          x.beginPath();
          x.arc(b.x, b.y, b.r * 1.25, 0, TAU);
          x.fill();
        }
        x.globalCompositeOperation = 'destination-out';
        x.fillRect(0, by, W, hz);
        ctx.globalAlpha = time === 'night' ? 0.55 : 1;
        ctx.drawImage(t, 0, 0);
        ctx.globalAlpha = 1;
      });
      // haze on the horizon
      const g = ctx.createLinearGradient(0, hz - 26 * u, 0, hz);
      g.addColorStop(0, rgba(p.sky[p.sky.length - 1][1], 0));
      g.addColorStop(1, rgba(p.sky[p.sky.length - 1][1], 0.85));
      ctx.fillStyle = g;
      ctx.fillRect(0, hz - 26 * u, W, 26 * u);
    }

    // islands
    for (const [list, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of list) {
        if (style === 2) {
          ctx.save();
          ctx.shadowColor = rgba(col, 0.55);
          ctx.shadowBlur = 10 * u;
          ridgePath(ctx, W, H, isl, 3 * u);
          ctx.fillStyle = rgba(col, far ? 0.5 : 0.72);
          ctx.fill();
          ctx.restore();
          ridgePath(ctx, W, H, isl, 3 * u);
          ctx.strokeStyle = rgba(col, 0.45);
          ctx.lineWidth = 1.2 * u;
          ctx.stroke();
        } else if (style === 1) {
          ridgePath(ctx, W, H, isl, 0);
          ctx.fillStyle = col;
          ctx.fill();
          if (!far) {
            // a lighter upper face, as a second block
            ctx.save();
            ridgePath(ctx, W, H, isl, 0);
            ctx.clip();
            ctx.fillStyle = mix(col, p.islFar, 0.45);
            ctx.beginPath();
            ctx.ellipse((isl.x - isl.w * 0.3) * W, hz - isl.h * H * 0.9, isl.w * W * 0.8, isl.h * H * 0.5, -0.2, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
          ridgePath(ctx, W, H, isl, 0);
          ctx.strokeStyle = rgba(p.line, 0.75);
          ctx.lineWidth = 1.1 * u;
          ctx.stroke();
        } else {
          ridgePath(ctx, W, H, isl, 0);
          const g = ctx.createLinearGradient(0, hz - isl.h * H, 0, hz);
          g.addColorStop(0, mix(col, '#ffffff', far ? 0.12 : 0.18));
          g.addColorStop(1, mix(col, p.sky[p.sky.length - 1][1], far ? 0.5 : 0.15));
          ctx.fillStyle = g;
          ctx.fill();
        }
      }
    }
    bgCache.set(key, c);
    return c;
  }

  // ------------------------------------------------------------------ sea
  const BANDS = 15;
  function bandY(i, H) {
    const hz = H * HZ;
    return hz + (H - hz) * Math.pow(i / BANDS, 1.75);
  }
  function waveY(i, x, t, H, W) {
    const p = i / BANDS;
    const u = H / 540;
    const amp = (0.6 + 7.5 * p * p) * u;
    const L = (38 + 190 * p) * u;
    const dir = i % 2 ? 1 : -0.7;
    const sh = t * (6 + 34 * p) * u * dir + h1(i) * 500;
    return bandY(i, H) + amp * Math.sin(((x + sh) / L) * TAU) + amp * 0.45 * Math.sin(((x * 1.9 - sh * 1.4) / L) * TAU + i);
  }
  function wavePath(ctx, i, t, W, H, close) {
    const step = Math.max(6, W / 160);
    ctx.beginPath();
    ctx.moveTo(-4, waveY(i, -4, t, H, W));
    for (let x = 0; x <= W + step; x += step) ctx.lineTo(x, waveY(i, x, t, H, W));
    if (close) {
      ctx.lineTo(W + 4, H + 4);
      ctx.lineTo(-4, H + 4);
      ctx.closePath();
    }
  }

  function drawSea(ctx, W, H, style, time, t) {
    const p = PAL[style][time];
    const hz = H * HZ;
    const u = H / 540;
    const g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, p.seaFar);
    g.addColorStop(1, p.seaNear);
    ctx.fillStyle = g;
    ctx.fillRect(0, hz, W, H - hz);
    if (style === 2) {
      // the paper shows through near the horizon
      const w = ctx.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.35);
      w.addColorStop(0, 'rgba(255,252,240,0.55)');
      w.addColorStop(1, 'rgba(255,252,240,0)');
      ctx.fillStyle = w;
      ctx.fillRect(0, hz, W, (H - hz) * 0.35);
    }

    const body = p.sun || p.moon;
    for (let i = 1; i < BANDS; i++) {
      const q = i / BANDS;
      const base = mixHex(p.seaFar, p.seaNear, q);
      if (style === 1) {
        wavePath(ctx, i, t, W, H, true);
        ctx.fillStyle = i % 2 ? mix(base, '#ffffff', 0.07) : mix(base, p.line, 0.16);
        ctx.fill();
        wavePath(ctx, i, t, W, H, false);
        ctx.strokeStyle = rgba(p.line, 0.28 + 0.3 * q);
        ctx.lineWidth = (0.7 + q * 0.9) * u;
        ctx.stroke();
      } else if (style === 2) {
        const Lw = (38 + 190 * q) * u;
        const dirw = i % 2 ? 1 : -0.7;
        const shw = t * (6 + 34 * q) * u * dirw + h1(i) * 500;
        ctx.lineCap = 'round';
        wavePath(ctx, i, t, W, H, false);
        ctx.setLineDash([Lw * (0.7 + h1(i + 3) * 0.6), Lw * (0.5 + h1(i + 9) * 0.5), Lw * 0.35, Lw * 0.6]);
        ctx.lineDashOffset = shw;
        ctx.strokeStyle = rgba(i % 2 ? p.seaNear : '#fffdf4', i % 2 ? 0.12 + 0.12 * q : 0.14 + 0.08 * q);
        ctx.lineWidth = (4 + 13 * q) * u;
        ctx.stroke();
        wavePath(ctx, i, t, W, H, false);
        ctx.setLineDash([Lw * 0.9, Lw * 0.3, Lw * 0.5, Lw * 0.45]);
        ctx.lineDashOffset = shw + Lw * 0.4;
        ctx.strokeStyle = rgba(p.seaNear, 0.14 + 0.2 * q);
        ctx.lineWidth = (0.8 + 1.2 * q) * u;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        wavePath(ctx, i, t, W, H, true);
        ctx.fillStyle = i % 2 ? rgba('#ffffff', 0.035 + 0.02 * q) : rgba(p.line, 0.05 + 0.05 * q);
        ctx.fill();
      }

      // crests: short strokes on the tops of the nearer waves
      if (q > 0.22) {
        const L = (38 + 190 * q) * u;
        const n = Math.ceil(W / L) + 2;
        for (let k = -1; k < n; k++) {
          const seed = h2(i, k);
          if (seed < (style === 3 ? 0.62 : 0.45)) continue;
          const dir = i % 2 ? 1 : -0.7;
          const sh = t * (6 + 34 * q) * u * dir + h1(i) * 500;
          let x = (k + 0.75) * L - (sh % L);
          x += (seed - 0.7) * L * 0.5;
          const y = waveY(i, x, t, H, W);
          const len = L * (0.16 + seed * 0.16);
          const life = 0.5 + 0.5 * Math.sin(t * (0.6 + seed) + seed * 40);
          ctx.beginPath();
          ctx.moveTo(x - len, y + 1.5 * u);
          ctx.quadraticCurveTo(x, y - (1.5 + 3 * q) * u, x + len, y + 1.5 * u);
          if (style === 1) {
            ctx.strokeStyle = rgba(p.crest, 0.5 + 0.4 * life);
            ctx.lineWidth = (1 + 2.2 * q) * u;
          } else if (style === 2) {
            ctx.strokeStyle = rgba(p.crest, 0.35 + 0.4 * life);
            ctx.lineWidth = (2 + 5 * q) * u;
          } else {
            ctx.strokeStyle = rgba(p.crest, (0.25 + 0.5 * life) * (time === 'night' ? 0.5 : 1));
            ctx.lineWidth = (0.8 + 1.6 * q) * u;
          }
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // the sun's or moon's road on the water
      if (body && p.path) {
        const bx = body.x * W;
        const y = bandY(i, H);
        const half = (10 + 150 * q * q) * u * (style === 3 ? 1.25 : 1);
        if (style === 1) {
          const n = 2 + ((q * 5) | 0);
          for (let k = 0; k < n; k++) {
            const s = h2(i * 31 + k, 60);
            const wob = Math.sin(t * (0.8 + s) + s * 30);
            const x = bx + (s - 0.5) * half * 1.6 + wob * 4 * u;
            const len = half * (0.25 + s * 0.5);
            ctx.strokeStyle = rgba(p.path, 0.55 + 0.3 * wob);
            ctx.lineWidth = (1.4 + 2.6 * q) * u;
            ctx.beginPath();
            ctx.moveTo(x - len / 2, y + k * 2.5 * u);
            ctx.lineTo(x + len / 2, y + k * 2.5 * u);
            ctx.stroke();
          }
        } else if (style === 2) {
          const gg = ctx.createRadialGradient(bx, y, 0, bx, y, half * 1.3);
          gg.addColorStop(0, rgba(p.path, 0.22));
          gg.addColorStop(1, rgba(p.path, 0));
          ctx.fillStyle = gg;
          ctx.fillRect(bx - half * 1.3, y - half * 0.4, half * 2.6, half * 0.8);
        } else {
          const n = 5 + ((q * 16) | 0);
          for (let k = 0; k < n; k++) {
            const s = h2(i * 37 + k, 61);
            const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (2 + s * 5) + s * 90), 3);
            const off = (h2(i * 37 + k, 62) - 0.5) * 2;
            const x = bx + off * Math.abs(off) * half;
            const yy = y + h2(i * 37 + k, 63) * (bandY(i + 1, H) - y);
            ctx.fillStyle = rgba(k % 3 ? p.path : '#ffffff', 0.25 + 0.75 * tw);
            ctx.fillRect(x - (3 + 9 * q) * u, yy, (6 + 18 * q) * u, (1 + 1.4 * q) * u);
          }
        }
      }
    }
    if (style === 3) {
      // a bright line where the sea meets the sky
      ctx.fillStyle = rgba('#ffffff', time === 'night' ? 0.12 : 0.4);
      ctx.fillRect(0, hz - 0.5 * u, W, 1.2 * u);
    } else if (style === 1) {
      ctx.fillStyle = rgba(p.line, 0.55);
      ctx.fillRect(0, hz - 0.5 * u, W, 1 * u);
    }
  }

  // ------------------------------------------------------------------ things on the sea: another boat, a bird flock
  function drawFarBoat(ctx, W, H, style, time, t) {
    const p = PAL[style][time];
    const u = H / 540;
    const x = 0.235 * W;
    const y = H * HZ + 1.5 * u + Math.sin(t * 1.1) * 0.8 * u;
    const s = 15 * u;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 0.9) * 0.03);
    const col = style === 2 ? rgba(p.islNear, 0.85) : mix(p.islNear, p.line, 0.5);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.22);
    ctx.lineTo(s * 1.15, -s * 0.3);
    ctx.lineTo(s * 0.85, s * 0.12);
    ctx.lineTo(-s * 0.85, s * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-s * 0.55, -s * 0.62, s * 0.6, s * 0.42);
    ctx.fillRect(s * 0.2, -s * 1.1, s * 0.06, s * 0.85);
    if (time === 'night') {
      for (let k = 0; k < 3; k++) {
        const lx = -s * 0.5 + k * s * 0.5;
        const g = ctx.createRadialGradient(lx, -s * 0.85, 0, lx, -s * 0.85, s * 1.3);
        g.addColorStop(0, 'rgba(255,250,220,0.95)');
        g.addColorStop(0.15, 'rgba(255,240,190,0.5)');
        g.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = g;
        ctx.fillRect(lx - s * 1.3, -s * 2.2, s * 2.6, s * 2.6);
      }
    }
    ctx.restore();
    if (time === 'night') {
      for (let k = 0; k < 6; k++) {
        const w = (10 + k * 5) * u * (0.7 + 0.3 * Math.sin(t * 2 + k));
        ctx.fillStyle = `rgba(255,240,190,${0.4 - k * 0.05})`;
        ctx.fillRect(x - w / 2, y + (4 + k * 4) * u, w, 1.4 * u);
      }
    }
  }

  function drawBirds(ctx, W, H, style, time, t) {
    if (time === 'night') return;
    const p = PAL[style][time];
    const u = H / 540;
    const cx = 0.66 * W;
    const cy = H * HZ - 0.045 * H;
    // the sea boiling under the flock
    for (let k = 0; k < 16; k++) {
      const s = h2(k, 70);
      const on = Math.sin(t * (3 + s * 4) + s * 50);
      if (on < 0.1) continue;
      const x = cx + (h2(k, 71) - 0.5) * 0.085 * W;
      const y = H * HZ + (3 + h2(k, 72) * 11) * u;
      ctx.fillStyle = rgba(p.crest, 0.5 + 0.4 * on);
      ctx.fillRect(x, y, (3 + s * 6) * u, 1.3 * u);
    }
    for (let k = 0; k < 15; k++) {
      const s = h2(k, 73);
      const a = t * (0.35 + s * 0.4) * (k % 2 ? 1 : -1) + s * TAU;
      const rx = (0.012 + h2(k, 74) * 0.045) * W;
      const ry = (0.006 + h2(k, 75) * 0.032) * H;
      const x = cx + Math.cos(a) * rx;
      const dive = k % 5 === 0 ? Math.max(0, Math.sin(t * 0.9 + s * 9)) * 0.03 * H : 0;
      const y = cy + Math.sin(a) * ry - h2(k, 76) * 0.02 * H + dive;
      const w = (4.5 + s * 4) * u;
      const flap = Math.sin(t * (7 + s * 4) + s * 20) * 0.55;
      ctx.strokeStyle = style === 3 ? (time === 'day' || time === 'morning' ? rgba('#ffffff', 0.95) : rgba(p.line, 0.9)) : style === 2 ? rgba(p.line, 0.6) : rgba(p.line, 0.9);
      ctx.lineWidth = (style === 2 ? 1.5 : 1.2) * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - w, y - w * flap);
      ctx.quadraticCurveTo(x - w * 0.45, y - w * (0.35 + flap * 0.4), x, y);
      ctx.quadraticCurveTo(x + w * 0.45, y - w * (0.35 + flap * 0.4), x + w, y - w * flap);
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------------ the player's boat (a small 和船 seen from astern and above)
  function drawBoat(ctx, W, H, style, time, t) {
    const p = PAL[style][time];
    const u = H / 540;
    const S = 0.2 * H; // one unit of the boat's own coordinates
    const cx = 0.5 * W;
    const cy = 0.955 * H;
    const tintC = p.tint[0];
    const tintK = p.tint[1];
    const col = (hex) => {
      let c = mixHex(hex, tintC, tintK);
      if (p.dark) c = mixHex(c, '#000010', p.dark);
      return style === 2 ? mixHex(c, '#fff8ea', 0.22) : c;
    };
    const persp = (x, y) => {
      const k = 1 - 0.2 * (-y / 2.12);
      return [x * S * k, y * S * 0.74];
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
    const outline = (w = 1.2, a = 0.9) => {
      if (style === 3) return;
      ctx.strokeStyle = rgba(p.line, style === 2 ? a * 0.55 : a);
      ctx.lineWidth = w * u * (style === 2 ? 1.1 : 1);
      ctx.lineJoin = 'round';
      ctx.stroke();
    };

    ctx.save();
    ctx.translate(cx, cy + Math.sin(t * 1.3) * 2.2 * u);
    ctx.rotate(Math.sin(t * 0.9 + 1) * 0.022);

    // foam round the hull
    for (let k = 0; k < 22; k++) {
      const s = h2(k, 80);
      const sideSign = k % 2 ? 1 : -1;
      const yy = -s * 1.7;
      const [X, Y] = persp(sideSign * (0.56 + 0.07 * Math.sin(t * 1.5 + k)), yy);
      const life = 0.5 + 0.5 * Math.sin(t * (1 + s * 2) + k);
      ctx.strokeStyle = rgba(p.crest, (style === 2 ? 0.35 : 0.5) + 0.35 * life);
      ctx.lineWidth = (style === 2 ? 3.2 : 1.6) * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X, Y);
      ctx.quadraticCurveTo(X + sideSign * 7 * u, Y + 4 * u, X + sideSign * (8 + s * 12) * u, Y + (10 + s * 6) * u);
      ctx.stroke();
    }

    // stern board
    path([[-0.4, 0], [0.4, 0], [0.33, 0.2], [-0.33, 0.2]]);
    ctx.fillStyle = col('#3b2f2a');
    ctx.fill();
    outline();
    // outboard motor
    ctx.fillStyle = col('#2c3338');
    ctx.beginPath();
    ctx.roundRect(-0.085 * S, -0.05 * S, 0.17 * S, 0.24 * S, 0.03 * S);
    ctx.fill();
    outline(1);
    ctx.fillStyle = col('#c8472f');
    ctx.fillRect(-0.085 * S, -0.012 * S, 0.17 * S, 0.035 * S);

    // gunwale and deck
    path(hull);
    ctx.fillStyle = col('#d9b98a');
    ctx.fill();
    outline(1.4);
    path(inset(0.055));
    ctx.fillStyle = col('#a9825a');
    ctx.fill();
    outline(0.9, 0.6);
    if (style === 3) {
      // light from the upper left: a bright port gunwale and a shaded starboard side of the deck
      ctx.save();
      path(inset(0.055));
      ctx.clip();
      ctx.fillStyle = 'rgba(20,20,60,0.22)';
      path([[0.12, 0], [0.6, 0], [0.6, -2.2], [0.2, -2.2]]);
      ctx.fill();
      ctx.restore();
    }
    // planks
    ctx.strokeStyle = rgba(p.line, style === 2 ? 0.16 : 0.28);
    ctx.lineWidth = 0.8 * u;
    for (const px of [-0.26, -0.13, 0, 0.13, 0.26]) {
      path([[px, -0.05], [px * 0.9, -1.5]], false);
      ctx.stroke();
    }
    // bow deck and thwarts
    path([[0.37, -1.6], [0.26, -1.82], [0.12, -2.0], [0, -2.1], [-0.12, -2.0], [-0.26, -1.82], [-0.37, -1.6]]);
    ctx.fillStyle = col('#e2c79c');
    ctx.fill();
    outline(0.9, 0.7);
    for (const ty of [-0.62, -1.2]) {
      path([[-0.47, ty], [0.47, ty], [0.47, ty - 0.085], [-0.47, ty - 0.085]]);
      ctx.fillStyle = col('#e2c79c');
      ctx.fill();
      outline(0.9, 0.7);
    }
    // fish box
    path([[-0.3, -0.78], [0.02, -0.78], [0.02, -1.08], [-0.3, -1.08]]);
    ctx.fillStyle = col('#f2f2ec');
    ctx.fill();
    outline(0.9, 0.7);
    path([[-0.3, -0.98], [0.02, -0.98], [0.02, -1.08], [-0.3, -1.08]]);
    ctx.fillStyle = col('#3f7fb8');
    ctx.fill();
    // rope coil in the bow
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
    const dip = Math.sin(t * 2.2) * 3 * u;
    ctx.strokeStyle = col('#3a2a1c');
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    ctx.moveTo(rx0, ry0);
    ctx.quadraticCurveTo((rx0 + rx1) / 2, (ry0 + ry1) / 2 - 6 * u, rx1, ry1 + dip);
    ctx.stroke();
    ctx.strokeStyle = rgba(time === 'night' ? '#cfd8e8' : '#f6f6f0', 0.75);
    ctx.lineWidth = 0.9 * u;
    ctx.beginPath();
    ctx.moveTo(rx1, ry1 + dip);
    ctx.lineTo(rx1 + 4 * u, ry1 + 0.3 * S);
    ctx.stroke();
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.5 + k * 0.5) % 1;
      ctx.strokeStyle = rgba(p.crest, 0.7 * (1 - ph));
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      ctx.ellipse(rx1 + 4 * u, ry1 + 0.3 * S, (3 + ph * 14) * u, (1.2 + ph * 5) * u, 0, 0, TAU);
      ctx.stroke();
    }

    // the fisher, seen from behind: jacket, arms, straw hat
    {
      const [X, Y] = persp(0.08, -0.33);
      ctx.fillStyle = col('#2f5f8a');
      ctx.beginPath();
      ctx.ellipse(X, Y, 0.2 * S, 0.125 * S, 0, 0, TAU);
      ctx.fill();
      outline(1, 0.8);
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
      outline(1, 0.8);
      ctx.fillStyle = col('#c9a654');
      ctx.beginPath();
      ctx.ellipse(X, Y - 0.085 * S, 0.062 * S, 0.047 * S, 0, 0, TAU);
      ctx.fill();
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
      const lit = time === 'night';
      ctx.fillStyle = lit ? '#fff3c8' : col('#e8e0c8');
      ctx.beginPath();
      ctx.arc(X, Y - 0.36 * S, 0.035 * S, 0, TAU);
      ctx.fill();
      if (lit) {
        const R = 1.0 * S;
        const g = ctx.createRadialGradient(X, Y - 0.36 * S, 0, X, Y - 0.36 * S, R);
        g.addColorStop(0, 'rgba(255,225,150,0.5)');
        g.addColorStop(0.3, 'rgba(255,215,130,0.14)');
        g.addColorStop(1, 'rgba(255,215,130,0)');
        ctx.fillStyle = g;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillRect(X - R, Y - 0.36 * S - R, R * 2, R * 2);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.restore();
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
  function draw(ctx, W, H, style, time, t, opts = {}) {
    ctx.drawImage(background(W, H, style, time), 0, 0);
    drawSea(ctx, W, H, style, time, t);
    drawFarBoat(ctx, W, H, style, time, t);
    drawBirds(ctx, W, H, style, time, t);
    drawBoat(ctx, W, H, style, time, t);
    if (style !== 3) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = style === 1 ? 0.75 : 0.9;
      ctx.fillStyle = ctx.createPattern(grain(), 'repeat');
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (style === 1) {
      // the darker band a printer leaves along the top edge
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.12);
      g.addColorStop(0, rgba(PAL[1][time].line, 0.28));
      g.addColorStop(1, rgba(PAL[1][time].line, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H * 0.12);
    }
    if (opts.panel) ctx.drawImage(panel(W, H), 0, 0);
  }

  window.Scenes = { draw, TIMES: ['morning', 'day', 'evening', 'night'] };
})();
