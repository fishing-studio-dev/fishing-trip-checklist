// 景色（2.5D・リアル調）の自分の船（PLAN_R18）。後ろ上から見た絵を Canvas 2D で描く：船体・装備・人・糸・上がる魚・灯り。
// 光は太陽（月）の向きと色（scenery.js の light / shade）で決まる：日の当たる側は明るく、反対側と物の下に影が落ちる。
// 形は「船の単位」（幅の半分が 0.5、長さが 3.0、船尾が y=0、船首が y=-3.0、右舷が +x、高さ h）で持ち、斜めから見た形に写す。
import { TAU, h2, clamp, lerp, mixHex, rgba, lit } from './scenery.js';
import { smooth, foamPuffsIn, canvasOf } from './sceneTex.js';
import { drawFish, fishUnits } from './fish2d.js';

const LEN = 3.0; // the hull's length in boat units (the beam is 1)
const FORE = 0.6; // how much a length along the deck is foreshortened (the eye looks down at about 37°)
const LIFT = 0.8; // how far a height lifts a point up the screen
const CONV = 0.16; // how much the bow narrows with distance

// 船型ごとの形と持ち場
const MODELS = {
  skiff_1: {
    size: 0.16,
    open: true,
    side: [[0.4, 0], [0.47, -0.3], [0.5, -0.7], [0.5, -1.5], [0.47, -1.95], [0.4, -2.3], [0.29, -2.6], [0.15, -2.85], [0, -3.0]],
    sheer: (y) => 0.2 + 0.2 * smooth(1.5, 3.0, -y),
    deck: 0.05,
    stations: {
      helm: { pos: [0.1, -0.5], arm: [0.03, -0.12, 0.34] },
      starboard: { pos: [0.27, -1.36], holder: [0.47, -1.4], tip: [1.02, -1.58] },
      port: { pos: [-0.27, -1.36], holder: [-0.47, -1.4], tip: [-1.02, -1.58] },
      bowStarboard: { pos: [0.12, -2.12], holder: [0.34, -2.34], tip: [0.84, -2.66] },
      bowPort: { pos: [-0.12, -2.12], holder: [-0.34, -2.34], tip: [-0.84, -2.66] },
      stern: { pos: [0.12, -0.36], arm: [0.1, 0.03, 0.3] },
      sternPort: { pos: [-0.22, -0.38], arm: [-0.25, 0.03, 0.3] },
      hauler: { pos: [0.26, -1.9], arm: [0.42, -2.0, 0.42] },
      haulerAft: { pos: [0.25, -1.58], arm: [0.4, -1.84, 0.3] },
      fishbox: { pos: [0, -0.98], arm: [0, -1.2, 0.3] },
    },
    fishBox: [-0.15, -1.14, 0.15, -1.5],
    tray: [-0.38, -0.36, 0.06, -0.68],
    baskets: [[-0.27, -0.66], [-0.28, -0.96]],
    haulerAt: [0.44, -2.0],
    lampAt: [0, -1.92],
    mh: { y0: -0.34, y1: -2.42, h: 1.02, n: 4 }, // メタハラ：船尾と船首の柱に張った線に、電球が4つ
  },
  cruiser_2: {
    size: 0.19,
    open: false,
    side: [[0.43, 0], [0.48, -0.3], [0.5, -0.8], [0.5, -1.7], [0.46, -2.1], [0.38, -2.4], [0.27, -2.68], [0.14, -2.88], [0, -3.0]],
    sheer: (y) => 0.28 + 0.24 * smooth(1.4, 3.0, -y),
    deck: 0.1,
    house: { x: 0.27, y0: -0.76, y1: -1.36, h: 0.8 },
    stations: {
      helm: { pos: [0.02, -0.6], arm: [0.02, -0.76, 0.5] },
      starboard: { pos: [0.38, -1.84], holder: [0.47, -1.88], tip: [1.02, -2.06] },
      port: { pos: [-0.38, -1.84], holder: [-0.47, -1.88], tip: [-1.02, -2.06] },
      bowStarboard: { pos: [0.13, -2.36], holder: [0.3, -2.48], tip: [0.82, -2.78] },
      bowPort: { pos: [-0.13, -2.36], holder: [-0.3, -2.48], tip: [-0.82, -2.78] },
      stern: { pos: [0.1, -0.3], arm: [0.1, 0.03, 0.36] },
      sternPort: { pos: [-0.25, -0.32], arm: [-0.28, 0.03, 0.36] },
      hauler: { pos: [0.3, -2.12], arm: [0.43, -2.2, 0.5] },
      haulerAft: { pos: [0.37, -1.86], arm: [0.43, -2.06, 0.4] },
      fishbox: { pos: [-0.06, -0.42], arm: [0.14, -0.44, 0.36] },
    },
    fishBox: [0.1, -0.26, 0.4, -0.6],
    tray: [-0.45, -0.05, -0.07, -0.33],
    baskets: [[-0.36, -0.5], [-0.37, -0.72]],
    haulerAt: [0.44, -2.2],
    lampAt: [0, -1.06],
    mh: { y0: -0.18, y1: -2.6, h: 1.16, n: 8 }, // メタハラ：操舵室の上を通る線に、電球が8つ
  },
};
const ROD_STATIONS = ['starboard', 'port', 'bowStarboard', 'bowPort'];
const modelOf = (id) => MODELS[id] || MODELS.skiff_1;

/** Fine grain for painted and weathered surfaces: dark and light specks, kept once. (Hash noise: nothing random.) */
let grainTile = null;
export function grain() {
  if (grainTile) return grainTile;
  const N = 96;
  grainTile = canvasOf(N, N);
  const g = grainTile.getContext('2d');
  const im = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const y = (i / N) | 0;
    const a = h2(x, y * 7 + 3);
    const b = h2((x >> 1) + 40, (y >> 2) * 5 + 9); // short streaks along the hull
    const v = (a - 0.5) * 0.7 + (b - 0.5) * 0.6;
    const dark = v < 0;
    im.data[i * 4] = dark ? 20 : 255;
    im.data[i * 4 + 1] = dark ? 24 : 255;
    im.data[i * 4 + 2] = dark ? 34 : 250;
    im.data[i * 4 + 3] = Math.min(255, Math.abs(v) * 2 * 255 * (dark ? 0.1 : 0.06));
  }
  g.putImageData(im, 0, 0);
  return grainTile;
}

