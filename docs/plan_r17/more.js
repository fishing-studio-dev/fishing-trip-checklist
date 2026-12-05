/* 景色の見本・その3：さらに15パターン（F〜T）。anime.js の後に読み込む。Canvas 2D だけ、絵の素材なし。
   F 海を面で描く / G 厚塗り / H 色鉛筆 / I ペンと淡彩 / J 切り絵 / K シティポップ / L ドット絵 / M 影絵 / N 網点のポスター / O 藍の一色 / P 面取り
   Q 空が主役 / R 低い目線 / S 高い見下ろし / T 横から（断面） */
(function () {
  'use strict';
  const A = window.Anime;
  const _ = A._;
  const { TAU, V, SUN, MOON, ISL_FAR, ISL_NEAR, CLOUDS, h2, clamp, rgb, mix, rgba, mixHex, rampHex, dab } = _;
  const PA = V.A.pal;
  const PB = V.B.pal;
  const PC = V.C.pal;
  const PE = V.E.pal;

  /** A copy of four palettes with every colour passed through f(hex, key, time). */
  function mapPal(pal, f) {
    const out = {};
    for (const time of Object.keys(pal)) {
      const q = {};
      for (const [k, val] of Object.entries(pal[time])) {
        if (k === 'sky') q.sky = val.map(([s, c]) => [s, f(c, k, time)]);
        else if (k === 'tint') q.tint = val;
        else if (typeof val === 'string') q[k] = f(val, k, time);
        else q[k] = val;
      }
      out[time] = q;
    }
    return out;
  }
  const lum = (hex) => {
    const c = rgb(hex);
    return (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
  };
  function nearest(hex, list) {
    const c = rgb(hex);
    let best = list[0];
    let bd = 1e9;
    for (const h of list) {
      const d = rgb(h);
      const dist = (c[0] - d[0]) ** 2 + (c[1] - d[1]) ** 2 + (c[2] - d[2]) ** 2;
      if (dist < bd) {
        bd = dist;
        best = h;
      }
    }
    return best;
  }
  const bodyX = (time) => (time === 'night' ? MOON.x : SUN[time] ? SUN[time].x : null);

  // ------------------------------------------------------------------ the sea as a surface: a small picture of the swell, worked out every frame and stretched over the water
  const FW = 256;
  const FH = 112;
  const WAVES = [[0.06, 1.9, 1.0, 0.5], [-0.2, 1.15, 0.7, 0.62], [0.3, 0.66, 0.55, 0.8], [-0.12, 0.38, 0.42, 1.0], [0.42, 0.24, 0.3, 1.25], [-0.5, 0.5, 0.3, 0.9]].map(([th, lam, a, sp]) => ({ kx: (TAU / lam) * Math.sin(th), kd: (TAU / lam) * Math.cos(th), a, w: sp * Math.sqrt(TAU / lam) * 0.9, lam }));
  let fcv = null;
  let fx = null;
  let fimg = null;
  function field(ctx, W, H, p, time, t, o = {}) {
    const hz = H * _.hz();
    if (!fcv) {
      fcv = document.createElement('canvas');
      fcv.width = FW;
      fcv.height = FH;
      fx = fcv.getContext('2d');
      fimg = fx.createImageData(FW, FH);
    }
    const d = fimg.data;
    const far = rgb(p.seaFar);
    const near = rgb(p.seaNear);
    const hi = rgb(o.hi || mixHex(p.seaFar, '#ffffff', 0.5));
    const lo = rgb(mixHex(p.seaNear, p.line, 0.55));
    const path = p.path ? rgb(p.path) : null;
    const bx = bodyX(time);
    const gain = o.gain || 0.6;
    const persp = o.persp || 0.045;
    const fade = new Float32Array(WAVES.length);
    let k = 0;
    for (let j = 0; j < FH; j++) {
      const vv = (j + 0.5) / FH;
      const dist = 1 / (vv + persp);
      const dd = (dist * dist) / FH;
      for (let w = 0; w < WAVES.length; w++) fade[w] = clamp((WAVES[w].lam / dd - 2.5) / 5, 0, 1) * WAVES[w].a;
      const q = Math.pow(vv, 0.62);
      const br = far[0] + (near[0] - far[0]) * q;
      const bg = far[1] + (near[1] - far[1]) * q;
      const bb = far[2] + (near[2] - far[2]) * q;
      const g = gain * (0.3 + 0.7 * vv);
      const pw = 0.012 + 0.1 * vv;
      const sh = (t * 2.2 * (j % 2 ? 1 : -1)) | 0;
      const span = dist * 3.4;
      for (let i = 0; i < FW; i++) {
        const sx = (i + 0.5) / FW;
        const wx = (sx - 0.5) * span;
        let s = 0;
        for (let w = 0; w < WAVES.length; w++) {
          const wv = WAVES[w];
          s += fade[w] * Math.sin(wv.kx * wx + wv.kd * dist + wv.w * t);
        }
        s = s * 0.6 + (h2((i + sh) >> 2, j) - 0.5) * 0.5 * (1 - vv) * (1 - vv);
        if (o.levels) s = Math.round(s * o.levels) / o.levels;
        let r = br;
        let gg = bg;
        let b = bb;
        if (s > 0) {
          const m = Math.min(1, s * g);
          r += (hi[0] - r) * m;
          gg += (hi[1] - gg) * m;
          b += (hi[2] - b) * m;
        } else {
          const m = Math.min(1, -s * g * 0.9);
          r += (lo[0] - r) * m;
          gg += (lo[1] - gg) * m;
          b += (lo[2] - b) * m;
        }
        if (path && bx != null) {
          const e = (sx - bx) / pw;
          if (e > -2.2 && e < 2.2) {
            const m = clamp(Math.exp(-e * e) * (s + 0.05) * 1.7, 0, 0.85);
            r += (path[0] - r) * m;
            gg += (path[1] - gg) * m;
            b += (path[2] - b) * m;
          }
        }
        d[k++] = r;
        d[k++] = gg;
        d[k++] = b;
        d[k++] = 255;
      }
    }
    fx.putImageData(fimg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fcv, 0, 0, FW, FH, 0, hz, W, H - hz);
  }
  const seaField = (o = {}) => (ctx, W, H, vid, time, t) => {
    field(ctx, W, H, V[vid].pal[time], time, t, o);
    if (!o.plain) _.drawSea(ctx, W, H, vid, time, t);
  };

  // ------------------------------------------------------------------ H 色鉛筆
  function stroke(ctx, x, y, len, ang, col, w) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x - (Math.cos(ang) * len) / 2, y - (Math.sin(ang) * len) / 2);
    ctx.lineTo(x + (Math.cos(ang) * len) / 2, y + (Math.sin(ang) * len) / 2);
    ctx.stroke();
  }
  const paperOf = (time) => (time === 'night' ? '#1f2a4a' : '#f7f2e6');
  function cloudShape(W, hz, blobs, by, col, grow = 0) {
    const tc = _.tempCanvas(W, hz);
    const x = tc.getContext('2d');
    x.fillStyle = col;
    for (const b of blobs) {
      x.beginPath();
      x.arc(b.x, b.y, b.r + grow, 0, TAU);
      x.fill();
    }
    x.globalCompositeOperation = 'destination-out';
    x.fillRect(0, by, W, hz);
    x.globalCompositeOperation = 'source-over';
    return tc;
  }
  function bgPencil(ctx, W, H, p, time, e) {
    const { hz, u, body } = e;
    const paper = paperOf(time);
    const HA = -0.95; // the slant of the hand
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'round';
    // a first even layer, laid with the side of the lead, then the strokes over it
    const sg0 = ctx.createLinearGradient(0, 0, 0, hz);
    for (const [s0, c0] of p.sky) sg0.addColorStop(s0, c0);
    ctx.globalAlpha = 0.66;
    ctx.fillStyle = sg0;
    ctx.fillRect(0, 0, W, hz);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5200; i++) {
      const y = h2(i, 2) * hz;
      const j = h2(i, 5);
      const c = mixHex(rampHex(p.sky, y / hz), j < 0.3 ? paper : p.sky[0][1], j < 0.3 ? 0.5 : 0.25);
      stroke(ctx, h2(i, 1) * W, y, (12 + h2(i, 3) * 20) * u, HA + (h2(i, 4) - 0.5) * 0.36, rgba(c, 0.2 + j * 0.2), (1.2 + h2(i, 6) * 1.6) * u);
    }
    if (time === 'night') {
      for (let i = 0; i < 70; i++) stroke(ctx, h2(i, 7) * W, h2(i, 8) * hz * 0.9, 3 * u, 0.8, 'rgba(255,250,220,0.9)', 1.5 * u);
    }
    if (body && p.body) {
      const R = 0.04 * H;
      ctx.save();
      ctx.beginPath();
      ctx.arc(body.x, body.y, R, 0, TAU);
      ctx.clip();
      ctx.fillStyle = paper;
      ctx.fillRect(body.x - R, body.y - R, R * 2, R * 2);
      for (let i = 0; i < 90; i++) stroke(ctx, body.x + (h2(i, 9) - 0.5) * R * 2, body.y + (h2(i, 10) - 0.5) * R * 2, R, HA, rgba(p.body, 0.75), 1.6 * u);
      ctx.restore();
      for (let i = 0; i < 60; i++) {
        const a = h2(i, 11) * TAU;
        const r = R * (1.25 + h2(i, 12) * 1.6);
        stroke(ctx, body.x + Math.cos(a) * r, body.y + Math.sin(a) * r * 0.8, R * 0.7, a, rgba(p.body, 0.4 * (1 - (r / R - 1.25) / 1.7)), 1.2 * u);
      }
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const blobs = _.cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      const tc = cloudShape(W, hz, blobs, by, paper);
      const x = tc.getContext('2d');
      x.globalCompositeOperation = 'source-atop';
      x.lineCap = 'round';
      for (let k = 0; k < 520 * (cw / 0.2); k++) {
        const fy = Math.pow(h2(ci * 7 + k, 14), 0.6);
        stroke(x, (cx + (h2(ci * 7 + k, 13) - 0.5) * cw * 2.6) * W, by - (1 - fy) * ch * hz * 0.5, (10 + h2(k, 15) * 12) * u, HA, rgba(p.cloudSh, 0.2 + 0.45 * fy), 1.3 * u);
      }
      ctx.globalAlpha = time === 'night' ? 0.55 : 0.96;
      ctx.drawImage(tc, 0, 0);
      ctx.globalAlpha = 1;
    });
    for (const [isls, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of isls) {
        ctx.save();
        _.ridgePath(ctx, W, H, isl);
        ctx.clip();
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, W, hz);
        for (let i = 0; i < (far ? 150 : 260); i++) {
          const x = (isl.x - isl.w + 2 * isl.w * h2(isl.s + i, 16)) * W;
          const y = hz - h2(isl.s + i, 17) * isl.h * H;
          stroke(ctx, x, y, (12 + h2(i, 18) * 16) * u, !far && i % 3 === 0 ? 0.6 : HA, rgba(col, far ? 0.55 : 0.8), 1.3 * u);
        }
        ctx.restore();
        _.ridgePath(ctx, W, H, isl);
        ctx.strokeStyle = rgba(p.line, 0.45);
        ctx.lineWidth = 1 * u;
        ctx.stroke();
      }
    }
    ctx.fillStyle = paper;
    ctx.fillRect(0, hz, W, H - hz);
    const sg1 = ctx.createLinearGradient(0, hz, 0, H);
    sg1.addColorStop(0, p.seaFar);
    sg1.addColorStop(1, p.seaNear);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = sg1;
    ctx.fillRect(0, hz, W, H - hz);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3600; i++) {
      const q = Math.pow(h2(i, 20), 1.25);
      const j = h2(i, 23);
      const c = mixHex(mixHex(p.seaFar, p.seaNear, q), j < 0.25 ? paper : p.line, j < 0.25 ? 0.45 : 0.12);
      stroke(ctx, h2(i, 21) * W, hz + (H - hz) * q, (20 + 70 * q) * u, (h2(i, 22) - 0.5) * 0.1, rgba(c, 0.35 + j * 0.3), (1.2 + 1.8 * q) * u);
    }
    stroke(ctx, W / 2, hz, W, 0.001, rgba(p.line, 0.5), 1.2 * u);
  }
  function seaPencil(ctx, W, H, vid, time, t) {
    const v = V[vid];
    const p = v.pal[time];
    const u = H / 540;
    const tw = Math.floor(t * 6) / 6;
    const bx = bodyX(time);
    ctx.lineCap = 'round';
    for (let i = 1; i < 15; i++) {
      const q = i / 15;
      const base = mixHex(p.seaFar, p.seaNear, q);
      _.ride(i, tw, W, H, 0.55, (x, y, s, m, b) => {
        if (s < 0.3) return;
        const len = b.L * (0.22 + s * 0.26);
        const col = s > 0.74 ? rgba(time === 'night' ? '#dfe8ff' : '#ffffff', 0.9) : mix(base, p.line, 0.45, 0.7);
        for (let k = 0; k < 2; k++) stroke(ctx, x + (h2(m, i + k) - 0.5) * 6 * u, y + k * 2.2 * u, len, (h2(m + k, i) - 0.5) * 0.12, col, (1 + 1.6 * q) * u);
      });
      if (bx != null && p.path) {
        const half = (10 + 150 * q * q) * u * 1.2;
        for (let k = 0; k < 2 + ((q * 5) | 0); k++) {
          const s = h2(i * 31 + k, 60);
          const wob = Math.sin(tw * (0.8 + s) * 3 + s * 30);
          stroke(ctx, bx * W + (s - 0.5) * half * 1.5 + wob * 5 * u, _.bandY(i, H) + k * 3.4 * u, half * (0.3 + s * 0.5), 0.02, rgba(p.path, 0.85), (1.4 + 2 * q) * u);
        }
      }
    }
  }

  // ------------------------------------------------------------------ I ペンと淡彩
  function blooms(ctx, W, y0, y1, n, seed, cols, u) {
    for (let i = 0; i < n; i++) {
      const x = h2(i, seed) * W;
      const y = y0 + h2(i, seed + 1) * (y1 - y0);
      const r = (50 + h2(i, seed + 2) * 130) * u;
      const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
      const c = cols[i % cols.length];
      g.addColorStop(0, rgba(c, 0.1));
      g.addColorStop(0.85, rgba(c, 0.07));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, Math.max(y0, y - r), r * 2, Math.min(y1, y + r) - Math.max(y0, y - r));
    }
  }
  function bgInk(ctx, W, H, p, time, e, opt) {
    const { hz, u, body } = e;
    const paper = time === 'night' ? '#18203c' : '#fbf7ec';
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    for (const [s, col] of p.sky) g.addColorStop(s, col);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, hz);
    ctx.globalAlpha = 1;
    blooms(ctx, W, 0, hz, 46, 30, time === 'night' ? [p.sky[0][1], p.sky[2][1]] : ['#ffffff', p.sky[0][1], '#ffffff'], u);
    if (time === 'night') {
      ctx.fillStyle = 'rgba(255,252,230,0.9)';
      for (let i = 0; i < 80; i++) {
        ctx.beginPath();
        ctx.arc(h2(i, 7) * W, h2(i, 8) * hz * 0.9, (0.8 + h2(i, 9)) * u, 0, TAU);
        ctx.fill();
      }
    }
    if (body && p.body) {
      const R = 0.038 * H;
      const rg = ctx.createRadialGradient(body.x, body.y, R * 0.6, body.x, body.y, R * 3.4);
      rg.addColorStop(0, rgba(p.body, 0.55));
      rg.addColorStop(1, rgba(p.body, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, hz);
      ctx.fillStyle = body.moon ? '#fffbe6' : mixHex(p.body, '#ffffff', 0.3);
      ctx.beginPath();
      ctx.arc(body.x + 2 * u, body.y + 1 * u, R, 0, TAU);
      ctx.fill();
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const blobs = _.cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      const tc = cloudShape(W, hz, blobs, by, time === 'night' ? p.cloud : '#fffdf6');
      const x = tc.getContext('2d');
      x.globalCompositeOperation = 'source-atop';
      const sg = x.createLinearGradient(0, by - ch * hz * 0.6, 0, by);
      sg.addColorStop(0, rgba(p.cloudSh, 0));
      sg.addColorStop(1, rgba(p.cloudSh, 0.75));
      x.fillStyle = sg;
      x.fillRect(0, 0, W, hz);
      ctx.drawImage(tc, 3 * u, 2 * u);
    });
    for (const [isls, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of isls) {
        ctx.save();
        ctx.translate(3 * u, 2 * u);
        _.ridgePath(ctx, W, H, isl);
        ctx.fillStyle = rgba(col, far ? 0.5 : 0.75);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = paper;
    ctx.fillRect(0, hz, W, H - hz);
    const sgr = ctx.createLinearGradient(0, hz, 0, H);
    sgr.addColorStop(0, p.seaFar);
    sgr.addColorStop(1, p.seaNear);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = sgr;
    ctx.fillRect(0, hz, W, H - hz);
    ctx.globalAlpha = 1;
    blooms(ctx, W, hz, H, 50, 40, time === 'night' ? [p.seaNear, p.seaFar] : ['#ffffff', p.seaNear, '#ffffff'], u);
    if (!opt || opt.pen !== false) penLines(ctx, W, H, p, time, e);
  }
  /** The pen: sun or moon, clouds, islands, the horizon. Drawn over washes or paint already laid. */
  function penLines(ctx, W, H, p, time, e) {
    const { hz, u, body } = e;
    const ink = rgba(p.line, 0.85);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (body && p.body) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3 * u;
      ctx.beginPath();
      ctx.arc(body.x, body.y, 0.038 * H, 0.3, TAU - 0.5);
      ctx.stroke();
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const blobs = _.cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      // the rim between the shape and the same shape a little larger
      const ring = cloudShape(W, hz, blobs, by, ink, 1.5 * u);
      const rx = ring.getContext('2d');
      rx.globalCompositeOperation = 'destination-out';
      rx.fillStyle = '#000000';
      for (const b of blobs) {
        rx.beginPath();
        rx.arc(b.x, b.y, b.r, 0, TAU);
        rx.fill();
      }
      // a hand lifts the pen here and there; and the islands stand in front
      for (let k = 0; k < 7; k++) rx.fillRect((cx + (h2(ci * 5 + k, 33) - 0.5) * cw * 2.4) * W, 0, 12 * u, hz);
      for (const isl of ISL_FAR.concat(ISL_NEAR)) {
        _.ridgePath(rx, W, H, isl);
        rx.fill();
      }
      ctx.drawImage(ring, 0, 0);
    });
    for (const [isls, far] of [[ISL_FAR, true], [ISL_NEAR, false]]) {
      for (const isl of isls) {
        _.ridgePath(ctx, W, H, isl);
        ctx.strokeStyle = ink;
        ctx.lineWidth = (far ? 1 : 1.4) * u;
        ctx.stroke();
        if (!far) {
          for (let i = 0; i < 14; i++) stroke(ctx, (isl.x - isl.w * 0.2 + isl.w * 0.9 * h2(isl.s + i, 34)) * W, hz - h2(isl.s + i, 35) * isl.h * H * 0.55, 9 * u, -1.1, rgba(p.line, 0.5), 1 * u);
        }
      }
    }
    stroke(ctx, W / 2, hz, W, 0.0015, ink, 1.3 * u);
  }
  function seaInk(ctx, W, H, vid, time, t) {
    const v = V[vid];
    const p = v.pal[time];
    const u = H / 540;
    const tw = Math.floor(t * 8) / 8;
    const bx = bodyX(time);
    ctx.lineCap = 'round';
    for (let i = 1; i < 15; i++) {
      const q = i / 15;
      _.ride(i, tw, W, H, 0.8, (x, y, s, m, b) => {
        const len = b.L * (0.16 + s * 0.2);
        if (s < 0.35) {
          dab(ctx, x, y, len * 2.4, (5 + 12 * q) * u, 0, rgba(s < 0.18 ? '#ffffff' : p.seaNear, 0.12));
          return;
        }
        ctx.strokeStyle = rgba(p.line, 0.35 + 0.4 * q);
        ctx.lineWidth = (0.9 + 1.1 * q) * u;
        ctx.beginPath();
        ctx.moveTo(x - len, y + 2 * u);
        ctx.quadraticCurveTo(x - len * 0.2, y - (3 + 5 * q) * u, x + len, y + 2 * u);
        ctx.stroke();
        if (s > 0.8) dab(ctx, x, y - 1 * u, len, (2 + 3 * q) * u, 0, rgba('#ffffff', time === 'night' ? 0.35 : 0.8));
      });
      if (bx != null && p.path) {
        const half = (10 + 150 * q * q) * u * 1.3;
        for (let k = 0; k < 2 + ((q * 4) | 0); k++) {
          const s = h2(i * 31 + k, 60);
          const wob = Math.sin(tw * (0.8 + s) * 2 + s * 30);
          dab(ctx, bx * W + (s - 0.5) * half * 1.4 + wob * 6 * u, _.bandY(i, H) + k * 4 * u, half * (0.3 + s * 0.5), (2.5 + 4 * q) * u, 0, rgba(p.path, 0.5));
        }
      }
    }
  }

  // ------------------------------------------------------------------ J 切り絵（紙を重ねる）
  const CUT_SH = 'rgba(0,0,30,0.24)';
  function bgCut(ctx, W, H, p, time, e) {
    const { hz, u, body } = e;
    for (let k = 0; k < 5; k++) {
      const y0 = k === 0 ? -20 : hz * (k / 5);
      const edge = (dy) => {
        ctx.beginPath();
        ctx.moveTo(-10, hz + 4);
        ctx.lineTo(-10, y0 + dy);
        for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, y0 + dy + (k ? Math.sin(x / (W * 0.13) + k * 1.9) * 8 * u : 0));
        ctx.lineTo(W + 10, hz + 4);
        ctx.closePath();
      };
      if (k) {
        edge(-4 * u);
        ctx.fillStyle = CUT_SH;
        ctx.fill();
      }
      edge(0);
      ctx.fillStyle = rampHex(p.sky, (k + 0.5) / 5);
      ctx.fill();
    }
    if (time === 'night') {
      ctx.fillStyle = '#fff6c8';
      for (let i = 0; i < 40; i++) {
        ctx.beginPath();
        ctx.arc(h2(i, 7) * W, h2(i, 8) * hz * 0.85, (1.4 + h2(i, 9) * 1.4) * u, 0, TAU);
        ctx.fill();
      }
    }
    if (body && p.body) {
      const R = 0.05 * H;
      for (const [dx, dy, col] of [[4 * u, 5 * u, CUT_SH], [0, 0, body.moon ? '#fff8d8' : p.body]]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(body.x + dx, body.y + dy, R, 0, TAU);
        ctx.fill();
      }
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const blobs = _.cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      const back = cloudShape(W, hz, blobs, by, p.cloudSh, 7 * u);
      const front = cloudShape(W, hz, blobs, by, p.cloud);
      const dark = cloudShape(W, hz, blobs, by, '#00001e', 7 * u);
      ctx.globalAlpha = 0.24;
      ctx.drawImage(dark, 5 * u, 6 * u);
      ctx.globalAlpha = 1;
      ctx.drawImage(back, 0, 0);
      ctx.globalAlpha = 0.2;
      ctx.drawImage(dark, 2 * u, 4 * u, W, hz * 0.99);
      ctx.globalAlpha = 1;
      ctx.drawImage(front, 0, 4 * u);
    });
    for (const [isls, col] of [[ISL_FAR, p.islFar], [ISL_NEAR, p.islNear]]) {
      for (const isl of isls) {
        ctx.save();
        ctx.translate(4 * u, -3 * u);
        _.ridgePath(ctx, W, H, isl);
        ctx.fillStyle = CUT_SH;
        ctx.fill();
        ctx.restore();
        _.ridgePath(ctx, W, H, isl);
        ctx.fillStyle = col;
        ctx.fill();
      }
    }
    ctx.fillStyle = p.seaFar;
    ctx.fillRect(0, hz, W, H - hz);
  }
  function seaCut(ctx, W, H, vid, time, t) {
    const p = V[vid].pal[time];
    const u = H / 540;
    const hz = H * _.hz();
    const bx = bodyX(time);
    const N = 9;
    for (let k = 1; k <= N; k++) {
      const q = k / N;
      const yk = hz + (H - hz) * Math.pow((k - 0.4) / N, 1.5);
      const L = (44 + 150 * q) * u;
      const amp = (3 + 12 * q) * u;
      const shift = t * (8 + 30 * q) * u * (k % 2 ? 1 : -1) + k * 71;
      const strip = (dy) => {
        ctx.beginPath();
        ctx.moveTo(-10, H + 10);
        for (let x = -10; x <= W + 12; x += 6) ctx.lineTo(x, yk + dy - amp * Math.abs(Math.sin((Math.PI * (x + shift)) / L)));
        ctx.lineTo(W + 10, H + 10);
        ctx.closePath();
      };
      strip(-(3 + 3 * q) * u);
      ctx.fillStyle = CUT_SH;
      ctx.fill();
      strip(0);
      ctx.fillStyle = mixHex(mixHex(p.seaFar, p.seaNear, q), '#ffffff', k % 2 ? 0.07 : 0);
      ctx.fill();
      if (bx != null && p.path) {
        const half = (14 + 150 * q * q) * u;
        for (let j = 0; j < 1 + ((q * 3) | 0); j++) {
          const s = h2(k * 17 + j, 60);
          const w = half * (0.35 + s * 0.5);
          const x = bx * W + (s - 0.5) * half * 1.3 + Math.sin(t * (0.6 + s) + k) * 5 * u;
          ctx.fillStyle = p.path;
          ctx.beginPath();
          ctx.roundRect(x - w / 2, yk + (4 + j * 9 * q) * u, w, (2.5 + 4 * q) * u, 3 * u);
          ctx.fill();
        }
      }
    }
  }

  // ------------------------------------------------------------------ K シティポップ
  function bgPop(ctx, W, H, p, time, e) {
    const { hz, u, body } = e;
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    for (const [s, col] of p.sky) g.addColorStop(s, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, hz + 2);
    if (time === 'night') {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 70; i++) ctx.fillRect(h2(i, 7) * W, h2(i, 8) * hz * 0.85, (1 + h2(i, 9) * 1.5) * u, (1 + h2(i, 9) * 1.5) * u);
    }
    if (body && p.body) {
      if (body.moon) {
        for (const [k, a] of [[2.2, 0.12], [1.5, 0.2], [1, 1]]) {
          ctx.fillStyle = rgba(p.body, a);
          ctx.beginPath();
          ctx.arc(body.x, body.y, 0.045 * H * k, 0, TAU);
          ctx.fill();
        }
      } else {
        // the big striped sun of a record sleeve
        const R = 0.2 * hz * 1.6;
        const cy = hz - R * 0.3;
        const tc = _.tempCanvas(W, hz);
        const x = tc.getContext('2d');
        const sg = x.createLinearGradient(0, cy - R, 0, cy + R);
        sg.addColorStop(0, '#fff6b8');
        sg.addColorStop(0.55, p.body);
        sg.addColorStop(1, p.sun2 || p.body);
        x.fillStyle = sg;
        x.beginPath();
        x.arc(body.x, cy, R, 0, TAU);
        x.fill();
        x.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < 6; k++) x.fillRect(0, cy - R * 0.1 + k * R * 0.19, W, (1.5 + k * 1.5) * u);
        const hg = ctx.createRadialGradient(body.x, cy, R, body.x, cy, R * 2.4);
        hg.addColorStop(0, rgba(p.body, 0.35));
        hg.addColorStop(1, rgba(p.body, 0));
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, W, hz);
        ctx.drawImage(tc, 0, 0);
      }
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const blobs = _.cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      const tc = cloudShape(W, hz, blobs, by, p.cloud);
      const x = tc.getContext('2d');
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = p.cloudSh;
      x.fillRect(0, by - ch * hz * 0.3, W, hz);
      x.fillStyle = mixHex(p.cloudSh, p.sky[1][1], 0.45);
      x.fillRect(0, by - ch * hz * 0.11, W, hz);
      ctx.drawImage(tc, 0, 0);
    });
    for (const [isls, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of isls) {
        _.ridgePath(ctx, W, H, isl);
        ctx.fillStyle = col;
        ctx.fill();
        if (!far) {
          ctx.save();
          _.ridgePath(ctx, W, H, isl);
          ctx.clip();
          ctx.fillStyle = mix(col, '#ffffff', 0.25);
          ctx.beginPath();
          ctx.ellipse((isl.x - isl.w * 0.35) * W, hz - isl.h * H, isl.w * W * 0.75, isl.h * H * 0.62, -0.25, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    const sg2 = ctx.createLinearGradient(0, hz, 0, H);
    sg2.addColorStop(0, p.seaFar);
    sg2.addColorStop(1, p.seaNear);
    ctx.fillStyle = sg2;
    ctx.fillRect(0, hz, W, H - hz);
    ctx.fillStyle = rgba('#ffffff', time === 'night' ? 0.25 : 0.7);
    ctx.fillRect(0, hz, W, 1.5 * u);
  }
  function seaPop(ctx, W, H, vid, time, t) {
    const p = V[vid].pal[time];
    const u = H / 540;
    const hz = H * _.hz();
    const bx = bodyX(time);
    for (let i = 1; i < 15; i++) {
      const q = i / 15;
      const y0 = _.bandY(i, H);
      _.ride(i, t, W, H, 0.9, (x, y, s, m, b) => {
        if (s < 0.4) return;
        const w = b.L * (0.2 + 0.55 * s);
        ctx.fillStyle = rgba(p.crest, time === 'night' ? 0.4 : 0.5 + 0.5 * s);
        ctx.fillRect(x - w / 2, y0 + (h2(m, i) - 0.5) * 16 * u * q, w, (1.2 + 2.6 * q) * u);
      });
    }
    if (bx != null && p.path) {
      const N = 22;
      for (let r = 0; r < N; r++) {
        const q = Math.pow((r + 0.5) / N, 1.5);
        const w = (24 + 300 * q) * u * (0.55 + 0.45 * Math.sin(t * 1.6 + r * 1.3));
        ctx.fillStyle = p.path;
        ctx.fillRect(bx * W - w / 2 + Math.sin(t * 0.9 + r) * 8 * u * q, hz + (H - hz) * q, w, (1.5 + 4 * q) * u);
      }
    }
  }

  // ------------------------------------------------------------------ P 面取り（三角の面で組む）
  function tri(ctx, a, b, c, col) {
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  function bgPoly(ctx, W, H, p, time, e) {
    const { hz, u, body } = e;
    const nx = 14;
    const ny = 6;
    const P = (i, j) => [(i / nx) * W + (i > 0 && i < nx ? ((h2(i * 31 + j, 3) - 0.5) * W * 0.7) / nx : 0), (j / ny) * hz + (j > 0 && j < ny ? ((h2(i * 31 + j, 4) - 0.5) * hz * 0.7) / ny : 0) + (j === ny ? 2 : 0)];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const quad = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        for (const [a, b, c, k] of [[quad[0], quad[1], quad[2], 0], [quad[0], quad[2], quad[3], 1]]) {
          const cx = (a[0] + b[0] + c[0]) / 3;
          const cy = (a[1] + b[1] + c[1]) / 3;
          let col = rampHex(p.sky, clamp(cy / hz, 0, 1));
          const j2 = h2(i * 17 + j * 5 + k, 6) - 0.5;
          col = mixHex(col, j2 > 0 ? '#ffffff' : '#000030', Math.abs(j2) * 0.16);
          if (body && p.body) col = mixHex(col, p.body, clamp(1 - Math.hypot(cx - body.x, cy - body.y) / (W * 0.3), 0, 1) * 0.55);
          tri(ctx, a, b, c, col);
        }
      }
    }
    if (time === 'night') {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 60; i++) {
        const x = h2(i, 7) * W;
        const y = h2(i, 8) * hz * 0.85;
        const r = (1.5 + h2(i, 9) * 2) * u;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r, y);
        ctx.fill();
      }
    }
    if (body && p.body) {
      const R = 0.042 * H;
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * TAU + 0.2;
        const a1 = ((k + 1) / 8) * TAU + 0.2;
        tri(ctx, [body.x, body.y], [body.x + Math.cos(a0) * R, body.y + Math.sin(a0) * R], [body.x + Math.cos(a1) * R, body.y + Math.sin(a1) * R], mixHex(body.moon ? '#fffbe0' : p.body, '#ffffff', k % 2 ? 0.35 : 0.1));
      }
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const n = Math.max(5, Math.round(cw * 50));
      const top = [];
      const mid = [];
      const bot = [];
      for (let k = 0; k <= n; k++) {
        const f = k / n;
        const x = (cx + (f - 0.5) * 2.3 * cw) * W;
        const env = Math.pow(Math.sin(Math.PI * clamp(f, 0.04, 0.96)), 0.6);
        const hgt = ch * hz * env * (0.55 + 0.45 * h2(ci * 9 + k, 44));
        top.push([x + (h2(ci * 9 + k, 45) - 0.5) * 14 * u, by - hgt]);
        mid.push([x + (h2(ci * 9 + k, 46) - 0.5) * 18 * u, by - hgt * (0.38 + 0.2 * h2(ci * 9 + k, 47))]);
        bot.push([x, by]);
      }
      const al = time === 'night' ? 0.6 : 1;
      ctx.globalAlpha = al;
      for (let k = 0; k < n; k++) {
        const j1 = h2(ci * 9 + k, 48);
        tri(ctx, top[k], top[k + 1], mid[k], mixHex(p.cloud, p.cloudSh, j1 * 0.22));
        tri(ctx, top[k + 1], mid[k + 1], mid[k], mixHex(p.cloud, p.cloudSh, 0.2 + j1 * 0.3));
        tri(ctx, mid[k], mid[k + 1], bot[k], mixHex(p.cloud, p.cloudSh, 0.6 + j1 * 0.3));
        tri(ctx, mid[k + 1], bot[k + 1], bot[k], mixHex(p.cloud, p.cloudSh, 0.8 + j1 * 0.2));
      }
      ctx.globalAlpha = 1;
    });
    for (const [isls, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of isls) {
        const n = 7;
        const pts = [];
        for (let k = 0; k <= n; k++) {
          const f = k / n;
          pts.push([(isl.x - isl.w + 2 * isl.w * f) * W, hz - isl.h * H * Math.sin(Math.PI * f) * (0.55 + 0.45 * h2(isl.s + k, 49))]);
        }
        const foot = [isl.x * W, hz + 1];
        for (let k = 0; k < n; k++) {
          const up = pts[k + 1][1] < pts[k][1];
          tri(ctx, pts[k], pts[k + 1], foot, mixHex(col, up ? '#ffffff' : '#000020', (far ? 0.1 : 0.2) + h2(isl.s + k, 50) * 0.1));
        }
      }
    }
    const g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, p.seaFar);
    g.addColorStop(1, p.seaNear);
    ctx.fillStyle = g;
    ctx.fillRect(0, hz, W, H - hz);
  }
  function seaPoly(ctx, W, H, vid, time, t) {
    const p = V[vid].pal[time];
    const u = H / 540;
    const hz = H * _.hz();
    const bx = bodyX(time);
    const nr = 9;
    const nc = 16;
    const vert = (r, c) => {
      const q = r / nr;
      const cell = (W / nc) * (1.05 + 0.55 * q);
      const ph = h2(r * 53 + c, 51) * TAU;
      const y = r === 0 ? hz : r >= nr ? H + 12 : hz + (H - hz) * Math.pow(q, 1.5) + Math.sin(t * 1.1 + ph) * (1 + 8 * q) * u;
      return [W / 2 + (c - nc / 2) * cell + (h2(r * 53 + c, 52) - 0.5) * cell * 0.5 + Math.sin(t * 0.7 + ph) * 2 * u, y];
    };
    for (let r = 0; r < nr; r++) {
      const q = (r + 0.5) / nr;
      const base = mixHex(p.seaFar, p.seaNear, q);
      for (let c = 0; c < nc; c++) {
        const quad = [vert(r, c), vert(r, c + 1), vert(r + 1, c + 1), vert(r + 1, c)];
        for (const [a, b, cc, k] of [[quad[0], quad[1], quad[2], 0], [quad[0], quad[2], quad[3], 1]]) {
          const s = Math.sin(t * 1.3 + h2(r * 40 + c, 53 + k) * TAU);
          let col = mixHex(base, s > 0 ? '#ffffff' : p.line, Math.abs(s) * (0.08 + 0.12 * q));
          if (bx != null && p.path) {
            const cx = (a[0] + b[0] + cc[0]) / 3;
            const e2 = Math.abs(cx - bx * W) / ((24 + 170 * q) * u);
            if (e2 < 1) col = mixHex(col, p.path, (1 - e2) * (0.45 + 0.4 * Math.sin(t * 2 + h2(r * 40 + c, 55 + k) * TAU)));
          }
          tri(ctx, a, b, cc, col);
        }
      }
    }
  }

  // ------------------------------------------------------------------ N 網点のポスター：色の段の境目に網点を置く
  function dots(ctx, W, y0, y1, col, u, grow) {
    const step = 7 * u;
    ctx.fillStyle = col;
    let row = 0;
    for (let y = y0; y < y1; y += step * 0.87, row++) {
      const f = (y - y0) / (y1 - y0);
      const r = step * 0.62 * (grow ? f : 1 - f);
      if (r < 0.35) continue;
      for (let x = row % 2 ? step / 2 : 0; x < W + step; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
    }
  }

  // ------------------------------------------------------------------ L ドット絵：小さく描いて、決めた色に寄せ、そのまま大きくする
  const PXW = 320;
  const PXH = 180;
  let pcv = null;
  let pctx = null;
  const lutCache = {};
  const BOAT_HEX = ['#d9b98a', '#a9825a', '#e2c79c', '#3b2f2a', '#2c3338', '#c8472f', '#f2f2ec', '#3f7fb8', '#2f5f8a', '#e6c878', '#c9a654', '#e8dcc0', '#3a2a1c'];
  function pixelLut(time) {
    if (lutCache[time]) return lutCache[time];
    const p = V.Lsrc.pal[time];
    const set = new Set();
    for (let k = 0; k < 5; k++) set.add(rampHex(p.sky, (k + 0.5) / 5));
    for (let k = 0; k < 3; k++) set.add(mixHex(p.seaFar, p.seaNear, k / 2));
    for (const k of ['body', 'crest', 'path', 'islFar', 'islNear', 'line', 'cloud', 'cloudSh']) if (p[k]) set.add(p[k]);
    set.add(mixHex(p.islNear, '#ffffff', 0.22));
    for (const h of BOAT_HEX) {
      let c = mixHex(h, p.tint[0], p.tint[1]);
      if (p.dark) c = mixHex(c, '#000010', p.dark);
      set.add(c);
      set.add(mixHex(c, '#141440', 0.2));
    }
    if (time === 'night') set.add('#fff3c8');
    const list = [...set].map(rgb);
    const lut = new Uint32Array(32768);
    for (let i = 0; i < 32768; i++) {
      const r = ((i >> 10) & 31) * 8 + 4;
      const g = ((i >> 5) & 31) * 8 + 4;
      const b = (i & 31) * 8 + 4;
      let best = 0;
      let bd = 1e9;
      for (let k = 0; k < list.length; k++) {
        const c = list[k];
        const dist = (r - c[0]) * (r - c[0]) * 0.3 + (g - c[1]) * (g - c[1]) * 0.59 + (b - c[2]) * (b - c[2]) * 0.11;
        if (dist < bd) {
          bd = dist;
          best = k;
        }
      }
      lut[i] = (list[best][0] << 16) | (list[best][1] << 8) | list[best][2];
    }
    lutCache[time] = lut;
    return lut;
  }
  function drawPixel(ctx, W, H, time, t) {
    if (!pcv) {
      pcv = document.createElement('canvas');
      pcv.width = PXW;
      pcv.height = PXH;
      pctx = pcv.getContext('2d', { willReadFrequently: true });
    }
    A.draw(pctx, PXW, PXH, 'Lsrc', time, Math.floor(t * 8) / 8, {});
    const img = pctx.getImageData(0, 0, PXW, PXH);
    const d = img.data;
    const lut = pixelLut(time);
    for (let i = 0; i < d.length; i += 4) {
      const c = lut[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)];
      d[i] = c >> 16;
      d[i + 1] = (c >> 8) & 255;
      d[i + 2] = c & 255;
    }
    pctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pcv, 0, 0, PXW, PXH, 0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
  }

  // ------------------------------------------------------------------ T 横から（断面）：水面より上は景色、下は水の中
  function drawSide(ctx, W, H, time, t, vid) {
    const v = V[vid];
    const p = v.pal[time];
    const u = H / 540;
    const hz = H * _.hz();
    const col = (hex) => {
      let c = mixHex(hex, p.tint[0], p.tint[1]);
      if (p.dark) c = mixHex(c, '#000010', p.dark);
      return c;
    };
    ctx.drawImage(_.background(W, H, vid, time), 0, 0);
    _.drawFarBoat(ctx, W, H, vid, time, t);
    _.drawBirds(ctx, W, H, vid, time, t);
    // the water, seen through its side
    const deep = mixHex(p.seaNear, '#000820', 0.6);
    const g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, mixHex(p.seaFar, '#ffffff', time === 'night' ? 0 : 0.18));
    g.addColorStop(0.3, mixHex(p.seaFar, p.seaNear, 0.75));
    g.addColorStop(1, deep);
    const surf = (x) => hz + 3.2 * u * Math.sin(x / (62 * u) + t * 1.2) + 1.6 * u * Math.sin(x / (23 * u) - t * 1.9);
    ctx.beginPath();
    ctx.moveTo(-4, H + 4);
    for (let x = -4; x <= W + 8; x += 8) ctx.lineTo(x, surf(x));
    ctx.lineTo(W + 4, H + 4);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    if (time !== 'night') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 8; k++) {
        const x0 = (0.04 + k * 0.13 + 0.015 * Math.sin(t * 0.35 + k * 2)) * W;
        const wd = (16 + h2(k, 60) * 30) * u;
        const lg = ctx.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.85);
        lg.addColorStop(0, rgba('#ffffff', time === 'day' ? 0.13 : 0.09));
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(x0, hz);
        ctx.lineTo(x0 + wd, hz);
        ctx.lineTo(x0 + wd * 2.2 - 60 * u, H);
        ctx.lineTo(x0 - 60 * u - wd, H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (p.path) {
      const lg = ctx.createRadialGradient(MOON.x * W, hz, 0, MOON.x * W, hz, (H - hz) * 0.55);
      lg.addColorStop(0, rgba(p.path, 0.24));
      lg.addColorStop(1, rgba(p.path, 0));
      ctx.fillStyle = lg;
      ctx.fillRect(0, hz, W, (H - hz) * 0.6);
    }
    // the bottom: sand, a reef, weed
    const bed = (x) => H * (0.95 - 0.03 * Math.sin(x / (170 * u) + 1) - 0.016 * Math.sin(x / (53 * u)) - 0.13 * Math.exp(-(((x - 0.66 * W) / (0.07 * W)) ** 2)) - 0.05 * Math.exp(-(((x - 0.8 * W) / (0.04 * W)) ** 2)));
    ctx.beginPath();
    ctx.moveTo(-4, H + 4);
    for (let x = -4; x <= W + 8; x += 8) ctx.lineTo(x, bed(x));
    ctx.lineTo(W + 4, H + 4);
    ctx.closePath();
    ctx.fillStyle = mixHex(deep, '#000004', 0.45);
    ctx.fill();
    ctx.lineCap = 'round';
    for (let k = 0; k < 16; k++) {
      const x = (0.56 + h2(k, 61) * 0.3) * W;
      const y = bed(x);
      const hgt = (14 + h2(k, 62) * 26) * u;
      ctx.strokeStyle = mixHex(deep, '#0a3a2a', 0.5);
      ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      ctx.moveTo(x, y + 2);
      ctx.quadraticCurveTo(x + Math.sin(t * 0.9 + k) * 5 * u, y - hgt * 0.6, x + Math.sin(t * 0.9 + k + 0.6) * 9 * u, y - hgt);
      ctx.stroke();
    }
    for (let k = 0; k < 46; k++) {
      const x = (((h2(k, 63) * W + t * 7 * (h2(k, 64) - 0.3) * u) % W) + W) % W;
      const y = hz + 10 * u + h2(k, 65) * (H - hz) * 0.82 + Math.sin(t * 0.6 + k) * 3 * u;
      ctx.fillStyle = rgba('#ffffff', 0.12 + h2(k, 66) * 0.2);
      ctx.fillRect(x, y, 1.6 * u, 1.6 * u);
    }
    // the skin of the sea
    ctx.beginPath();
    for (let x = -4; x <= W + 8; x += 8) ctx.lineTo(x, surf(x) + 3 * u);
    ctx.strokeStyle = rgba('#ffffff', time === 'night' ? 0.12 : 0.3);
    ctx.lineWidth = 5 * u;
    ctx.stroke();
    ctx.beginPath();
    for (let x = -4; x <= W + 8; x += 8) ctx.lineTo(x, surf(x));
    ctx.strokeStyle = rgba(p.crest, time === 'night' ? 0.6 : 0.95);
    ctx.lineWidth = 1.8 * u;
    ctx.stroke();

    // the boat in profile, bow to the right
    const L = 0.27 * W;
    const cx = 0.52 * W;
    const wy = surf(cx) + Math.sin(t * 1.3) * 1.5 * u;
    ctx.save();
    ctx.translate(cx, wy);
    ctx.rotate(Math.sin(t * 0.9 + 1) * 0.02);
    const P = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * L, y * L) : ctx.moveTo(x * L, y * L)));
      ctx.closePath();
    };
    const line = () => {
      if (!v.outline) return;
      ctx.strokeStyle = rgba(p.line, 0.9);
      ctx.lineWidth = v.outline * u;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    // outboard
    ctx.fillStyle = col('#2c3338');
    ctx.beginPath();
    ctx.roundRect(-0.565 * L, -0.13 * L, 0.06 * L, 0.13 * L, 0.012 * L);
    ctx.fill();
    ctx.fillRect(-0.545 * L, 0, 0.02 * L, 0.075 * L);
    ctx.fillRect(-0.57 * L, 0.06 * L, 0.05 * L, 0.014 * L);
    ctx.fillStyle = col('#c8472f');
    ctx.fillRect(-0.565 * L, -0.1 * L, 0.06 * L, 0.02 * L);
    // lamp post (behind the hull's edge)
    ctx.strokeStyle = col('#4a3a2a');
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.moveTo(0.22 * L, -0.08 * L);
    ctx.lineTo(0.22 * L, -0.2 * L);
    ctx.stroke();
    // the fisher: sits facing the bow
    ctx.fillStyle = col('#2f5f8a');
    ctx.beginPath();
    ctx.roundRect(-0.16 * L, -0.165 * L, 0.06 * L, 0.11 * L, 0.02 * L);
    ctx.fill();
    line();
    ctx.fillStyle = col('#e8c8a8');
    ctx.beginPath();
    ctx.arc(-0.126 * L, -0.185 * L, 0.02 * L, 0, TAU);
    ctx.fill();
    ctx.fillStyle = col('#e6c878');
    ctx.beginPath();
    ctx.ellipse(-0.128 * L, -0.198 * L, 0.045 * L, 0.01 * L, -0.08, 0, TAU);
    ctx.fill();
    line();
    ctx.fillStyle = col('#c9a654');
    ctx.beginPath();
    ctx.ellipse(-0.13 * L, -0.2 * L, 0.022 * L, 0.02 * L, 0, Math.PI, TAU);
    ctx.fill();
    // fish box
    ctx.fillStyle = col('#f2f2ec');
    ctx.fillRect(0.0 * L, -0.105 * L, 0.09 * L, 0.04 * L);
    ctx.fillStyle = col('#3f7fb8');
    ctx.fillRect(0.0 * L, -0.105 * L, 0.09 * L, 0.012 * L);
    // hull
    const hull = [[-0.5, -0.085], [-0.2, -0.07], [0.2, -0.08], [0.42, -0.125], [0.535, -0.175], [0.45, -0.02], [0.37, 0.04], [-0.43, 0.045], [-0.5, 0.0]];
    P(hull);
    ctx.fillStyle = col('#d9b98a');
    ctx.fill();
    ctx.save();
    P(hull);
    ctx.clip();
    ctx.fillStyle = col('#a9825a');
    ctx.fillRect(-0.6 * L, -0.045 * L, 1.2 * L, 0.2 * L);
    ctx.fillStyle = rgba(mixHex(p.seaFar, p.seaNear, 0.6), 0.55);
    ctx.fillRect(-0.6 * L, (surf(cx) - wy) / 1 + 0.004 * L, 1.2 * L, 0.2 * L);
    ctx.restore();
    P(hull);
    line();
    ctx.strokeStyle = col('#7a5a3c');
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(-0.5 * L, -0.07 * L);
    ctx.lineTo(-0.2 * L, -0.055 * L);
    ctx.lineTo(0.2 * L, -0.065 * L);
    ctx.lineTo(0.43 * L, -0.11 * L);
    ctx.lineTo(0.52 * L, -0.155 * L);
    ctx.stroke();
    // arm, rod, line
    const tipX = 0.2 * L;
    const tipY = -0.3 * L + Math.sin(t * 2.2) * 2.5 * u;
    ctx.strokeStyle = col('#2f5f8a');
    ctx.lineWidth = 0.022 * L;
    ctx.beginPath();
    ctx.moveTo(-0.125 * L, -0.14 * L);
    ctx.lineTo(-0.07 * L, -0.125 * L);
    ctx.stroke();
    ctx.strokeStyle = col('#3a2a1c');
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(-0.08 * L, -0.12 * L);
    ctx.quadraticCurveTo(0.08 * L, -0.26 * L, tipX, tipY);
    ctx.stroke();
    // lamp
    const lit = time === 'night';
    ctx.fillStyle = lit ? '#fff3c8' : col('#e8e0c8');
    ctx.beginPath();
    ctx.arc(0.22 * L, -0.21 * L, 0.014 * L, 0, TAU);
    ctx.fill();
    if (lit) {
      const R = 0.5 * L;
      const lg = ctx.createRadialGradient(0.22 * L, -0.21 * L, 0, 0.22 * L, -0.21 * L, R);
      lg.addColorStop(0, 'rgba(255,225,150,0.55)');
      lg.addColorStop(0.3, 'rgba(255,215,130,0.14)');
      lg.addColorStop(1, 'rgba(255,215,130,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = lg;
      ctx.fillRect(0.22 * L - R, -0.21 * L - R, R * 2, R * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    // the line goes down to the reef, with a weight on its end
    const lx = cx + tipX;
    const ly = wy + tipY;
    const endY = H * 0.8;
    ctx.strokeStyle = rgba('#f6f6f0', time === 'night' ? 0.55 : 0.8);
    ctx.lineWidth = 1 * u;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(lx + 10 * u, (ly + endY) / 2, lx + 16 * u + Math.sin(t * 0.8) * 3 * u, endY);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd0';
    ctx.beginPath();
    ctx.ellipse(lx + 16 * u + Math.sin(t * 0.8) * 3 * u, endY + 4 * u, 2.2 * u, 4.5 * u, 0, 0, TAU);
    ctx.fill();
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.5 + k * 0.5) % 1;
      ctx.strokeStyle = rgba(p.crest, 0.7 * (1 - ph));
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      ctx.ellipse(lx + 2 * u, surf(lx), (3 + ph * 16) * u, (1 + ph * 2.5) * u, 0, 0, TAU);
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------------ palettes of the further patterns
  const POP = {
    morning: { sky: [[0, '#2a6fd6'], [0.6, '#7cc4f0'], [1, '#ffe0c0']], body: '#ffd870', sun2: '#ff9a70', seaFar: '#38b8d8', seaNear: '#1058b8', crest: '#ffffff', path: '#fff0c0', islFar: '#5aa0d0', islNear: '#1f6fa8', line: '#0c2a5c', cloud: '#ffffff', cloudSh: '#ffd8d0', tint: ['#ffe0b0', 0.06], dark: 0 },
    day: { sky: [[0, '#0a50d0'], [0.6, '#2aa0f0'], [1, '#a0ecf0']], body: null, seaFar: '#18c0d8', seaNear: '#0848b8', crest: '#ffffff', path: null, islFar: '#48a8d8', islNear: '#10a070', line: '#082868', cloud: '#ffffff', cloudSh: '#a8dcf8', tint: ['#ffffff', 0], dark: 0 },
    evening: { sky: [[0, '#3a1c8c'], [0.45, '#e0408c'], [0.8, '#ff8a50'], [1, '#ffd870']], body: '#ffe060', sun2: '#ff4f8a', seaFar: '#f06890', seaNear: '#3a1c8c', crest: '#ffe8f0', path: '#ffe060', islFar: '#8a2c8c', islNear: '#2a1060', line: '#1a0840', cloud: '#ff9ab0', cloudSh: '#c048a0', tint: ['#ff70a0', 0.16], dark: 0.08 },
    night: { sky: [[0, '#080830'], [0.6, '#1c1c78'], [1, '#5038b0']], body: '#fff8d0', seaFar: '#2838a8', seaNear: '#080830', crest: '#c8d0ff', path: '#f0e0ff', islFar: '#181860', islNear: '#0a0a30', line: '#04041a', cloud: '#3838a0', cloudSh: '#202070', tint: ['#181868', 0.4], dark: 0.25 },
  };
  const INKS = {
    morning: ['#f6ead0', '#f4b48a', '#8cc4c4', '#3a8a9c', '#1f3a5c', '#e2583e'],
    day: ['#f6ead0', '#9cd0d8', '#58aabe', '#2a7c98', '#1f3a5c', '#e2583e'],
    evening: ['#f8e4b8', '#f09a50', '#d8503a', '#7a3a68', '#28244c', '#f8c860'],
    night: ['#d8dcc8', '#3a5a8c', '#1c2c54', '#0c1428', '#f0d880', '#2a4a70'],
  };
  const TONE = { morning: ['#10245e', '#3f6cc0', '#f4f1e6'], day: ['#10245e', '#3f6cc0', '#f4f1e6'], evening: ['#141a52', '#4a5aa8', '#f6ecd8'], night: ['#040818', '#17306e', '#a8c0e8'] };
  const tone = (c, time) => {
    const l = lum(c);
    const T = TONE[time];
    return l < 0.55 ? mixHex(T[0], T[1], l / 0.55) : mixHex(T[1], T[2], Math.pow((l - 0.55) / 0.45, 1.3));
  };
  const withLine = (pal, f) => mapPal(pal, (c, k, time) => (k === 'line' ? f(time) : c));

  const reg = (id, cfg) => {
    V[id] = cfg;
  };
  // 海の描き方・手描き
  reg('F', { like: 'A', clouds: 'soft', outline: 0, grain: 0, fps: 0, noBands: true, sea: seaField({ gain: 0.62 }), pal: PA });
  reg('G', { like: 'B', clouds: 'painted', outline: 1.5, boil: 0.5, grain: 0.6, fps: 0, sea: seaField({ gain: 0.8, levels: 3 }), pal: mapPal(PB, (c, k) => (k === 'cloud' || k === 'cloudHi' || k === 'crest' || k === 'body' || k === 'path' ? c : mixHex(mixHex(c, '#0c1838', 0.2), k === 'seaNear' || k === 'seaFar' ? '#0a5a6a' : c, 0.18))) });
  reg('H', { like: 'B', outline: 1.2, boil: 0.7, grain: 0.5, fps: 6, bg: bgPencil, sea: seaPencil, pal: withLine(mapPal(PA, (c, k, time) => (time === 'night' ? mixHex(c, '#ffffff', k === 'sky' || k === 'seaFar' || k === 'seaNear' ? 0.25 : 0.1) : mixHex(c, '#ffffff', 0.12))), (time) => (time === 'night' ? '#0c1226' : '#5a4a40')) });
  reg('I', { like: 'E', outline: 1.6, boil: 0.6, grain: 0.4, fps: 8, bg: bgInk, sea: seaInk, pal: withLine(PE, (time) => (time === 'night' ? '#0a0f24' : '#2c2a38')) });
  reg('J', { like: 'C', outline: 0, grain: 0.45, fps: 0, shadow: true, bg: bgCut, sea: seaCut, pal: mapPal(PC, (c, k) => (k === 'body' ? c : mixHex(c, '#efe6d2', 0.14))) });
  // 割り切った絵
  reg('K', { like: 'A', outline: 0, grain: 0, fps: 0, bg: bgPop, sea: seaPop, pal: POP });
  reg('Lsrc', { like: 'C', clouds: 'cel', outline: 3.2, grain: 0, fps: 8, steps: 5, pal: PC });
  reg('L', { like: 'C', draw: drawPixel, pal: PC });
  reg('M', { like: 'A', clouds: 'streak', outline: 0, grain: 0, fps: 0, mono: true, pal: mapPal(PA, (c, k, time) => (k === 'islNear' ? PA[time].line : k === 'islFar' ? mixHex(c, PA[time].line, 0.55) : k === 'seaNear' ? mixHex(c, PA[time].line, 0.35) : c)) });
  reg('N', {
    like: 'C', clouds: 'cel', outline: 2, grain: 0.55, fps: 8, steps: 3,
    pal: mapPal(PC, (c, k, time) => nearest(c, INKS[time])),
    colMap: (c, time) => nearest(c, INKS[time]),
    bgAfter: (ctx, W, H, p, time, e) => {
      dots(ctx, W, 0, e.hz * 0.5, rgba(INKS[time][time === 'night' ? 3 : 4], time === 'night' ? 0.6 : 0.28), e.u, false);
      dots(ctx, W, e.hz + (H - e.hz) * 0.3, H, rgba(INKS[time][time === 'night' ? 3 : 4], 0.45), e.u, true);
    },
  });
  reg('O', { like: 'C', clouds: 'cel', outline: 2, grain: 0.5, fps: 8, steps: 5, pal: mapPal(PC, (c, k, time) => (k === 'body' && time !== 'night' ? '#e2553a' : k === 'body' ? '#f4f1e6' : tone(c, time))), colMap: tone });
  reg('P', { like: 'A', outline: 0, grain: 0, fps: 0, bg: bgPoly, sea: seaPoly, pal: PA });
  // 構図の違い（絵は F と同じ）
  reg('Q', { like: 'A', clouds: 'soft', outline: 0, grain: 0, fps: 0, noBands: true, hz: 0.66, boat: { s: 0.14, y: 0.97 }, sea: seaField({ gain: 0.62 }), pal: PA });
  reg('R', { like: 'A', clouds: 'soft', outline: 0, grain: 0, fps: 0, noBands: true, hz: 0.4, boat: { s: 0.34, y: 0.925, conv: 0.62, fore: 0.5, low: true }, sea: seaField({ gain: 0.62 }), pal: PA });
  reg('S', { like: 'A', clouds: 'soft', outline: 0, grain: 0, fps: 0, noBands: true, hz: 0.13, boat: { s: 0.19, y: 0.8, conv: 0.05, fore: 0.98 }, sea: seaField({ gain: 0.7, persp: 0.22 }), pal: PA });
  reg('T', { like: 'A', clouds: 'soft', outline: 0, grain: 0, fps: 0, hz: 0.47, draw: drawSide, pal: PA });

  A._m = { mapPal, withLine, field, seaField, stroke, paperOf, cloudShape, blooms, bgPencil, seaPencil, bgInk, seaInk, penLines, bodyX };
  A.VARIANTS = 'ABCDEFGHIJKLMNOPQRST'.split('');
  A.LIST = [
    { id: 'A', group: 'アニメの画風', name: '澄んだデジタル背景', note: 'なめらかな空、下から影の付く雲、きらめく海。' },
    { id: 'B', group: 'アニメの画風', name: '手描きの背景画（ポスターカラー）', note: '筆の跡で塗った空と海。船の線が少し揺れる。' },
    { id: 'C', group: 'アニメの画風', name: 'セル画（昔のテレビアニメ）', note: '太い線、平らな色、1秒に8コマの動き。' },
    { id: 'D', group: 'アニメの画風', name: '光の強い今どき', note: '逆光、にじむ光、レンズの光の筋。' },
    { id: 'E', group: 'アニメの画風', name: '淡い色の日常', note: '白っぽい色、細い線、静かな海。' },
    { id: 'F', group: '海の描き方・手描き', name: '海を面で描く（劇場アニメ寄り）', note: 'うねりの明るい面と暗い面を毎コマ計算して描く。線の波をやめた版。' },
    { id: 'G', group: '海の描き方・手描き', name: '厚塗り', note: '暗めの絵の具を重ねた海と雲。うねりを3段の色で。' },
    { id: 'H', group: '海の描き方・手描き', name: '色鉛筆', note: '斜めの線を重ねて塗る。紙の白が残る。夜は紺の紙。' },
    { id: 'I', group: '海の描き方・手描き', name: 'ペンと淡彩', note: 'ペンの線に、薄い水彩を少しずらして置く。' },
    { id: 'J', group: '海の描き方・手描き', name: '切り絵（紙を重ねる）', note: '色紙を切って重ね、影を落とす。波は紙の帯が左右に動く。' },
    { id: 'K', group: '割り切った絵', name: 'シティポップ', note: '80年代のレコードの絵。縞の入った大きな太陽、海は横棒の照り返し。' },
    { id: 'L', group: '割り切った絵', name: 'ドット絵', note: '320×180 で描いて、決めた色だけに寄せて大きくする。' },
    { id: 'M', group: '割り切った絵', name: '影絵', note: '船も島も鳥も黒一色。空と海の色だけで見せる。' },
    { id: 'N', group: '割り切った絵', name: '網点のポスター', note: '6色の刷り色と網点。古い観光ポスター。' },
    { id: 'O', group: '割り切った絵', name: '藍の一色', note: '藍と紙の白だけ。朝夕の太陽だけ朱。' },
    { id: 'P', group: '割り切った絵', name: '面取り（三角の面）', note: '空も海も三角の面で組む。面の明るさが波で入れ替わる。' },
    { id: 'Q', group: '構図の違い', name: '空が主役（水平線を下げる）', note: '絵は F と同じ。空を広く、船を小さく。' },
    { id: 'R', group: '構図の違い', name: '低い目線（船尾に立つ）', note: '絵は F と同じ。船を大きく、釣り人の背中ごしに沖を見る。' },
    { id: 'S', group: '構図の違い', name: '高い見下ろし（海が主役）', note: '絵は F と同じ。ほぼ真上から。海面の模様が広く見える。' },
    { id: 'T', group: '構図の違い', name: '横から（断面）', note: '水面より上は景色、下は水の中。糸が底へ下りるのが見える。' },
  ];
})();
