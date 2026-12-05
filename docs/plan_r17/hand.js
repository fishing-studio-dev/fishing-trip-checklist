/* 景色の見本・その4：手描きの6パターン（21〜26）。anime.js・more.js の後に読み込む。
   ユーザーが「2・8・9 がイメージに近い」と答えたので、その3つを磨いたもの（21〜23）と、2つずつ混ぜたもの（24〜26）。
   船も同じ画材で描く（絵の具の筆跡・色鉛筆の線・ずれた淡彩）。 */
(function () {
  'use strict';
  const A = window.Anime;
  const _ = A._;
  const M = A._m;
  const { V, ISL_FAR, ISL_NEAR, CLOUDS, h2, rgba, mix, mixHex, dab } = _;
  const { stroke, paperOf, cloudShape } = M;
  const HA = -0.95; // the slant of the hand

  // ------------------------------------------------------------------ the boat, drawn in the same medium as the picture
  let bcv = null;
  let bctx = null;
  const texCache = new Map();
  const box = (W, H) => ({ x0: Math.max(0, Math.floor(0.5 * W - 0.36 * H)), y0: Math.floor(0.4 * H), w: Math.ceil(0.72 * H), h: Math.ceil(0.6 * H) });
  function tex(kind, W, H, time, p) {
    const key = `${kind}:${W}x${H}:${time}`;
    let c = texCache.get(key);
    if (c) return c;
    if (texCache.size > 8) texCache.clear();
    c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    const u = H / 540;
    const b = box(W, H);
    x.lineCap = 'round';
    if (kind === 'pencil') {
      const paper = paperOf(time);
      for (let i = 0; i < 1500; i++) {
        const j = h2(i, 3);
        stroke(x, b.x0 + h2(i, 1) * b.w, b.y0 + h2(i, 2) * b.h, (8 + j * 14) * u, HA + (h2(i, 4) - 0.5) * 0.3, i % 3 === 0 ? rgba(paper, 0.45) : rgba(p.line, 0.14 + j * 0.14), (1 + j * 1.2) * u);
      }
    } else {
      for (let i = 0; i < 700; i++) {
        const j = h2(i, 3);
        dab(x, b.x0 + h2(i, 1) * b.w, b.y0 + h2(i, 2) * b.h, (10 + j * 22) * u, (3 + h2(i, 5) * 5) * u, (h2(i, 4) - 0.5) * 0.7, i % 2 ? rgba('#fff4dc', 0.16) : rgba(p.line, 0.13));
      }
    }
    texCache.set(key, c);
    return c;
  }
  const boatHand = (kind) => (ctx, W, H, vid, time, t) => {
    const v = V[vid];
    const u = H / 540;
    if (!bcv || bcv.width !== W || bcv.height !== H) {
      bcv = document.createElement('canvas');
      bcv.width = W;
      bcv.height = H;
      bctx = bcv.getContext('2d');
    }
    const b = box(W, H);
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalCompositeOperation = 'source-over';
    bctx.globalAlpha = 1;
    bctx.clearRect(b.x0, b.y0, b.w, b.h);
    if (kind === 'wash') {
      // the colour is laid a little off the pen line, as a quick wash is
      v.fillOnly = true;
      bctx.save();
      bctx.translate(3 * u, 2.5 * u);
      bctx.globalAlpha = 0.86;
      _.drawBoat(bctx, W, H, vid, time, t);
      bctx.restore();
      v.fillOnly = false;
      v.lineOnly = true;
      _.drawBoat(bctx, W, H, vid, time, t);
      v.lineOnly = false;
    } else {
      _.drawBoat(bctx, W, H, vid, time, t);
      bctx.globalCompositeOperation = 'source-atop';
      bctx.drawImage(tex(kind, W, H, time, v.pal[time]), b.x0, b.y0, b.w, b.h, b.x0, b.y0, b.w, b.h);
      bctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(bcv, b.x0, b.y0, b.w, b.h, b.x0, b.y0, b.w, b.h);
  };

  // ------------------------------------------------------------------ coloured pencil worked over a wash or over paint
  function pencilOver(ctx, W, H, p, time, e, dens = 1) {
    const { hz, u } = e;
    ctx.lineCap = 'round';
    for (let i = 0; i < 1100 * dens; i++) {
      const y = Math.pow(h2(i, 2), 1.7) * hz * 0.8;
      stroke(ctx, h2(i, 1) * W, y, (12 + h2(i, 3) * 20) * u, HA + (h2(i, 4) - 0.5) * 0.3, rgba(p.sky[0][1], 0.16 + h2(i, 5) * 0.16), (1.1 + h2(i, 6) * 1.3) * u);
    }
    CLOUDS[time].forEach(([cx, base, cw, ch], ci) => {
      const by = base * hz;
      const blobs = _.cloudBlobs(ci, cx, base, cw, ch, W, hz, u);
      const hc = _.tempCanvas(W, hz);
      const x = hc.getContext('2d');
      x.lineCap = 'round';
      for (let k = 0; k < 420 * (cw / 0.2) * dens; k++) {
        const fy = Math.pow(h2(ci * 7 + k, 14), 0.6);
        stroke(x, (cx + (h2(ci * 7 + k, 13) - 0.5) * cw * 2.6) * W, by - (1 - fy) * ch * hz * 0.55, (10 + h2(k, 15) * 12) * u, HA, rgba(mixHex(p.cloudSh, p.line, 0.15), 0.2 + 0.4 * fy), 1.2 * u);
      }
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(cloudShape(W, hz, blobs, by, '#000000'), 0, 0);
      ctx.drawImage(hc, 0, 0);
    });
    for (const [isls, col, far] of [[ISL_FAR, p.islFar, true], [ISL_NEAR, p.islNear, false]]) {
      for (const isl of isls) {
        ctx.save();
        _.ridgePath(ctx, W, H, isl);
        ctx.clip();
        for (let i = 0; i < (far ? 70 : 150) * dens; i++) {
          stroke(ctx, (isl.x - isl.w + 2 * isl.w * h2(isl.s + i, 16)) * W, hz - h2(isl.s + i, 17) * isl.h * H, (10 + h2(i, 18) * 14) * u, !far && i % 3 === 0 ? 0.6 : HA, rgba(mixHex(col, p.line, 0.35), far ? 0.35 : 0.5), 1.2 * u);
        }
        ctx.restore();
        _.ridgePath(ctx, W, H, isl);
        ctx.strokeStyle = rgba(p.line, 0.45);
        ctx.lineWidth = 1 * u;
        ctx.stroke();
      }
    }
    for (let i = 0; i < 1500 * dens; i++) {
      const q = Math.pow(h2(i, 20), 1.1);
      const j = h2(i, 23);
      stroke(ctx, h2(i, 21) * W, hz + (H - hz) * q, (20 + 70 * q) * u, (h2(i, 22) - 0.5) * 0.1, j < 0.3 ? rgba(time === 'night' ? '#c8d8f8' : '#ffffff', 0.22) : rgba(mixHex(mixHex(p.seaFar, p.seaNear, q), p.line, 0.3), 0.2 + j * 0.2), (1.1 + 1.6 * q) * u);
    }
    stroke(ctx, W / 2, hz, W, 0.001, rgba(p.line, 0.5), 1.2 * u);
  }

  const lineOf = (day, night) => (time) => (time === 'night' ? night : day);
  const PB = V.B.pal;
  const PE = V.E.pal;

  // 磨いた3つ
  V.H1 = { like: 'B', clouds: 'painted', outline: 1.5, boil: 0.55, grain: 0.55, fps: 0, sea: M.seaField({ gain: 0.75, levels: 3 }), boatDraw: boatHand('paint'), pal: PB };
  V.H2 = { like: 'B', outline: 1.2, boil: 0.7, grain: 0.6, fps: 6, bg: M.bgPencil, sea: M.seaPencil, boatDraw: boatHand('pencil'), pal: V.H.pal };
  V.H3 = { like: 'E', outline: 1.6, boil: 0.6, grain: 0.5, fps: 8, bg: M.bgInk, sea: M.seaInk, boatDraw: boatHand('wash'), pal: V.I.pal };
  // 混ぜた3つ
  V.H4 = {
    like: 'B', clouds: 'painted', outline: 1.7, boil: 0.6, grain: 0.55, fps: 8,
    bgAfter: M.penLines,
    sea: (ctx, W, H, vid, time, t) => {
      _.drawSea(ctx, W, H, vid, time, t);
      M.seaInk(ctx, W, H, vid, time, t);
    },
    boatDraw: boatHand('paint'),
    pal: M.withLine(PB, lineOf('#2a2430', '#070b18')),
  };
  V.H5 = {
    like: 'E', outline: 1.2, boil: 0.7, grain: 0.6, fps: 6,
    bg: (ctx, W, H, p, time, e) => {
      M.bgInk(ctx, W, H, p, time, e, { pen: false });
      pencilOver(ctx, W, H, p, time, e, 1);
    },
    sea: M.seaPencil,
    boatDraw: boatHand('pencil'),
    pal: M.withLine(PE, lineOf('#5a4a40', '#0c1226')),
  };
  V.H6 = {
    like: 'B', clouds: 'painted', outline: 1.2, boil: 0.7, grain: 0.6, fps: 6,
    bgAfter: (ctx, W, H, p, time, e) => pencilOver(ctx, W, H, p, time, e, 0.8),
    sea: (ctx, W, H, vid, time, t) => {
      _.drawSea(ctx, W, H, vid, time, t);
      M.seaPencil(ctx, W, H, vid, time, t);
    },
    boatDraw: boatHand('pencil'),
    pal: M.withLine(PB, lineOf('#4a3c34', '#0c1226')),
  };

  A.LIST3 = [
    { id: 'H1', no: 21, group: '2・8・9 を磨いたもの', name: 'ポスターカラー（2を磨いた）', note: '海を、うねりの明るい面と暗い面で塗る。船にも筆の跡。' },
    { id: 'H2', no: 22, group: '2・8・9 を磨いたもの', name: '色鉛筆（8を磨いた）', note: '空の線をおだやかにして、船も色鉛筆の線で塗る。' },
    { id: 'H3', no: 23, group: '2・8・9 を磨いたもの', name: 'ペンと淡彩（9を磨いた）', note: '船も、ペンの線から少しずれた薄い色で塗る。' },
    { id: 'H4', no: 24, group: '2つを混ぜたもの', name: 'ペンの線＋ポスターカラー（9の線と2の塗り）', note: '絵の具で塗った上に、ペンで輪郭と波の線を入れる。' },
    { id: 'H5', no: 25, group: '2つを混ぜたもの', name: '淡彩＋色鉛筆（9の塗りと8の線）', note: '薄い水彩の上に、色鉛筆で影と波を重ねる。ペンの線は無し。' },
    { id: 'H6', no: 26, group: '2つを混ぜたもの', name: 'ポスターカラー＋色鉛筆（2の塗りと8の線）', note: '絵の具で塗った上に、色鉛筆で影と波を重ねる。' },
  ];
})();