export function createBoat() {
  let layer = null; // the boat is drawn here first, then lit as one thing and put on the sea
  const worker = { x: 0.1, y: -0.5, model: '' };
  const crew = { x: 0, y: -0.98 };
  const fishFx = [];
  const caught = []; // what came aboard while this picture was up (used when the scene gives no `hold`)
  let lastRt = 0;

  /**
   * Draw the boat with its point (the middle of the hull) at (view.cx, view.cy).
   * o: { rt (real seconds), tw (the same, in steps), amp (how much the sea moves the boat), yaw (rad, how far the bow has swung
   * ahead of the view), moored, body ({ az, alt, isSun, show } or null), sunRel (the light's bearing off the bow) }
   */
  function draw(main, view, p, st, o) {
    let ctx = main;
    const M = modelOf(st.boatModel);
    const { H, u } = view;
    const S = M.size * H;
    const rt = o.rt;
    const tw = o.tw == null ? rt : o.tw;
    const dt = clamp(rt - lastRt, 0, 0.5);
    lastRt = rt;
    const sea = st.mode === 'sea';
    const night = p.night;
    const show = o.body ? o.body.show : 0.3; // how strong the direct light is
    const sunRel = o.sunRel || 0;
    const sunSide = Math.sin(sunRel) >= 0 ? 1 : -1; // +1: the light comes from the right
    const front = Math.cos(sunRel) > 0.2; // the light comes from ahead: what faces the viewer is in shade
    const lowSun = o.body && o.body.alt < 0.4;
    const L = (hex) => lit(hex, p.light);
    const Sh = (hex, k = 1) => mixHex(L(hex), lit(hex, p.shade), k);
    const shK = 0.35 + 0.65 * show; // shadows are soft under cloud
    const shadow = (a) => rgba(lit('#262c44', p.shade), a * shK);
    const hd = M.deck;
    const sheer = M.sheer;
    const HULL = M.side.concat(M.side.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
    const inset = (k) => HULL.map(([x, y]) => [x * (1 - k / Math.max(0.2, Math.abs(x) + 0.25)), y === -LEN ? y + k * 1.6 : y < -2.1 ? y + k * 0.8 : y === 0 ? y - k * 0.5 : y]);
    const gun = HULL.map(([x, y]) => [x, y, sheer(y)]);
    const floor = inset(0.11).map(([x, y]) => [x * 0.97, y, hd]);
    const gunIn = inset(0.035).map(([x, y]) => [x, y, sheer(y)]); // the inner edge of the gunwale's cap

    const P = (x, y, h = 0) => {
      const k = 1 - CONV * (-y / LEN);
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
    const fill = (col) => {
      ctx.fillStyle = col;
      ctx.fill();
    };
    const stroke = (col, w) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    /** A left-to-right gradient between two boat points: lit on the sun's side, shaded on the other. */
    const sideGrad = (xa, xb, y, h, hex, k = 0.7) => {
      const [X0] = P(xa, y, h);
      const [X1] = P(xb, y, h);
      const g = ctx.createLinearGradient(X0, 0, X1 === X0 ? X0 + 1 : X1, 0);
      g.addColorStop(0, sunSide > 0 ? Sh(hex, k) : L(hex));
      g.addColorStop(1, sunSide > 0 ? L(hex) : Sh(hex, k));
      return g;
    };
    const seg = (a, c, col, w) => {
      const [x0, y0] = P(a[0], a[1], a[2] || 0);
      const [x1, y1] = P(c[0], c[1], c[2] || 0);
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    /** A box standing on `base`: its shadow, the face toward the viewer, its top. */
    const box = (x0, y0, x1, y1, h, top, face, base = hd) => {
      ctx.fillStyle = shadow(0.42);
      path([[x0 - sunSide * 0.07, y0 + 0.03, base], [x1 - sunSide * 0.07, y0 + 0.03, base], [x1 - sunSide * 0.07, y1, base], [x0 - sunSide * 0.07, y1, base]]);
      ctx.fill();
      path([[x0, y0, h], [x1, y0, h], [x1, y0, base], [x0, y0, base]]);
      fill(front ? Sh(face, 0.85) : Sh(face, 0.25));
      path([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]]);
      fill(sideGrad(x0, x1, y0, h, top, 0.3));
    };
    /** A round thing standing on `base` (a tub, a bucket, a drum): radius r, top at h. */
    const tub = (x, y, r, h, wall, inside, base = hd) => {
      const [X, Yb] = P(x, y, base);
      const [, Yt] = P(x, y, h);
      const rx = r * S;
      const ry = r * S * FORE;
      ctx.fillStyle = shadow(0.4);
      ctx.beginPath();
      ctx.ellipse(X - sunSide * 0.06 * S, Yb + 0.01 * S, rx * 1.05, ry * 1.05, 0, 0, TAU);
      ctx.fill();
      const g = ctx.createLinearGradient(X - rx, 0, X + rx, 0);
      g.addColorStop(0, sunSide > 0 ? Sh(wall, 0.8) : L(wall));
      g.addColorStop(1, sunSide > 0 ? L(wall) : Sh(wall, 0.8));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(X, Yb, rx * 0.9, ry * 0.9, 0, 0, Math.PI);
      ctx.lineTo(X - rx, Yt);
      ctx.ellipse(X, Yt, rx, ry, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = L(wall);
      ctx.beginPath();
      ctx.ellipse(X, Yt, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = inside;
      ctx.beginPath();
      ctx.ellipse(X, Yt + ry * 0.08, rx * 0.84, ry * 0.8, 0, 0, TAU);
      ctx.fill();
      return [X, Yt, rx, ry];
    };

    const amp = o.amp == null ? 1 : o.amp;
    const midY = (LEN / 2) * S * FORE; // the hull's middle, measured up from the stern
    const moorK = o.moored ? 0.4 : 1;
    ctx.save();
    ctx.translate(view.cx, view.cy + moorK * Math.sin(tw * 1.3) * 2.2 * u * amp);
    ctx.rotate(moorK * Math.sin(tw * 0.9 + 1) * 0.02 * amp + clamp(o.yaw || 0, -0.5, 0.5) * 0.7);
    ctx.translate(0, midY); // (the stern is the origin of the boat's own frame)
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // ---------------------------------------------------------------- the water round the hull
    {
      // the hull darkens the water beside it, more on the side away from the light
      ctx.save();
      ctx.translate(-sunSide * 0.16 * S, -midY + 0.06 * S);
      ctx.scale(1, 1.75 * FORE);
      const g = ctx.createRadialGradient(0, 0, 0.2 * S, 0, 0, 1.0 * S);
      const dk = (p.wave === 'calm' ? 0.34 : 0.5) * (0.6 + 0.4 * show);
      g.addColorStop(0, rgba(p.seaDark, dk));
      g.addColorStop(0.6, rgba(p.seaDark, dk * 0.45));
      g.addColorStop(1, rgba(p.seaDark, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-S, -S, S * 2, S * 2);
      ctx.restore();
      // the hull seen again in the water under the stern, broken by the ripples
      const hullC = M.open ? '#e8e6de' : '#eeeeea';
      for (let j = 0; j < 7; j++) {
        const f = j / 7;
        const w = (0.37 - f * 0.1) * S;
        ctx.fillStyle = rgba(Sh(hullC, 0.7), 0.36 * (1 - f) * (1 - night * 0.5));
        ctx.beginPath();
        ctx.ellipse(Math.sin(tw * 1.7 + j * 1.3) * 0.02 * S, (0.05 + f * 0.3) * S, w, 0.017 * S, 0, 0, TAU);
        ctx.fill();
      }
      // foam along the waterline
      const pf = foamPuffsIn(mixHex(L('#ffffff'), '#8a98b4', night * 0.8));
      const sp = sea ? clamp(Math.abs(st.boat.speed || 0) / 6, 0, 1) : 0;
      for (let k = 0; k < 30; k++) {
        const s = h2(k, 80);
        const sgn = k % 2 ? 1 : -1;
        const life = 0.5 + 0.5 * Math.sin(tw * (0.8 + s * 1.4) + k * 1.9);
        const yy = k < 6 ? 0.06 + s * 0.12 : -s * (LEN - 0.25);
        const half = k < 6 ? 0 : lerp(0.5, 0.06, smooth(1.9, 3.0, -yy));
        const xx = k < 6 ? (s - 0.5) * 0.74 : sgn * (half + 0.03 + 0.03 * Math.sin(tw * 1.2 + k));
        const [X, Y] = P(xx, yy);
        const r = (0.07 + 0.07 * life) * S * (0.6 + 0.4 * amp) * (1 + sp * 0.8);
        ctx.globalAlpha = (0.25 + 0.5 * life) * Math.min(1, 0.5 + 0.4 * amp + sp * 0.5);
        ctx.drawImage(pf[k % 3], X - r, Y - r * 0.45, r * 2, r * 0.9);
      }
      ctx.globalAlpha = 1;
    }

    // the hull under the water shows pale beside the boat; right at the hull the water is dark
    {
      const under = mixHex(mixHex(p.seaLight, '#8fd8cc', 0.45), p.seaMid, 0.35 + 0.4 * night);
      path(HULL.map(([x, y]) => [x * 1.02, y, 0]));
      for (const [w, a] of [[0.2, 0.1], [0.13, 0.13], [0.07, 0.16]]) stroke(rgba(under, a * (1 - 0.6 * night)), w * S);
      stroke(rgba(p.seaDark, 0.55), 0.03 * S);
    }

    // ---------------------------------------------------------------- the hull
    // From here to the motor everything is drawn on a layer of its own, in the boat's frame, so that the light of the
    // scene can be laid over the whole boat at once (C400: the boat must belong to the picture).
    const LW = Math.ceil(5 * S);
    const LH = Math.ceil(4.1 * S);
    const LOY = Math.ceil(3.4 * S); // the stern's line in the layer
    if (!layer || layer.width !== LW || layer.height !== LH) layer = canvasOf(LW, LH);
    ctx = layer.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, LW, LH);
    ctx.translate(LW / 2, LOY);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const hullMain = M.open ? '#f0efe8' : '#f4f4f0';
    // the outside under the gunwale (seen at the stern quarters)
    path(HULL.map(([x, y]) => [x * 0.95, y, 0]));
    fill(Sh(M.open ? '#cfd3d2' : '#d6dade', 0.8));
    // the inside of the sides
    path(gun);
    fill(Sh(M.open ? '#d9dedb' : '#e2e6e4', 0.45));
    ctx.save();
    path(gun);
    ctx.clip();
    {
      const g = ctx.createLinearGradient(-0.55 * S, 0, 0.55 * S, 0);
      const dark = rgba(lit('#6f7a8c', p.shade), 0.55 * shK);
      const bright = rgba(L('#ffffff'), 0.3 * show);
      g.addColorStop(0, sunSide > 0 ? bright : dark);
      g.addColorStop(0.5, 'rgba(0,0,0,0)');
      g.addColorStop(1, sunSide > 0 ? dark : bright);
      ctx.fillStyle = g;
      ctx.fillRect(-S, -LEN * S, 2 * S, (LEN + 1) * S);
    }
    // 肋骨（内側の壁の縦のすじ）
    ctx.strokeStyle = rgba(lit('#3a4458', p.shade), 0.28);
    ctx.lineWidth = Math.max(0.6, 0.012 * S);
    for (let i = 0; i < gun.length; i++) {
      const [gx, gy, gh] = gun[i];
      if (gy > -0.1 || gy < -2.7 || i % 1 !== 0) continue;
      for (const f of [0, 0.5]) {
        const j = Math.min(gun.length - 1, i + 1);
        const x = lerp(gx, gun[j][0], f);
        const y = lerp(gy, gun[j][1], f);
        if (Math.abs(x) < 0.2) continue;
        const k2 = 1 - 0.11 / Math.max(0.2, Math.abs(x) + 0.25);
        path([[x * 0.96, y, lerp(gh, gun[j][2], f)], [x * k2 * 0.97, y, hd]], false);
        ctx.stroke();
      }
    }
    // the deck
    path(floor);
    {
      const [, yb] = P(0, 0, hd);
      const [, yf] = P(0, -LEN, hd);
      const g = ctx.createLinearGradient(0, yb, 0, yf);
      if (M.open) {
        g.addColorStop(0, Sh('#a48a6a', 0.25));
        g.addColorStop(1, Sh('#b89c7c', 0.1));
      } else {
        g.addColorStop(0, Sh('#3f7a5c', 0.3));
        g.addColorStop(1, Sh('#4a8868', 0.1));
      }
      fill(g);
    }
    ctx.save();
    path(floor);
    ctx.clip();
    if (M.open) {
      // すのこ：1枚ずつ少し色が違う板と、すき間
      const PL = [-0.42, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.42];
      for (let i = 0; i + 1 < PL.length; i++) {
        const tone = h2(i, 7);
        ctx.fillStyle = tone > 0.5 ? rgba(L('#e8d8bc'), (tone - 0.5) * 0.36) : rgba(lit('#3a2c20', p.light), (0.5 - tone) * 0.3);
        path([[PL[i], -0.02, hd], [PL[i + 1], -0.02, hd], [PL[i + 1] * 0.84, -2.3, hd], [PL[i] * 0.84, -2.3, hd]]);
        ctx.fill();
      }
      for (const px of PL.slice(1, -1)) {
        path([[px, -0.02, hd], [px * 0.84, -2.3, hd]], false);
        stroke(rgba(lit('#3a2a1c', p.light), 0.5), Math.max(0.5, 0.7 * u));
      }
      for (let k = 1; k < 6; k++) {
        path([[-0.45, -k * 0.4, hd], [0.45, -k * 0.4, hd]], false);
        stroke(rgba(lit('#3a2a1c', p.light), 0.22), Math.max(0.5, 0.6 * u));
      }
    } else {
      // 甲板：すべり止めの塗り。ハッチと排水の筋
      for (let i = 0; i < 26; i++) {
        const [X, Y] = P((h2(i, 21) - 0.5) * 0.8, -0.05 - h2(i, 22) * 2.6, hd);
        ctx.fillStyle = rgba(i % 2 ? L('#8fc0a0') : lit('#16301f', p.light), 0.1);
        ctx.beginPath();
        ctx.ellipse(X, Y, (0.05 + h2(i, 23) * 0.1) * S, (0.015 + h2(i, 24) * 0.03) * S, 0, 0, TAU);
        ctx.fill();
      }
    }
    // worn and wet places
    for (let i = 0; i < 10; i++) {
      const [X, Y] = P((h2(i, 31) - 0.5) * 0.7, -0.1 - h2(i, 32) * 2.2, hd);
      ctx.fillStyle = rgba(i % 2 ? L('#f4ead4') : lit('#201a14', p.light), 0.09);
      ctx.beginPath();
      ctx.ellipse(X, Y, (0.04 + h2(i, 33) * 0.08) * S, (0.012 + h2(i, 34) * 0.03) * S, 0, 0, TAU);
      ctx.fill();
    }
    // the dark line where the side meets the deck, and the side's shadow across the deck
    path(floor);
    stroke(rgba(lit('#1c2030', p.shade), 0.55), 0.03 * S);
    {
      const g = ctx.createLinearGradient(sunSide * 0.5 * S, 0, sunSide * (lowSun ? -0.1 : 0.12) * S, 0);
      g.addColorStop(0, shadow(0.62));
      g.addColorStop(1, shadow(0));
      ctx.fillStyle = g;
      ctx.fillRect(-S, -LEN * S, 2 * S, (LEN + 1) * S);
    }
    ctx.restore();
    ctx.restore();

    // ---------------------------------------------------------------- what stands on the deck, far things first
    const items = [];
    const add = (y, fn) => items.push({ y, fn });

    // the covered bow: a small deck with a bitt and the anchor
    const bowY = M.open ? -2.36 : -2.5;
    add(-LEN, () => {
      const pts = gun.filter(([, y]) => y <= bowY + 0.01);
      const hb = sheer(bowY);
      path(pts);
      fill(sideGrad(-0.4, 0.4, bowY, hb, M.open ? '#ecebe4' : '#eef0ee', 0.4));
      // its after edge drops to the deck
      const half = Math.abs(pts[0][0]);
      path([[half, bowY, hb], [-half, bowY, hb], [-half * 0.97, bowY, hd], [half * 0.97, bowY, hd]]);
      fill(Sh(M.open ? '#d8d6cc' : '#dfe3e1', front ? 0.85 : 0.3));
      // bitt
      const [bx, bby] = P(0, bowY - 0.2, hb);
      ctx.fillStyle = shadow(0.4);
      ctx.beginPath();
      ctx.ellipse(bx - sunSide * 0.04 * S, bby + 0.01 * S, 0.05 * S, 0.025 * S, 0, 0, TAU);
      ctx.fill();
      seg([0, bowY - 0.2, hb], [0, bowY - 0.2, hb + 0.1], L('#5a5650'), 0.035 * S);
      seg([-0.05, bowY - 0.2, hb + 0.07], [0.05, bowY - 0.2, hb + 0.07], L('#6a665e'), 0.022 * S);
      // the stem head
      seg([0, -LEN + 0.03, sheer(-LEN)], [0, -LEN - 0.02, sheer(-LEN) + 0.1], L('#d8d4c8'), 0.03 * S);
      if (!M.open) {
        // 手すり（船首）
        ctx.strokeStyle = L('#c8ccd0');
        ctx.lineWidth = Math.max(1, 0.012 * S);
        ctx.beginPath();
        const rail = gun.filter(([, y]) => y <= -2.3);
        rail.forEach(([x, y, h], i) => {
          const [X, Y] = P(x * 0.96, y, h + 0.2);
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        });
        ctx.stroke();
        for (const [x, y, h] of rail.filter((_, i) => i % 2 === 0)) seg([x * 0.96, y, h], [x * 0.96, y, h + 0.2], L('#c8ccd0'), Math.max(1, 0.01 * S));
      }
    });

    if (M.open) {
      // 腰掛けの板（2枚）
      for (const ty of [-1.72, -0.9]) add(ty, () => box(-0.47, ty, 0.47, ty - 0.11, 0.15, '#c9b594', '#94805e'));
      // 燃料タンク（赤）とバケツ
      add(-0.2, () => {
        box(0.2, -0.12, 0.38, -0.3, 0.15, '#c8402e', '#a03022');
        const [X, Y] = P(0.29, -0.21, 0.15);
        ctx.fillStyle = L('#2a2a2c');
        ctx.beginPath();
        ctx.arc(X, Y, 0.018 * S, 0, TAU);
        ctx.fill();
      });
      add(-0.3, () => tub(-0.3, -0.3, 0.07, hd + 0.12, '#2f62a8', Sh('#16305a', 0.6)));
      // ロープの束と、浮き玉（船首）
      add(-2.2, () => {
        const [rx, ry] = P(0.2, -2.16, hd);
        ctx.strokeStyle = Sh('#d9cdb0', 0.25);
        ctx.lineWidth = 0.016 * S;
        for (const rr of [0.08, 0.056, 0.032]) {
          ctx.beginPath();
          ctx.ellipse(rx, ry, rr * S, rr * S * FORE, 0, 0, TAU);
          ctx.stroke();
        }
        const [fx, fy] = P(-0.2, -2.2, hd + 0.05);
        ctx.fillStyle = shadow(0.4);
        ctx.beginPath();
        ctx.ellipse(fx - sunSide * 0.04 * S, fy + 0.04 * S, 0.055 * S, 0.03 * S, 0, 0, TAU);
        ctx.fill();
        const fg = ctx.createRadialGradient(fx + sunSide * 0.015 * S, fy - 0.02 * S, 0.004 * S, fx, fy, 0.058 * S);
        fg.addColorStop(0, L('#ffb066'));
        fg.addColorStop(1, Sh('#c8501e', 0.5));
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fx, fy, 0.052 * S, 0, TAU);
        ctx.fill();
      });
    } else {
      // 前の甲板のハッチ（魚倉のふた）
      for (const [hx, hy] of [[-0.14, -1.62], [0.14, -1.62], [0, -2.06]]) {
        add(hy - 0.2, () => {
          box(hx - 0.12, hy, hx + 0.12, hy - 0.22, hd + 0.045, '#e4e6e2', '#b8bcba');
          seg([hx - 0.04, hy - 0.11, hd + 0.05], [hx + 0.04, hy - 0.11, hd + 0.05], L('#8a8f96'), Math.max(1, 0.012 * S));
        });
      }
    }

    // 魚倉（クーラー）：白い箱に青いふた
    {
      const [x0, y0, x1, y1] = M.fishBox;
      add(y0, () => {
        box(x0, y0, x1, y1, hd + 0.17, '#3a6f9e', '#e9ecea');
        path([[x0, y0, hd + 0.17], [x1, y0, hd + 0.17], [x1, y1, hd + 0.17], [x0, y1, hd + 0.17]]);
        stroke(rgba(L('#ffffff'), 0.5), Math.max(0.5, 0.008 * S));
        const my = (y0 + y1) / 2;
        seg([lerp(x0, x1, 0.32), my, hd + 0.175], [lerp(x0, x1, 0.68), my, hd + 0.175], L('#d8dde0'), 0.016 * S);
      });
    }

    // 釣れた魚：ふたの無い白い箱に氷、その上に魚（何が釣れたかを絵で見せる。PLAN_R18 段4）
    const holdList = (() => {
      const src = st.hold && st.hold.length ? st.hold : null;
      const out = [];
      if (src) {
        const total = src.reduce((a, h) => a + h.n, 0);
        const sorted = src.filter((h) => h.n > 0).sort((a, b) => b.n - a.n || (a.species < b.species ? -1 : 1));
        for (const h of sorted) {
          const k = Math.max(1, Math.round((6 * h.n) / Math.max(1, total)));
          for (let i = 0; i < k && out.length < 6; i++) out.push({ species: h.species, kg: h.kg || 0.3 });
        }
      } else for (const f of caught.slice(-6)) out.push(f);
      return out;
    })();
    /** A fish lying flat on a level at height h: (x, y) boat units, turned by `ang` in the deck's plane. */
    const flatFish = (f, x, y, h, ang, o = {}) => {
      const [X, Y] = P(x, y, h);
      ctx.save();
      ctx.translate(X, Y);
      ctx.scale(1, FORE + 0.12);
      ctx.rotate(ang);
      drawFish(ctx, f.species, clamp(fishUnits(f.species, f.kg) * 1.5, 0.15, o.max || 0.56) * S * (o.k || 1), { light: p.light, shade: p.shade, seed: o.seed || 0, flap: o.flap || 0, wet: 0.7 * (0.4 + 0.6 * show) });
      ctx.restore();
    };
    const trayAt = M.tray;
    if (sea && holdList.length) {
      const [x0, y0, x1, y1] = trayAt;
      add(y0 + 0.02, () => {
        const th = hd + 0.07;
        box(x0, y0, x1, y1, th, '#f2f4f2', '#e4e8e6');
        // ice inside
        path([[x0 + 0.02, y0 - 0.02, th], [x1 - 0.02, y0 - 0.02, th], [x1 - 0.02, y1 + 0.02, th], [x0 + 0.02, y1 + 0.02, th]]);
        fill(sideGrad(x0, x1, y0, th, '#cfe2ea', 0.35));
        for (let i = 0; i < 26; i++) {
          const [X, Y] = P(lerp(x0 + 0.03, x1 - 0.03, h2(i, 201)), lerp(y0 - 0.03, y1 + 0.03, h2(i, 203)), th);
          ctx.fillStyle = rgba(L('#ffffff'), 0.55 + 0.4 * h2(i, 205));
          ctx.fillRect(X, Y, Math.max(1, 0.016 * S), Math.max(1, 0.01 * S));
        }
        // the fish, the far ones first
        const n = holdList.length;
        const rows = n > 3 ? 2 : 1;
        const per = Math.ceil(n / rows);
        const max = (x1 - x0) * (per > 2 ? 0.62 : 0.86);
        holdList.forEach((f, i) => {
          const r = Math.floor(i / per);
          const c = i % per;
          const fx = lerp(x0, x1, (c + 0.5) / per) + (h2(i, 211) - 0.5) * 0.03;
          const fy = lerp(y1, y0, (r + 0.5) / rows) + (h2(i, 213) - 0.5) * 0.02;
          flatFish(f, fx, fy, th + 0.01 + r * 0.004, (i % 2 ? Math.PI : 0) + (h2(i, 217) - 0.5) * 0.4, { seed: i, max });
        });
      });
    }

    // 延縄のかご（縄を入れた桶）
    if (st.longlineId) {
      for (const [x, y] of M.baskets) {
        add(y, () => {
          const [X, Y, rx, ry] = tub(x, y, 0.1, hd + 0.09, '#c9a66a', Sh('#8a6a3a', 0.5));
          ctx.strokeStyle = L('#f0e6c8');
          ctx.lineWidth = Math.max(0.8, 0.012 * S);
          for (const r of [0.72, 0.5, 0.28]) {
            ctx.beginPath();
            ctx.ellipse(X, Y + ry * 0.08, rx * r, ry * r, 0, 0, TAU);
            ctx.stroke();
          }
        });
      }
    }

    // 揚げ縄機（右舷の前寄り）：柱の上のドラム
    const hauling = sea && st.llMode === 'haul';
    if (st.haulerId) {
      const [hx, hy] = M.haulerAt;
      add(hy, () => {
        const hb = sheer(hy);
        seg([hx, hy, hb], [hx, hy, hb + 0.16], L('#4a4f55'), 0.04 * S);
        const [X, Y] = P(hx, hy, hb + 0.2);
        const g = ctx.createRadialGradient(X - sunSide * -0.02 * S, Y - 0.02 * S, 0.01 * S, X, Y, 0.085 * S);
        g.addColorStop(0, L('#aab4bc'));
        g.addColorStop(1, Sh('#5d6a72', 0.6));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(X, Y, 0.085 * S, 0.07 * S, 0, 0, TAU);
        ctx.fill();
        const a0 = hauling ? tw * 6 : 0.4;
        ctx.strokeStyle = rgba(lit('#20242a', p.light), 0.8);
        ctx.lineWidth = Math.max(0.8, 0.012 * S);
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * TAU) / 3;
          ctx.beginPath();
          ctx.moveTo(X, Y);
          ctx.lineTo(X + Math.cos(a) * 0.078 * S, Y + Math.sin(a) * 0.064 * S);
          ctx.stroke();
        }
      });
    }

    // 曳き縄の竿（船尾の両角）と、張り出し竿
    if (st.trollId) {
      for (const sgn of [-1, 1]) {
        add(-0.1, () => seg([sgn * 0.4, -0.08, sheer(0)], [sgn * 0.7, 0.16, sheer(0) + 0.5], L('#3a2a1c'), Math.max(1.2, 0.02 * S)));
        if (st.trollId === 'troll_tr2') add(-1.2, () => seg([sgn * 0.49, -1.2, sheer(-1.2)], [sgn * 1.5, -0.72, sheer(-1.2) + 0.75], L('#5a4630'), Math.max(1.4, 0.022 * S)));
      }
    }

    // 竿とリール、糸
    const lines = st.hlLines || [];
    const tips = {};
    for (const name of ROD_STATIONS) {
      const sd = M.stations[name];
      const id = st.reels && st.reels[name];
      if (!id) continue;
      const line = lines.find((l) => l.station === name);
      const active = !!(line && line.active);
      const busy = active && st.station === name && st.working === 'retrieve';
      const ph = line ? line.phase : null;
      const hooked = line ? line.hooked || 0 : 0;
      const sx = sd.tip[0] + sd.tip[1];
      let dip = 0; // the tip pulled down by the weight on the line
      let lift = 0; // the tip raised by the hand or the machine (しゃくり)
      let out = 5; // how far from under the tip the line enters the water (u)
      if (active && !ph) dip = busy ? 0.07 + 0.04 * Math.sin(tw * 9) : 0.03 + 0.016 * Math.sin(tw * 2.2 + sd.tip[0]);
      else if (active) {
        const method = st.method;
        if (ph === 'retrieve' || ph === 'fight') dip = hooked ? Math.min(0.2, 0.1 + 0.025 * hooked) + 0.03 * Math.sin(tw * 11 + sx) : 0.035 + 0.012 * Math.sin(tw * 9 + sx);
        else if (ph === 'snag') dip = 0.14;
        else if (ph === 'drop') dip = 0.012;
        else if (ph === 'sabiki') dip = 0.03 + 0.022 * Math.sin(tw * 17 + sx); // ベイトが付いて穂先がふるえる
        else if (ph === 'jig' || method === 'jigging') {
          // ワンピッチ：すばやくしゃくり上げて、巻きながら戻す
          const c = (((tw * 1.15 + sx * 0.3) % 1) + 1) % 1;
          lift = c < 0.28 ? 0.2 * Math.sin((c / 0.28) * Math.PI * 0.5) : 0.2 * (1 - (c - 0.28) / 0.72);
          dip = 0.03;
        } else if (method === 'negyo') dip = 0.02 + 0.04 * Math.pow(Math.max(0, Math.sin(tw * 4.4 + sx)), 6); // 底をたたく
        else if (method === 'ika') {
          const c = (((tw * 0.34 + sx * 0.2) % 1) + 1) % 1;
          lift = c < 0.3 ? 0.11 * smooth(0, 0.3, c) : 0.11 * (1 - smooth(0.3, 0.55, c)); // 大きくゆっくり誘って、止める
          dip = 0.02;
        } else if (method === 'oyogase' || method === 'otoshikomi') {
          dip = 0.025 + 0.012 * Math.sin(tw * 3.1 + sx) + 0.02 * Math.pow(Math.max(0, Math.sin(tw * 0.7 + sx)), 8); // 生き餌が泳いで穂先が動く
          out = 20 + 8 * Math.sin(tw * 0.5 + sx);
        } else {
          dip = 0.028 + 0.012 * Math.sin(tw * 2.2 + sx);
          lift = 0.05 * Math.pow(Math.max(0, Math.sin(tw * 1.5 + sx)), 3); // 軽い誘い
        }
      }
      const hb = sheer(sd.holder[1]);
      const sgn = Math.sign(sd.tip[0]);
      const hold = P(sd.holder[0], sd.holder[1], hb + 0.03);
      const tip = P(sd.tip[0] - sgn * dip * 0.5, sd.tip[1], hb + 0.42 - dip + lift);
      const swim = out > 6 ? [Math.cos(tw * 0.9 + sx) * 5 * u, Math.sin(tw * 0.9 + sx) * 2 * u] : [0, 0];
      const water = [P(sd.tip[0], sd.tip[1], 0)[0] + sgn * out * u + swim[0], P(sd.tip[0], sd.tip[1], 0)[1] + 0.03 * S + swim[1]];
      tips[name] = { x: tip[0], y: tip[1], wx: water[0], wy: water[1], active };
      const fightK = active && hooked && (ph === 'retrieve' || ph === 'fight') ? 1 : 0;
      add(sd.holder[1], () => {
        // the rod: dark, thicker at the butt, with a thin light along it
        const mx = (hold[0] + tip[0]) / 2;
        const my = (hold[1] + tip[1]) / 2 - (7 - dip * 70) * u;
        ctx.strokeStyle = L('#2a221c');
        ctx.lineWidth = Math.max(1.2, 0.02 * S);
        ctx.beginPath();
        ctx.moveTo(hold[0], hold[1]);
        ctx.quadraticCurveTo(mx, my, lerp(hold[0], tip[0], 0.6), lerp(hold[1], tip[1], 0.6) - (4 - dip * 40) * u);
        ctx.stroke();
        ctx.lineWidth = Math.max(0.8, 0.011 * S);
        ctx.beginPath();
        ctx.moveTo(hold[0], hold[1]);
        ctx.quadraticCurveTo(mx, my, tip[0], tip[1]);
        ctx.stroke();
        ctx.strokeStyle = rgba(L('#c8b8a0'), 0.5);
        ctx.lineWidth = Math.max(0.5, 0.6 * u);
        ctx.beginPath();
        ctx.moveTo(hold[0], hold[1] - 1 * u);
        ctx.quadraticCurveTo(mx, my - 1 * u, tip[0], tip[1] - 0.6 * u);
        ctx.stroke();
        // the reel at the foot of the rod
        if (id === 'machine_af1') {
          // 自動釣り機：箱とドラム
          ctx.fillStyle = sideGrad(sd.holder[0] - 0.07, sd.holder[0] + 0.07, sd.holder[1], hb, '#d8dadc', 0.6);
          ctx.beginPath();
          ctx.roundRect(hold[0] - 0.07 * S, hold[1] - 0.1 * S, 0.14 * S, 0.12 * S, 0.012 * S);
          ctx.fill();
          ctx.fillStyle = L('#2f6fae');
          ctx.fillRect(hold[0] - 0.07 * S, hold[1] - 0.045 * S, 0.14 * S, 0.024 * S);
          ctx.fillStyle = L('#3a3e44');
          ctx.beginPath();
          ctx.ellipse(hold[0] + sgn * 0.05 * S, hold[1] - 0.075 * S, 0.035 * S, 0.03 * S, 0, 0, TAU);
          ctx.fill();
        } else if (id === 'reel_electric') {
          ctx.fillStyle = sideGrad(sd.holder[0] - 0.045, sd.holder[0] + 0.045, sd.holder[1], hb, '#4a5560', 0.6);
          ctx.beginPath();
          ctx.roundRect(hold[0] - 0.045 * S, hold[1] - 0.055 * S, 0.09 * S, 0.07 * S, 0.014 * S);
          ctx.fill();
          ctx.fillStyle = L('#c8472f');
          ctx.fillRect(hold[0] - 0.045 * S, hold[1] - 0.018 * S, 0.09 * S, 0.016 * S);
        } else {
          ctx.fillStyle = L('#3a3e44');
          ctx.beginPath();
          ctx.arc(hold[0], hold[1] - 0.014 * S, 0.03 * S, 0, TAU);
          ctx.fill();
          ctx.fillStyle = rgba(L('#ffffff'), 0.5);
          ctx.beginPath();
          ctx.arc(hold[0] + sunSide * 0.008 * S, hold[1] - 0.022 * S, 0.01 * S, 0, TAU);
          ctx.fill();
        }
        if (active) {
          ctx.strokeStyle = rgba(mixHex('#f4f4ee', '#aab4c8', night), 0.6);
          ctx.lineWidth = Math.max(0.5, 0.7 * u);
          ctx.beginPath();
          ctx.moveTo(tip[0], tip[1]);
          ctx.lineTo(water[0], water[1]);
          ctx.stroke();
          for (let k = 0; k < 2; k++) {
            const rp = (((tw * (fightK ? 1.4 : 0.5) + k * 0.5 + Math.abs(sd.tip[1])) % 1) + 1) % 1;
            ctx.strokeStyle = rgba(p.seaLight, (fightK ? 0.85 : 0.6) * (1 - rp));
            ctx.lineWidth = Math.max(0.5, 0.9 * u);
            ctx.beginPath();
            ctx.ellipse(water[0], water[1], (3 + rp * (fightK ? 22 : 14)) * u, (1 + rp * (fightK ? 6 : 4)) * u, 0, 0, TAU);
            ctx.stroke();
          }
          if (fightK) {
            // the fish turns under the surface: white water where the line goes in
            const pf = foamPuffsIn(mixHex(L('#ffffff'), '#8a98b4', night * 0.8));
            for (let k = 0; k < 3; k++) {
              const a = 0.5 + 0.5 * Math.sin(tw * (5 + k * 1.7) + k * 2 + sx);
              const r = (5 + 5 * a) * u;
              ctx.globalAlpha = 0.35 + 0.5 * a;
              ctx.drawImage(pf[k], water[0] - r + Math.sin(tw * 3 + k * 2.1) * 4 * u, water[1] - r * 0.5, r * 2, r);
            }
            ctx.globalAlpha = 1;
          }
        }
      });
    }

    // ---------------------------------------------------------------- people
    const stationOf = (name) => M.stations[name] || M.stations.helm;
    const walk = (who, name, speed) => {
      const t = stationOf(name).pos;
      const dx = t[0] - who.x;
      const dy = t[1] - who.y;
      const d = Math.hypot(dx, dy);
      const step = speed * dt;
      if (d <= step || d > 4) {
        who.x = t[0];
        who.y = t[1];
      } else {
        who.x += (dx / d) * step;
        who.y += (dy / d) * step;
      }
      return d > step;
    };
    if (worker.model !== st.boatModel) {
      worker.model = st.boatModel;
      const hp = stationOf('helm').pos;
      worker.x = hp[0];
      worker.y = hp[1];
      const fp = stationOf('fishbox').pos;
      crew.x = fp[0];
      crew.y = fp[1];
    }
    const wName = sea ? st.station || 'helm' : 'helm';
    const wMoving = walk(worker, wName, 1.5);
    const cName = st.crewStation || 'fishbox';
    const cMoving = st.crew && sea ? walk(crew, cName, 1.5) : false;
    /**
     * A standing figure seen from behind and above. who: { x, y }. q: { to: [x, y, h] the point the hands work at (or null),
     * work: 'retrieve' | 'unhook' | 'prep' | other | null, moving, jacket, bib, hat: 'straw' | 'cap', hatC, seed }
     */
    const figure = (who, q) => {
      const base = hd;
      // which way the body leans: toward what the hands work at
      let fx = 0;
      let fy = -1;
      if (q.to) {
        const dx = q.to[0] - who.x;
        const dy = q.to[1] - who.y;
        const d = Math.hypot(dx, dy) || 1;
        fx = dx / d;
        fy = dy / d;
      }
      const jigC = (((tw * 1.15) % 1) + 1) % 1;
      const jig = q.work === 'jig' ? (jigC < 0.28 ? Math.sin((jigC / 0.28) * Math.PI * 0.5) : 1 - (jigC - 0.28) / 0.72) : 0;
      const cyc = q.work === 'retrieve' || q.work === 'fight' ? Math.sin(tw * 8 + q.seed) : q.work === 'jig' ? jig * 2 - 1 : q.work === 'drop' || q.work === 'fish' || q.work === 'adjust' ? Math.sin(tw * 1.5 + q.seed) * 0.5 : q.work ? Math.sin(tw * 4 + q.seed) : 0;
      const step = q.moving ? Math.sin(tw * 10 + q.seed) : 0;
      const bend = q.work === 'unhook' ? 0.5 + 0.08 * cyc : q.work === 'retrieve' ? 0.2 + 0.07 * cyc : q.work === 'fight' ? -0.3 + 0.06 * cyc : q.work === 'jig' ? 0.12 - 0.3 * jig : q.work === 'prep' ? 0.3 + 0.1 * cyc : q.work ? 0.14 : q.to ? 0.06 : 0;
      const hipH = base + 0.4 - bend * 0.04;
      const shH = base + 0.69 - bend * 0.2;
      const headH = base + 0.81 - bend * 0.3;
      const lean = bend * 0.34;
      const px = -fy; // across the shoulders
      const py = fx;
      const hip = [who.x + fx * lean * 0.2, who.y + fy * lean * 0.2];
      const sh = [who.x + fx * lean * 0.8, who.y + fy * lean * 0.8];
      const hdp = [who.x + fx * lean * 1.15, who.y + fy * lean * 1.15];
      // shadow on the deck
      {
        const [X, Y] = P(who.x - sunSide * (lowSun ? 0.22 : 0.1), who.y, base);
        ctx.fillStyle = shadow(0.45);
        ctx.beginPath();
        ctx.ellipse(X, Y, (lowSun ? 0.26 : 0.15) * S, 0.06 * S, 0, 0, TAU);
        ctx.fill();
      }
      // legs and boots
      for (const sg of [-1, 1]) {
        const foot = [who.x + px * 0.06 * sg + fx * step * 0.05 * sg, who.y + py * 0.06 * sg + fy * step * 0.05 * sg, base];
        const knee = [lerp(foot[0], hip[0] + px * 0.05 * sg, 0.45), lerp(foot[1], hip[1] + py * 0.05 * sg, 0.45), base + 0.19];
        seg(knee, [hip[0] + px * 0.05 * sg, hip[1] + py * 0.05 * sg, hipH], Sh(q.bib, sg * sunSide > 0 ? 0.15 : 0.7), 0.085 * S);
        seg(foot, knee, Sh('#eef0ee', sg * sunSide > 0 ? 0.15 : 0.6), 0.07 * S);
      }
      // the body: hips to shoulders, round, darker on the side away from the light
      {
        const a = P(hip[0], hip[1], hipH + 0.03);
        const c = P(sh[0], sh[1], shH - 0.05);
        const sL = P(sh[0] - px * 0.1, sh[1] - py * 0.1, shH - 0.02);
        const sR = P(sh[0] + px * 0.1, sh[1] + py * 0.1, shH - 0.02);
        const line = (col, w, dx) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(a[0] + dx, a[1]);
          ctx.lineTo(c[0] + dx, c[1]);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(sL[0] + dx, sL[1]);
          ctx.lineTo(sR[0] + dx, sR[1]);
          ctx.lineWidth = w * 0.52;
          ctx.stroke();
        };
        line(Sh(q.jacket, 0.9), 0.23 * S, 0);
        line(L(q.jacket), 0.15 * S, sunSide * 0.035 * S * (0.4 + 0.6 * show));
        // the bib's braces over the back
        ctx.strokeStyle = Sh(q.bib, 0.3);
        ctx.lineWidth = 0.022 * S;
        for (const sg of [-1, 1]) {
          const s0 = P(hip[0] + px * 0.05 * sg, hip[1] + py * 0.05 * sg, hipH + 0.04);
          const s1 = P(sh[0] + px * 0.06 * sg, sh[1] + py * 0.06 * sg, shH + 0.01);
          ctx.beginPath();
          ctx.moveTo(s0[0], s0[1]);
          ctx.lineTo(s1[0], s1[1]);
          ctx.stroke();
        }
      }
      // arms and hands
      for (const sg of [-1, 1]) {
        const s0 = [sh[0] + px * 0.13 * sg, sh[1] + py * 0.13 * sg, shH - 0.02];
        let hand;
        if (q.to) {
          const lift = q.work === 'retrieve' ? 0.1 * cyc * sg : q.work === 'jig' ? 0.22 * jig : q.work === 'fight' ? 0.16 + 0.03 * cyc : q.work ? 0.03 * cyc * sg : 0;
          hand = [lerp(s0[0], q.to[0], 0.86) + px * 0.03 * sg, lerp(s0[1], q.to[1], 0.86) + py * 0.03 * sg, (q.to[2] == null ? base + 0.3 : q.to[2]) + lift];
        } else hand = [s0[0] + px * 0.03 * sg + fx * step * 0.06 * sg, s0[1] + py * 0.03 * sg + fy * step * 0.06 * sg, hipH + 0.02];
        const el = [(s0[0] + hand[0]) / 2 + px * 0.04 * sg, (s0[1] + hand[1]) / 2 + py * 0.04 * sg, Math.min(s0[2], hand[2]) - 0.02 + (s0[2] - hand[2]) * 0.2];
        const col = Sh(q.jacket, sg * sunSide > 0 ? 0.1 : 0.75);
        seg(s0, el, col, 0.062 * S);
        seg(el, hand, col, 0.054 * S);
        const [hx, hy] = P(hand[0], hand[1], hand[2]);
        ctx.fillStyle = Sh('#e4dfd0', sg * sunSide > 0 ? 0.1 : 0.55);
        ctx.beginPath();
        ctx.arc(hx, hy, 0.025 * S, 0, TAU);
        ctx.fill();
      }
      // head, and the hat
      {
        const [X, Y] = P(hdp[0], hdp[1], headH);
        ctx.fillStyle = Sh('#c89c78', 0.4);
        ctx.beginPath();
        ctx.arc(X, Y, 0.058 * S, 0, TAU);
        ctx.fill();
        if (q.hat === 'straw') {
          const hy = Y - 0.03 * S;
          const g = ctx.createRadialGradient(X + sunSide * 0.05 * S, hy - 0.03 * S, 0.01 * S, X, hy, 0.15 * S);
          g.addColorStop(0, L('#ead9a8'));
          g.addColorStop(1, Sh('#b89c5c', 0.5));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(X, hy, 0.135 * S, 0.085 * S, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = Sh('#d2bd84', 0.25);
          ctx.beginPath();
          ctx.ellipse(X, hy - 0.03 * S, 0.062 * S, 0.047 * S, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = rgba(lit('#4a3a20', p.light), 0.55);
          ctx.lineWidth = Math.max(0.5, 0.012 * S);
          ctx.beginPath();
          ctx.ellipse(X, hy - 0.016 * S, 0.066 * S, 0.05 * S, 0, 0, TAU);
          ctx.stroke();
        } else {
          // a cap, or a towel tied round the head
          const g = ctx.createRadialGradient(X + sunSide * 0.02 * S, Y - 0.05 * S, 0.005 * S, X, Y - 0.02 * S, 0.075 * S);
          g.addColorStop(0, L(q.hatC));
          g.addColorStop(1, Sh(q.hatC, 0.6));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(X, Y - 0.025 * S, 0.066 * S, 0.055 * S, 0, 0, TAU);
          ctx.fill();
        }
      }
    };
    {
      const sd = stationOf(wName);
      const to = wMoving ? null : sd.holder ? [sd.holder[0], sd.holder[1], sheer(sd.holder[1]) + 0.1] : sd.arm;
      add(worker.y, () => figure(worker, { to, work: !wMoving && sea ? st.working : null, moving: wMoving, jacket: '#2c4f78', bib: '#5a6a3a', hat: 'straw', seed: 0 }));
    }
    if (st.crew && sea) {
      const sd = stationOf(cName);
      const to = cMoving ? null : sd.holder ? [sd.holder[0], sd.holder[1], sheer(sd.holder[1]) + 0.1] : sd.arm;
      add(crew.y, () => figure(crew, { to, work: !cMoving && st.crewWorking ? 'unhook' : null, moving: cMoving, jacket: '#d9822b', bib: '#28344a', hat: 'cap', hatC: '#f2f2ec', seed: 2 }));
    }

    // ---------------------------------------------------------------- 操舵室（中型）
    const house = M.house;
    if (house) {
      const { x, y0, y1, h } = house;
      const top = hd + h;
      add(y0 - 0.001, () => {
        // shadow on the deck beside it
        ctx.fillStyle = shadow(0.5);
        path([[-x - sunSide * (lowSun ? 0.3 : 0.14), y0 + 0.04, hd], [x - sunSide * (lowSun ? 0.3 : 0.14), y0 + 0.04, hd], [x - sunSide * (lowSun ? 0.3 : 0.14), y1, hd], [-x - sunSide * (lowSun ? 0.3 : 0.14), y1, hd]]);
        ctx.fill();
        // the after wall, facing the viewer: door in the middle, a window each side
        path([[-x, y0, hd], [x, y0, hd], [x, y0, top], [-x, y0, top]]);
        fill(sideGrad(-x, x, y0, top, front ? '#d4d8d8' : '#f4f4f0', front ? 0.5 : 0.35));
        path([[-x * 0.3, y0, hd], [x * 0.3, y0, hd], [x * 0.3, y0, hd + h * 0.8], [-x * 0.3, y0, hd + h * 0.8]]);
        fill(Sh('#b9b4a4', front ? 0.8 : 0.35));
        path([[-x * 0.2, y0, hd + h * 0.42], [x * 0.2, y0, hd + h * 0.42], [x * 0.2, y0, hd + h * 0.74], [-x * 0.2, y0, hd + h * 0.74]]);
        fill(mixHex(lit('#1c2c3c', p.light), p.sky[1][1], 0.25));
        for (const sgn of [-1, 1]) {
          path([[sgn * x * 0.42, y0, hd + h * 0.46], [sgn * x * 0.9, y0, hd + h * 0.46], [sgn * x * 0.9, y0, hd + h * 0.82], [sgn * x * 0.42, y0, hd + h * 0.82]]);
          fill(night > 0.5 && st.lightsOn ? '#e8d8a0' : mixHex(lit('#1c2c3c', p.light), p.sky[1][1], 0.3));
        }
        // the blue band under the windows
        path([[-x, y0, hd + h * 0.3], [x, y0, hd + h * 0.3], [x, y0, hd + h * 0.36], [-x, y0, hd + h * 0.36]]);
        fill(Sh('#2f5f9a', front ? 0.7 : 0.2));
        // the roof, a little wider than the walls
        path([[-x - 0.04, y0 + 0.05, top], [x + 0.04, y0 + 0.05, top], [x + 0.04, y1 - 0.04, top], [-x - 0.04, y1 - 0.04, top]]);
        fill(sideGrad(-x, x, y0, top, '#d4dad6', 0.35));
        path([[-x - 0.04, y0 + 0.05, top], [x + 0.04, y0 + 0.05, top], [x + 0.04, y0 + 0.05, top - 0.03], [-x - 0.04, y0 + 0.05, top - 0.03]]);
        fill(Sh('#c2c6c4', front ? 0.8 : 0.3));
        // on the roof: the radar's dome, an aerial, the work lamps
        const [dx, dy] = P(0.08, (y0 + y1) / 2, top + 0.06);
        ctx.fillStyle = shadow(0.35);
        ctx.beginPath();
        ctx.ellipse(dx - sunSide * 0.05 * S, dy + 0.05 * S, 0.09 * S, 0.04 * S, 0, 0, TAU);
        ctx.fill();
        const dg = ctx.createRadialGradient(dx + sunSide * 0.02 * S, dy - 0.02 * S, 0.01 * S, dx, dy, 0.09 * S);
        dg.addColorStop(0, L('#ffffff'));
        dg.addColorStop(1, Sh('#c8ccd0', 0.6));
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(dx, dy, 0.085 * S, 0.05 * S, 0, 0, TAU);
        ctx.fill();
        seg([-0.16, y1 + 0.1, top], [-0.16, y1 + 0.1, top + 0.62], L('#d8dadc'), Math.max(1, 0.012 * S));
        seg([0.2, y1 + 0.16, top], [0.2, y1 + 0.16, top + 0.4], L('#d8dadc'), Math.max(1, 0.01 * S));
        // mast and flag
        seg([0, y1 + 0.06, top], [0, y1 + 0.06, top + 0.55], L('#dddddd'), Math.max(1.2, 0.016 * S));
        path([[0, y1 + 0.06, top + 0.55], [0.17 + 0.02 * Math.sin(tw * 5), y1 + 0.06, top + 0.5], [0, y1 + 0.06, top + 0.42]]);
        fill(L('#d94b3d'));
      });
    }

    // 灯り：作業灯（集魚灯）
    const lampH = house ? hd + house.h + 0.2 : hd + 0.62;
    const lampP = P(M.lampAt[0], M.lampAt[1], lampH);
    // メタルハライド集魚灯：船の中心線に張った線から、かさの付いた大きな電球が並んで下がる（C408）
    const mhOn = st.lightsId === 'lights_mh1';
    const bulbs = []; // where the bulbs are, for the glow drawn over everything
    if (mhOn) {
      const { y0, y1, h, n } = M.mh;
      const wireH = (f) => hd + h - 0.07 * Math.sin(Math.PI * f); // the wire sags a little between the posts
      const posts = [[y0, sheer(y0)], [y1, sheer(y1)]];
      for (const [py, base] of posts) {
        add(py + 0.005, () => {
          seg([0, py, base], [0, py, hd + h + 0.04], L('#9aa0a8'), Math.max(1.2, 0.022 * S));
          seg([0, py, base], [0, py, hd + h + 0.04], rgba(L('#ffffff'), 0.4), Math.max(0.5, 0.007 * S));
        });
      }
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const y = lerp(y0, y1, f);
        const hz = wireH(f);
        bulbs.push(P(0, y, hz - 0.13));
        add(y + 0.004, () => {
          // the wire to the next bulb
          const f2 = Math.min(1, (i + 1.5) / n);
          const fa = i === 0 ? 0 : f;
          seg([0, lerp(y0, y1, fa), wireH(fa)], [0, lerp(y0, y1, f2 >= 1 ? 1 : f2), wireH(f2 >= 1 ? 1 : f2)], rgba(lit('#2a2e34', p.light), 0.85), Math.max(0.7, 0.008 * S));
          const [X, Yw] = P(0, y, hz);
          const [, Yb] = P(0, y, hz - 0.13);
          const r = 0.075 * S;
          // the hanger, the reflector (a shallow dish, light inside), the glass bulb under it
          ctx.strokeStyle = L('#3a3e44');
          ctx.lineWidth = Math.max(0.6, 0.008 * S);
          ctx.beginPath();
          ctx.moveTo(X, Yw);
          ctx.lineTo(X, Yb - 0.06 * S);
          ctx.stroke();
          const dish = ctx.createLinearGradient(X - r, 0, X + r, 0);
          dish.addColorStop(0, sunSide > 0 ? Sh('#c8ccd2', 0.7) : L('#eef0f2'));
          dish.addColorStop(1, sunSide > 0 ? L('#eef0f2') : Sh('#c8ccd2', 0.7));
          ctx.fillStyle = dish;
          ctx.beginPath();
          ctx.ellipse(X, Yb - 0.045 * S, r, r * 0.42, 0, Math.PI, 0);
          ctx.lineTo(X + r * 0.55, Yb - 0.02 * S);
          ctx.lineTo(X - r * 0.55, Yb - 0.02 * S);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = st.lightsOn ? '#f4fff8' : rgba(L('#dfe6ea'), 0.9);
          ctx.beginPath();
          ctx.ellipse(X, Yb + 0.005 * S, 0.034 * S, 0.05 * S, 0, 0, TAU);
          ctx.fill();
          if (!st.lightsOn) {
            ctx.fillStyle = rgba(L('#ffffff'), 0.7);
            ctx.beginPath();
            ctx.ellipse(X - 0.012 * S, Yb - 0.012 * S, 0.008 * S, 0.016 * S, 0, 0, TAU);
            ctx.fill();
          }
        });
      }
    }
    if (!mhOn) add(M.lampAt[1] + 0.01, () => {
      seg([M.lampAt[0], M.lampAt[1], house ? hd + house.h : hd], [M.lampAt[0], M.lampAt[1], lampH], L('#8a8f96'), Math.max(1, 0.016 * S));
      if (!house) seg([M.lampAt[0] - 0.1, M.lampAt[1], lampH], [M.lampAt[0] + 0.1, M.lampAt[1], lampH], L('#8a8f96'), Math.max(1, 0.014 * S));
      for (const dx of house ? [-0.16, 0, 0.16] : [-0.1, 0.1]) {
        const [X, Y] = P(M.lampAt[0] + dx, M.lampAt[1], lampH);
        ctx.fillStyle = st.lightsOn ? '#fff6d0' : L('#e8e4d4');
        ctx.beginPath();
        ctx.arc(X, Y, 0.03 * S, 0, TAU);
        ctx.fill();
      }
    });

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();

    // ---------------------------------------------------------------- the gunwale's cap, the transom, the motor
    {
      // the cap: a band with width, bright on the sun's side, with a dark line under its inner edge
      const ring = () => {
        ctx.beginPath();
        gun.forEach(([x, y, h], i) => {
          const [X, Y] = P(x, y, h);
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        });
        ctx.closePath();
        gunIn.forEach(([x, y, h], i) => {
          const [X, Y] = P(x, y, h);
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        });
        ctx.closePath();
      };
      path(gunIn);
      stroke(rgba(lit('#1c2030', p.shade), 0.4), 0.02 * S);
      ring();
      const g = ctx.createLinearGradient(-0.5 * S, 0, 0.5 * S, 0);
      g.addColorStop(0, sunSide > 0 ? Sh(hullMain, 0.55) : L('#ffffff'));
      g.addColorStop(1, sunSide > 0 ? L('#ffffff') : Sh(hullMain, 0.55));
      ctx.fillStyle = g;
      ctx.fill('evenodd');
      path(gun);
      stroke(Sh(hullMain, 0.5), Math.max(0.8, 0.012 * S));
    }
    // ゴムの防舷材（船べりの外の黒い帯）
    path(gun.map(([x, y, h]) => [x * 1.02, y, h - 0.035]), false);
    stroke(rgba(lit('#1c1e22', p.light), 0.7), 0.014 * S);
    // the transom: its outside faces the viewer
    {
      const hs = sheer(0);
      const half = M.side[0][0];
      const [, y0] = P(0, 0, hs);
      const [, y1] = P(0, 0, 0);
      const c = front ? Sh(hullMain, 0.85) : L(hullMain);
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, c);
      g.addColorStop(0.72, mixHex(c, lit(hullMain, p.shade), 0.35));
      g.addColorStop(1, mixHex(c, p.seaDark, 0.5));
      path([[-half, 0, hs], [half, 0, hs], [half * 0.95, 0, 0], [-half * 0.95, 0, 0]]);
      fill(g);
      // the blue line (中型) and the red bottom paint at the water
      if (!M.open) {
        path([[-half * 0.99, 0, hs * 0.62], [half * 0.99, 0, hs * 0.62], [half * 0.985, 0, hs * 0.5], [-half * 0.985, 0, hs * 0.5]]);
        fill(Sh('#2f5f9a', front ? 0.8 : 0.1));
      }
      path([[-half * 0.965, 0, 0.05], [half * 0.965, 0, 0.05], [half * 0.95, 0, 0], [-half * 0.95, 0, 0]]);
      fill(Sh('#8a2b26', front ? 0.8 : 0.1));
      // the cap along its top
      path([[-half, 0, hs], [half, 0, hs]], false);
      stroke(rgba(L('#ffffff'), 0.6 + 0.3 * show), 0.02 * S);
      // 船の登録番号（読めないくらい小さい黒い字のあと）
      if (!M.open) {
        const [nx, ny] = P(-half * 0.6, 0, hs * 0.8);
        ctx.fillStyle = rgba(lit('#1c1e22', p.light), 0.6);
        for (let k = 0; k < 7; k++) ctx.fillRect(nx + k * 0.035 * S, ny, 0.022 * S, 0.035 * S);
      }
    }
    if (M.open) {
      // 船外機
      const hs = sheer(0);
      const [X, Y] = P(0, 0.03, hs);
      ctx.fillStyle = L('#3a4046');
      ctx.fillRect(X - 0.035 * S, Y - 0.02 * S, 0.07 * S, 0.16 * S);
      const w = 0.2 * S;
      const hh = 0.24 * S;
      const g = ctx.createLinearGradient(X - w / 2, 0, X + w / 2, 0);
      const c0 = '#22282e';
      g.addColorStop(0, sunSide > 0 ? Sh(c0, 0.8) : L('#59636c'));
      g.addColorStop(0.5, L(c0));
      g.addColorStop(1, sunSide > 0 ? L('#59636c') : Sh(c0, 0.8));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(X - w / 2, Y - hh * 0.66, w, hh, 0.045 * S);
      ctx.fill();
      ctx.fillStyle = rgba(L('#ffffff'), (front ? 0.12 : 0.32) * (0.4 + 0.6 * show));
      ctx.beginPath();
      ctx.roundRect(X - w * 0.42, Y - hh * 0.62, w * 0.84, hh * 0.2, 0.03 * S);
      ctx.fill();
      ctx.fillStyle = L('#b8402e');
      ctx.fillRect(X - w / 2, Y - hh * 0.2, w, hh * 0.09);
      // the tiller, reaching forward to the helmsman's hand
      seg([0, 0.0, hs + 0.14], [0.03, -0.12, hd + 0.34], L('#2a2e34'), 0.026 * S);
    }
    // the light of a low sun ahead catches the far edges
    if (front && lowSun && show > 0.3) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-S, -(LEN + 1) * S, 2 * S, (LEN + 1) * S - 0.3 * S * FORE);
      ctx.clip();
      path(gun);
      stroke(rgba(p.glow, (night > 0.5 ? 0.3 : 0.6) * show), 0.012 * S);
      ctx.restore();
    }

    // ---------------------------------------------------------------- the scene's light over the whole boat
    {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      // the grain of paint, wood and cloth
      ctx.globalAlpha = 1;
      ctx.fillStyle = ctx.createPattern(grain(), 'repeat');
      ctx.fillRect(0, 0, LW, LH);
      // the colour of the air and the sea thrown back on to everything
      ctx.fillStyle = rgba(mixHex(p.seaMid, p.haze, 0.45), 0.07 + 0.07 * (p.overcast || 0) + 0.05 * night);
      ctx.fillRect(0, 0, LW, LH);
      // light from the sun's side, shade on the other
      const gx = ctx.createLinearGradient(LW / 2 - 0.62 * S, 0, LW / 2 + 0.62 * S, 0);
      const warm = rgba(mixHex(p.sunC, '#ffffff', 0.4), 0.12 * show * (1 - night));
      const cool = rgba(lit('#1c2440', p.shade), 0.1 + 0.16 * show);
      gx.addColorStop(0, sunSide > 0 ? cool : warm);
      gx.addColorStop(0.5, 'rgba(0,0,0,0)');
      gx.addColorStop(1, sunSide > 0 ? warm : cool);
      ctx.fillStyle = gx;
      ctx.fillRect(0, 0, LW, LH);
      // toward the waterline at the stern the hull stands in its own shade
      const gy = ctx.createLinearGradient(0, LOY - 0.3 * S, 0, LOY + 0.25 * S);
      gy.addColorStop(0, 'rgba(0,0,0,0)');
      gy.addColorStop(1, rgba(lit('#101828', p.shade), 0.3));
      ctx.fillStyle = gy;
      ctx.fillRect(0, LOY - 0.3 * S, LW, 0.6 * S);
      ctx.globalCompositeOperation = 'source-over';
      ctx = main;
      ctx.drawImage(layer, -LW / 2, -LOY);
    }

    // ---------------------------------------------------------------- lines that run from the boat into the sea
    const lineC = rgba(mixHex('#f4f4ee', '#aab4c8', night), 0.7);
    // 曳き縄：船尾（張り出し竿の先）から後ろの海へ
    if (sea && st.trollLines) {
      st.trollLines.forEach((l, i) => {
        if (!l.active) return;
        const off = clamp((l.offset || 0) / 3.54, -1.3, 1.3);
        const wide = Math.abs(off) > 0.8 && st.trollId === 'troll_tr2';
        const sgn = off < 0 ? -1 : 1;
        const from = wide ? P(sgn * 1.5, -0.72, sheer(-1.2) + 0.75) : P(sgn * 0.7, 0.16, sheer(0) + 0.5);
        const far = clamp((l.len || 40) / 40, 0.15, 1);
        const ex = off * S * 1.25;
        const ey = (0.3 + 1.2 * far) * S;
        ctx.strokeStyle = lineC;
        ctx.lineWidth = Math.max(0.6, 0.9 * u);
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.quadraticCurveTo((from[0] + ex) / 2, (from[1] + ey) / 2 + 6 * u, ex, ey);
        ctx.stroke();
        const ph = (((tw * 0.8 + i * 0.37) % 1) + 1) % 1;
        ctx.strokeStyle = rgba(p.seaLight, 0.75 * (1 - ph));
        ctx.lineWidth = Math.max(0.6, 1.2 * u);
        ctx.beginPath();
        ctx.moveTo(ex - (4 + ph * 12) * u, ey + (2 + ph * 8) * u);
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex + (4 + ph * 12) * u, ey + (2 + ph * 8) * u);
        ctx.stroke();
      });
    }
    // 延縄：入れるときは船尾から後ろへ、揚げるときは揚げ縄機へ右前から
    if (sea && st.llMode) {
      const set = st.llMode === 'set';
      const from = set ? P(-0.14, 0.04, sheer(0)) : P(M.haulerAt[0], M.haulerAt[1], sheer(M.haulerAt[1]) + 0.2);
      const to = set ? [-0.5 * S, 1.3 * S] : [from[0] + 1.5 * S, from[1] + 0.1 * S];
      ctx.strokeStyle = rgba(mixHex('#f0e6c8', '#b8b098', night), 0.9);
      ctx.lineWidth = Math.max(0.8, 1.3 * u);
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.quadraticCurveTo((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 10 * u, to[0], to[1]);
      ctx.stroke();
      // the branch lines hang from it
      for (let k = 1; k < 5; k++) {
        const f = (((k / 5 + (set ? 1 : -1) * tw * 0.12) % 1) + 1) % 1;
        const X = lerp(from[0], to[0], f);
        const Y = lerp(from[1], to[1], f) + Math.sin(Math.PI * f) * 5 * u;
        ctx.strokeStyle = rgba('#f6f6f0', 0.6);
        ctx.lineWidth = Math.max(0.5, 0.8 * u);
        ctx.beginPath();
        ctx.moveTo(X, Y);
        ctx.lineTo(X + 2 * u, Y + 9 * u);
        ctx.stroke();
      }
    }

    // ---------------------------------------------------------------- 上がった魚：糸の先から魚倉へ
    for (const n of st.newLandings || []) {
      const t = tips[st.station] || Object.values(tips).find((q) => q.active) || null;
      const from = t ? [t.wx, t.wy] : hauling ? P(M.haulerAt[0] + 0.3, M.haulerAt[1]) : P(0, 0.3);
      const list = typeof n === 'number' ? Array.from({ length: Math.min(5, n) }, () => ({ species: 'aji', kg: 0.25 })) : [n];
      for (const f of list) {
        if (fishFx.length < 12) fishFx.push({ born: tw + fishFx.filter((q) => q.born > tw - 0.05).length * 0.22, from, species: f.species, kg: f.kg || 0.3, seed: (fishFx.length * 7 + Math.floor(tw * 10)) % 97 });
        caught.push({ species: f.species, kg: f.kg || 0.3 });
        if (caught.length > 30) caught.shift();
      }
    }
    if (!sea) caught.length = 0;
    {
      const [x0, y0, x1, y1] = trayAt;
      const boxP = P((x0 + x1) / 2, (y0 + y1) / 2, hd + 0.12);
      const FLY = 0.9; // seconds in the air
      const LIE = 2.6; // seconds it lies on top, flapping, before it is one of the catch
      for (let i = fishFx.length - 1; i >= 0; i--) {
        const f = fishFx[i];
        const age = tw - f.born;
        if (age >= FLY + LIE || age < -3) {
          fishFx.splice(i, 1);
          continue;
        }
        if (age < 0) continue;
        const len = clamp(fishUnits(f.species, f.kg) * 1.5, 0.13, 0.56) * S * 1.15;
        if (age < FLY) {
          const k = age / FLY;
          const X = lerp(f.from[0], boxP[0], k);
          const Y = lerp(f.from[1], boxP[1], k) - Math.sin(Math.PI * k) * 0.55 * S;
          // the splash where it left the water, and the drops that fall from it
          if (k < 0.45) {
            const pf = foamPuffsIn(mixHex(L('#ffffff'), '#8a98b4', night * 0.8));
            const r = (6 + 16 * k) * u;
            ctx.globalAlpha = 0.9 * (1 - k / 0.45);
            ctx.drawImage(pf[i % 3], f.from[0] - r, f.from[1] - r * 0.5, r * 2, r);
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = rgba(L('#eaf4fa'), 0.8);
          for (let d = 0; d < 4; d++) {
            const kd = k - 0.06 * (d + 1);
            if (kd <= 0) continue;
            const dx = lerp(f.from[0], boxP[0], kd) + (h2(d, f.seed) - 0.5) * 6 * u;
            const dy = lerp(f.from[1], boxP[1], kd) - Math.sin(Math.PI * kd) * 0.55 * S + (4 + d * 5) * u;
            ctx.fillRect(dx, dy, Math.max(1, 1.2 * u), Math.max(1, 2 * u));
          }
          ctx.save();
          ctx.translate(X, Y);
          ctx.rotate(-1.1 + k * 1.6);
          drawFish(ctx, f.species, len, { light: p.light, shade: p.shade, seed: f.seed, flap: Math.sin(tw * 26 + i), wet: 1 });
          ctx.restore();
        } else {
          const k = (age - FLY) / LIE;
          ctx.save();
          ctx.translate(boxP[0], boxP[1]);
          ctx.scale(1, FORE + 0.12);
          ctx.rotate((f.seed % 2 ? Math.PI : 0) + (h2(f.seed, 5) - 0.5) * 0.6);
          drawFish(ctx, f.species, Math.min(len, (x1 - x0) * S), { light: p.light, shade: p.shade, seed: f.seed, flap: Math.sin(tw * 22 + i) * (1 - k) * (1 - k), wet: 1 });
          ctx.restore();
        }
      }
    }

    // ---------------------------------------------------------------- lights
    if (night > 0.3 && sea) {
      ctx.globalCompositeOperation = 'lighter';
      for (const [xx, hex] of [[-0.48, '#ff5a4a'], [0.48, '#5aff8a']]) {
        const [X, Y] = P(xx, -1.9, sheer(-1.9) + 0.03);
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, 7 * u);
        g.addColorStop(0, rgba(hex, 0.95 * night));
        g.addColorStop(1, rgba(hex, 0));
        ctx.fillStyle = g;
        ctx.fillRect(X - 7 * u, Y - 7 * u, 14 * u, 14 * u);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (st.lightsOn && sea && mhOn) {
      // メタハラ：電球ひとつひとつがまぶしく、まわりの空気まで青白く光る。甲板は真昼のように白い
      ctx.globalCompositeOperation = 'lighter';
      const R0 = 1.9 * S;
      const mid = bulbs[Math.floor(bulbs.length / 2)];
      const g0 = ctx.createRadialGradient(mid[0], mid[1], 0, mid[0], mid[1], R0);
      g0.addColorStop(0, 'rgba(225,255,240,0.42)');
      g0.addColorStop(0.25, 'rgba(200,250,230,0.16)');
      g0.addColorStop(1, 'rgba(190,245,225,0)');
      ctx.fillStyle = g0;
      ctx.fillRect(mid[0] - R0, mid[1] - R0, R0 * 2, R0 * 2);
      for (const [X, Y] of bulbs) {
        const r = 0.3 * S;
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.1, 'rgba(235,255,245,0.45)');
        g.addColorStop(0.35, 'rgba(200,250,230,0.12)');
        g.addColorStop(1, 'rgba(190,245,225,0)');
        ctx.fillStyle = g;
        ctx.fillRect(X - r, Y - r, r * 2, r * 2);
        // the star of a very bright small light
        ctx.strokeStyle = 'rgba(240,255,250,0.35)';
        ctx.lineWidth = Math.max(0.6, 0.008 * S);
        ctx.beginPath();
        ctx.moveTo(X - 0.16 * S, Y);
        ctx.lineTo(X + 0.16 * S, Y);
        ctx.moveTo(X, Y - 0.1 * S);
        ctx.lineTo(X, Y + 0.1 * S);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    } else if (st.lightsOn && sea) {
      // 集魚灯：灯りのまわりと、甲板が明るくなる
      const R = 1.5 * S;
      const g = ctx.createRadialGradient(lampP[0], lampP[1], 0, lampP[0], lampP[1], R);
      g.addColorStop(0, 'rgba(255,232,160,0.6)');
      g.addColorStop(0.1, 'rgba(255,222,140,0.24)');
      g.addColorStop(0.4, 'rgba(255,214,130,0.09)');
      g.addColorStop(1, 'rgba(255,214,130,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(lampP[0] - R, lampP[1] - R, R * 2, R * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    return { size: S, length: LEN * S * FORE, animating: fishFx.length > 0 || wMoving || cMoving };
  }

  return {
    draw,
    /** The boat's width and its length on the screen (pixels) for a picture H high. */
    dims: (model, H) => ({ size: modelOf(model).size * H, length: LEN * modelOf(model).size * H * FORE }),
    sizeOf: (model) => modelOf(model).size,
    stationNames: (model) => Object.keys(modelOf(model).stations),
  };
}
