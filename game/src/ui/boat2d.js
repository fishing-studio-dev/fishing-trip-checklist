// 景色（2.5D）の自分の船（PLAN_R17）。後ろ上から見た絵を Canvas 2D で描く：船体・装備・人・糸・上がる魚・灯り。
// 画風 24（ペンの線＋ポスターカラー）：色の面にペンの輪郭、線は少し揺れ、上から筆の跡を重ねる。動きは 1 秒 8 コマ。
import { TAU, h2, clamp, lerp, mixHex, rgba } from './scenery.js';

const FORE = 0.74; // how much the length is foreshortened
const CONV = 0.2; // how much the bow narrows with distance
const LIFT = 0.62; // how far a height lifts a point up the screen

// 船型ごとの形と持ち場（船の単位：幅の半分が 0.5、長さが 2.12、船尾が y=0、船首が y=-2.12、右舷が +x）
const MODELS = {
  skiff_1: {
    size: 0.16,
    open: true,
    stations: {
      helm: { pos: [0.08, -0.33], arm: [0.02, -0.08] },
      starboard: { pos: [0.3, -0.95], holder: [0.46, -0.98], tip: [1.0, -1.1] },
      port: { pos: [-0.3, -0.95], holder: [-0.46, -0.98], tip: [-1.0, -1.1] },
      bowStarboard: { pos: [0.13, -1.5], holder: [0.3, -1.66], tip: [0.8, -1.88] },
      bowPort: { pos: [-0.13, -1.5], holder: [-0.3, -1.66], tip: [-0.8, -1.88] },
      stern: { pos: [0, -0.22], arm: [0, 0.02] },
      sternPort: { pos: [-0.22, -0.24], arm: [-0.25, 0.02] },
      hauler: { pos: [0.27, -1.34], arm: [0.42, -1.42] },
      haulerAft: { pos: [0.25, -1.1], arm: [0.4, -1.3] },
      fishbox: { pos: [0.0, -0.7], arm: [0.0, -0.86] },
    },
    fishBox: [-0.14, -0.8, 0.14, -1.06],
    baskets: [[-0.26, -0.44], [-0.27, -0.66]],
    haulerAt: [0.43, -1.42],
    lampAt: [0, -1.36],
  },
  cruiser_2: {
    size: 0.19,
    open: false,
    house: { x: 0.26, y0: -0.52, y1: -0.96, h: 0.3 },
    stations: {
      helm: { pos: [0, -0.43], arm: [0, -0.52] },
      starboard: { pos: [0.37, -1.3], holder: [0.46, -1.32], tip: [1.0, -1.44] },
      port: { pos: [-0.37, -1.3], holder: [-0.46, -1.32], tip: [-1.0, -1.44] },
      bowStarboard: { pos: [0.13, -1.66], holder: [0.28, -1.74], tip: [0.8, -1.96] },
      bowPort: { pos: [-0.13, -1.66], holder: [-0.28, -1.74], tip: [-0.8, -1.96] },
      stern: { pos: [0, -0.2], arm: [0, 0.02] },
      sternPort: { pos: [-0.24, -0.22], arm: [-0.27, 0.02] },
      hauler: { pos: [0.3, -1.5], arm: [0.42, -1.56] },
      haulerAft: { pos: [0.36, -1.3], arm: [0.42, -1.46] },
      fishbox: { pos: [-0.04, -0.3], arm: [0.14, -0.3] },
    },
    fishBox: [0.1, -0.2, 0.38, -0.42],
    baskets: [[-0.27, -0.3], [-0.12, -0.2]],
    haulerAt: [0.42, -1.56],
    lampAt: [0, -0.74],
  },
};
const ROD_STATIONS = ['starboard', 'port', 'bowStarboard', 'bowPort'];
const SIDE = [[0.4, 0], [0.47, -0.2], [0.5, -0.5], [0.5, -1.0], [0.46, -1.3], [0.38, -1.58], [0.26, -1.82], [0.12, -2.0], [0, -2.12]];
const HULL = SIDE.concat(SIDE.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
const inset = (k) => HULL.map(([x, y]) => [x * (1 - k / Math.max(0.2, Math.abs(x) + 0.25)), y === -2.12 ? y + k * 1.6 : y < -1.5 ? y + k * 0.8 : y === 0 ? y - k * 0.5 : y]);

export function createBoat() {
  let layer = null;
  let lctx = null;
  let tex = null;
  let texKey = '';
  const worker = { x: 0.08, y: -0.33, model: '' };
  const crew = { x: 0, y: -0.7 };
  const fishFx = [];
  let lastRt = 0;

  /**
   * Draw the boat with its point (the middle of the hull) at (view.cx, view.cy).
   * o: { rt (real seconds), amp (how rough the sea is, 0.35..1.6), yaw (rad, how far the bow has swung ahead of the view), moored }
   */
  function draw(ctx, view, p, st, o) {
    const M = MODELS[st.boatModel] || MODELS.skiff_1;
    const { H, u } = view;
    const S = M.size * H;
    const rt = o.rt;
    const tw = Math.floor(rt * 8) / 8;
    const boilFrame = Math.floor(rt * 6);
    const dt = clamp(rt - lastRt, 0, 0.5);
    lastRt = rt;
    const sea = st.mode === 'sea';
    const night = p.night;
    const col = (hex) => {
      let c = mixHex(hex, p.tint, p.tintA);
      if (p.dark) c = mixHex(c, '#000010', p.dark);
      return c;
    };

    // the layer the boat is painted on (so that the brush marks can be laid over the boat alone)
    const LW = Math.ceil(S * 2.9);
    const LH = Math.ceil(S * 2.75);
    if (!layer || layer.width !== LW || layer.height !== LH) {
      layer = document.createElement('canvas');
      layer.width = LW;
      layer.height = LH;
      lctx = layer.getContext('2d');
    }
    const b = lctx;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-over';
    b.globalAlpha = 1;
    b.clearRect(0, 0, LW, LH);
    const ox = LW / 2;
    const oy = S * 2.12; // the stern's place in the layer
    b.translate(ox, oy);

    let pi = 0;
    let boil = 0.6;
    const P = (x, y, h = 0) => {
      const k = 1 - CONV * (-y / 2.12);
      let X = x * S * k;
      let Y = y * S * FORE - h * S * LIFT;
      if (boil) {
        pi++;
        X += (h2(pi, boilFrame) - 0.5) * boil * 2 * u;
        Y += (h2(pi + 500, boilFrame) - 0.5) * boil * 2 * u;
      }
      return [X, Y];
    };
    const still = (fn) => {
      const s = boil;
      boil = 0;
      fn();
      boil = s;
    };
    const path = (pts, close = true) => {
      b.beginPath();
      pts.forEach(([x, y, h], i) => {
        const [X, Y] = P(x, y, h || 0);
        if (i === 0) b.moveTo(X, Y);
        else b.lineTo(X, Y);
      });
      if (close) b.closePath();
    };
    const ink = (k = 1, a = 0.95) => {
      b.strokeStyle = rgba(p.line, a);
      b.lineWidth = 1.7 * k * u;
      b.lineJoin = 'round';
      b.lineCap = 'round';
      b.stroke();
    };
    const fill = (hex) => {
      b.fillStyle = col(hex);
      b.fill();
    };
    const rect = (x0, y0, x1, y1, h = 0) => path([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]]);
    const seg = (a, c, hex, w, alpha = 1) => {
      const [x0, y0] = P(a[0], a[1], a[2] || 0);
      const [x1, y1] = P(c[0], c[1], c[2] || 0);
      b.strokeStyle = alpha < 1 ? rgba(hex, alpha) : hex;
      b.lineWidth = w * u;
      b.lineCap = 'round';
      b.beginPath();
      b.moveTo(x0, y0);
      b.lineTo(x1, y1);
      b.stroke();
    };

    // ---- foam round the hull
    still(() => {
      for (let k = 0; k < 22; k++) {
        const s = h2(k, 80);
        const sgn = k % 2 ? 1 : -1;
        const [X, Y] = P(sgn * (0.56 + 0.07 * Math.sin(tw * 1.5 + k)), -s * 1.7);
        const life = 0.5 + 0.5 * Math.sin(tw * (1 + s * 2) + k);
        b.strokeStyle = rgba(p.crest, 0.5 + 0.35 * life);
        b.lineWidth = 2.6 * u;
        b.lineCap = 'round';
        b.beginPath();
        b.moveTo(X, Y);
        b.quadraticCurveTo(X + sgn * 7 * u, Y + 4 * u, X + sgn * (8 + s * 12) * u, Y + (10 + s * 6) * u);
        b.stroke();
      }
    });

    // ---- stern
    path([[-0.4, 0], [0.4, 0], [0.33, 0.2], [-0.33, 0.2]]);
    fill(M.open ? '#3b2f2a' : '#ecebe4');
    ink();
    if (M.open) {
      // outboard motor
      b.fillStyle = col('#2c3338');
      b.beginPath();
      b.roundRect(-0.085 * S, -0.05 * S, 0.17 * S, 0.24 * S, 0.03 * S);
      b.fill();
      ink(0.8);
      b.fillStyle = col('#c8472f');
      b.fillRect(-0.085 * S, -0.012 * S, 0.17 * S, 0.035 * S);
    } else {
      // the boot stripe shows on the transom
      path([[-0.36, 0.1], [0.36, 0.1], [0.33, 0.2], [-0.33, 0.2]]);
      fill('#8a2b26');
      ink(0.6, 0.8);
    }

    // ---- hull, deck, shade, planks
    path(HULL);
    fill(M.open ? '#d9b98a' : '#f1f1ec');
    ink(1);
    path(inset(0.055));
    fill(M.open ? '#a9825a' : '#b98d5f');
    ink(0.6, 0.7);
    still(() => {
      b.save();
      path(inset(0.055));
      b.clip();
      b.fillStyle = 'rgba(20,20,60,0.2)';
      path([[0.12, 0], [0.6, 0], [0.6, -2.2], [0.2, -2.2]]);
      b.fill();
      b.restore();
    });
    b.strokeStyle = rgba(p.line, 0.3);
    b.lineWidth = 0.8 * u;
    for (const px of [-0.26, -0.13, 0, 0.13, 0.26]) {
      path([[px, -0.05], [px * 0.9, -1.5]], false);
      b.stroke();
    }
    path([[0.37, -1.6], [0.26, -1.82], [0.12, -2.0], [0, -2.1], [-0.12, -2.0], [-0.26, -1.82], [-0.37, -1.6]]);
    fill(M.open ? '#e2c79c' : '#e6e4da');
    ink(0.6, 0.8);
    if (M.open) {
      for (const ty of [-0.62, -1.2]) {
        rect(-0.47, ty, 0.47, ty - 0.085);
        fill('#e2c79c');
        ink(0.6, 0.8);
      }
      // rope coil in the bow
      still(() => {
        const [X, Y] = P(0.14, -1.72);
        b.strokeStyle = col('#e8dcc0');
        b.lineWidth = 2 * u;
        for (const r of [0.06, 0.035]) {
          b.beginPath();
          b.ellipse(X, Y, r * S, r * S * 0.7, 0, 0, TAU);
          b.stroke();
        }
      });
    } else {
      // a hatch on the foredeck
      rect(-0.1, -1.06, 0.1, -1.2);
      fill('#d8d2c2');
      ink(0.6, 0.8);
    }

    // ---- fish box
    {
      const [x0, y0, x1, y1] = M.fishBox;
      rect(x0, y0, x1, y1);
      fill('#f2f2ec');
      ink(0.6, 0.8);
      rect(x0, y1 + 0.1, x1, y1);
      fill('#3f7fb8');
      ink(0.5, 0.7);
    }

    // ---- 延縄のかご（縄を入れた桶）
    if (st.longlineId) {
      still(() => {
        for (const [x, y] of M.baskets) {
          const [X, Y] = P(x, y);
          b.beginPath();
          b.ellipse(X, Y, 0.085 * S, 0.062 * S, 0, 0, TAU);
          fill('#c9a66a');
          ink(0.7, 0.9);
          b.strokeStyle = col('#f0e6c8');
          b.lineWidth = 1.4 * u;
          for (const r of [0.055, 0.03]) {
            b.beginPath();
            b.ellipse(X, Y, r * S, r * S * 0.72, 0, 0, TAU);
            b.stroke();
          }
        }
      });
    }

    // ---- 揚げ縄機（右舷の前寄り）
    const hauling = sea && st.llMode === 'haul';
    if (st.haulerId) {
      still(() => {
        const [X, Y] = P(M.haulerAt[0], M.haulerAt[1], 0.12);
        const [bx, by] = P(M.haulerAt[0], M.haulerAt[1]);
        b.strokeStyle = col('#4a4f55');
        b.lineWidth = 3.4 * u;
        b.beginPath();
        b.moveTo(bx, by);
        b.lineTo(X, Y);
        b.stroke();
        b.beginPath();
        b.ellipse(X, Y, 0.075 * S, 0.06 * S, 0, 0, TAU);
        fill('#7d8a92');
        ink(0.8);
        const a0 = hauling ? tw * 6 : 0.4;
        b.strokeStyle = rgba(p.line, 0.8);
        b.lineWidth = 1.1 * u;
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * TAU) / 3;
          b.beginPath();
          b.moveTo(X, Y);
          b.lineTo(X + Math.cos(a) * 0.07 * S, Y + Math.sin(a) * 0.055 * S);
          b.stroke();
        }
      });
    }

    // ---- 曳き縄の竿（船尾の両角）と、張り出し竿
    if (st.trollId) {
      for (const sgn of [-1, 1]) {
        seg([sgn * 0.36, -0.06, 0.02], [sgn * 0.62, 0.1, 0.2], col('#3a2a1c'), 2);
        if (st.trollId === 'troll_tr2') seg([sgn * 0.47, -0.86, 0.04], [sgn * 1.28, -0.5, 0.26], col('#5a4630'), 2.2);
      }
    }

    // ---- 竿とリール、糸
    const lines = st.hlLines || [];
    const tips = {};
    for (const name of ROD_STATIONS) {
      const sd = M.stations[name];
      const id = st.reels && st.reels[name];
      if (!id) continue;
      const line = lines.find((l) => l.station === name);
      const active = !!(line && line.active);
      const busy = active && st.station === name && st.working === 'retrieve';
      const dip = active ? (busy ? 0.05 + 0.03 * Math.sin(tw * 9) : 0.02 + 0.012 * Math.sin(tw * 2.2 + sd.tip[0])) : 0;
      const tipH = 0.2 - dip;
      still(() => {
        const [x0, y0] = P(sd.holder[0], sd.holder[1], 0.06);
        const [x1, y1] = P(sd.tip[0], sd.tip[1], tipH);
        b.strokeStyle = col('#3a2a1c');
        b.lineWidth = 1.9 * u;
        b.lineCap = 'round';
        b.beginPath();
        b.moveTo(x0, y0);
        b.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - (6 - dip * 60) * u, x1, y1);
        b.stroke();
        // the reel at the foot of the rod
        if (id === 'machine_af1') {
          b.beginPath();
          b.roundRect(x0 - 0.06 * S, y0 - 0.075 * S, 0.12 * S, 0.1 * S, 0.012 * S);
          fill('#d8dadc');
          ink(0.7);
          b.fillStyle = col('#2f6fae');
          b.fillRect(x0 - 0.06 * S, y0 - 0.03 * S, 0.12 * S, 0.022 * S);
        } else if (id === 'reel_electric') {
          b.beginPath();
          b.roundRect(x0 - 0.04 * S, y0 - 0.045 * S, 0.08 * S, 0.062 * S, 0.012 * S);
          fill('#4a5560');
          ink(0.6);
          b.fillStyle = col('#c8472f');
          b.fillRect(x0 - 0.04 * S, y0 - 0.014 * S, 0.08 * S, 0.014 * S);
        } else {
          b.beginPath();
          b.arc(x0, y0 - 0.012 * S, 0.026 * S, 0, TAU);
          fill('#2c2a28');
        }
        tips[name] = { x: x1, y: y1, wx: x1 + Math.sign(sd.tip[0]) * 4 * u, wy: P(sd.tip[0], sd.tip[1])[1] + 0.1 * S, active };
        if (active) {
          const t = tips[name];
          b.strokeStyle = rgba(night > 0.5 ? '#cfd8e8' : '#f6f6f0', 0.85);
          b.lineWidth = 0.9 * u;
          b.beginPath();
          b.moveTo(t.x, t.y);
          b.lineTo(t.wx, t.wy);
          b.stroke();
          for (let k = 0; k < 2; k++) {
            const ph = (tw * 0.5 + k * 0.5 + Math.abs(sd.tip[1])) % 1;
            b.strokeStyle = rgba(p.crest, 0.7 * (1 - ph));
            b.lineWidth = 1 * u;
            b.beginPath();
            b.ellipse(t.wx, t.wy, (3 + ph * 14) * u, (1.2 + ph * 5) * u, 0, 0, TAU);
            b.stroke();
          }
        }
      });
    }

    // ---- people: where they stand, and whether the wheelhouse hides them
    const stationOf = (name) => M.stations[name] || M.stations.helm;
    const walk = (who, name, speed) => {
      const t = stationOf(name).pos;
      const dx = t[0] - who.x;
      const dy = t[1] - who.y;
      const d = Math.hypot(dx, dy);
      const step = speed * dt;
      if (d <= step || d > 3) {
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
    const wMoving = walk(worker, wName, 1.1);
    const cName = st.crewStation || 'fishbox';
    const cMoving = st.crew && sea ? walk(crew, cName, 1.1) : false;
    const figure = (who, o2) => {
      still(() => {
        const bob = o2.work === 'retrieve' ? Math.sin(tw * 8) * 0.012 : o2.work ? 0.02 : 0;
        const [X, Y0] = P(who.x, who.y);
        const Y = Y0 - 0.05 * S;
        if (o2.arm) {
          const [ax, ay] = P(o2.arm[0], o2.arm[1], 0.08);
          const wob = o2.work === 'retrieve' ? Math.sin(tw * 8) * 0.03 * S : o2.work ? Math.sin(tw * 5) * 0.015 * S : 0;
          b.strokeStyle = col(o2.jacket);
          b.lineWidth = 0.07 * S;
          b.lineCap = 'round';
          b.beginPath();
          b.moveTo(X, Y - 0.01 * S);
          b.lineTo(lerp(X, ax, 0.8) + wob, lerp(Y, ay, 0.8) + wob * 0.6);
          b.stroke();
        }
        b.beginPath();
        b.ellipse(X, Y + bob * S, 0.17 * S, 0.11 * S, 0, 0, TAU);
        fill(o2.jacket);
        ink(0.8, 0.9);
        b.beginPath();
        b.ellipse(X, Y - 0.07 * S + bob * S, o2.hatR * S, o2.hatR * 0.75 * S, 0, 0, TAU);
        fill(o2.hat);
        ink(0.8, 0.9);
        b.beginPath();
        b.ellipse(X, Y - 0.085 * S + bob * S, o2.hatR * 0.44 * S, o2.hatR * 0.34 * S, 0, 0, TAU);
        fill(o2.crown);
      });
    };
    const people = [];
    {
      const sd = stationOf(wName);
      people.push({ who: worker, o2: { jacket: '#2f5f8a', hat: '#e6c878', crown: '#c9a654', hatR: 0.14, arm: wMoving ? null : sd.holder || sd.arm, work: !wMoving && sea ? st.working : null } });
    }
    if (st.crew && sea) {
      const sd = stationOf(cName);
      people.push({ who: crew, o2: { jacket: '#d9822b', hat: '#f2f2ec', crown: '#d8d8d0', hatR: 0.1, arm: cMoving ? null : sd.holder || sd.arm, work: !cMoving && st.crewWorking ? 'unhook' : null } });
    }
    const house = M.house;
    for (const q of people) if (house && q.who.y < house.y1) figure(q.who, q.o2);

    // ---- 操舵室（中型）
    if (house) {
      const { x, y0, y1, h } = house;
      // the roof hides the forward wall; we see the after wall and the roof
      rect(-x, y0, x, y0, 0);
      path([[-x, y0, 0], [x, y0, 0], [x, y0, h], [-x, y0, h]]);
      fill('#f1f1ec');
      ink(0.9);
      path([[-x * 0.3, y0, 0], [x * 0.3, y0, 0], [x * 0.3, y0, h * 0.78], [-x * 0.3, y0, h * 0.78]]);
      fill('#c9c2b0');
      ink(0.6, 0.8);
      for (const sgn of [-1, 1]) {
        path([[sgn * x * 0.42, y0, h * 0.45], [sgn * x * 0.88, y0, h * 0.45], [sgn * x * 0.88, y0, h * 0.82], [sgn * x * 0.42, y0, h * 0.82]]);
        fill('#223344');
        ink(0.5, 0.8);
      }
      path([[-x - 0.03, y0 + 0.03, h], [x + 0.03, y0 + 0.03, h], [x + 0.03, y1 - 0.03, h], [-x - 0.03, y1 - 0.03, h]]);
      fill('#3d6f4f');
      ink(0.9);
      // mast and flag
      seg([0, y1 + 0.12, h], [0, y1 + 0.12, h + 0.5], col('#dddddd'), 2);
      path([[0, y1 + 0.12, h + 0.5], [0.16, y1 + 0.12, h + 0.45], [0, y1 + 0.12, h + 0.38]]);
      fill('#d94b3d');
      ink(0.5, 0.8);
    }
    for (const q of people) if (!house || q.who.y >= house.y1) figure(q.who, q.o2);

    // ---- 灯り：作業灯（集魚灯）と航海灯
    const lampP = P(M.lampAt[0], M.lampAt[1], house ? house.h + 0.16 : 0.36);
    still(() => {
      if (!house) seg([M.lampAt[0], M.lampAt[1], 0], [M.lampAt[0], M.lampAt[1], 0.34], col('#4a3a2a'), 2);
      b.fillStyle = st.lightsOn ? '#fff3c8' : col('#e8e0c8');
      b.beginPath();
      b.arc(lampP[0], lampP[1], 0.035 * S, 0, TAU);
      b.fill();
      if (night > 0.3 && sea) {
        for (const [x, hex] of [[-0.44, '#ff5a4a'], [0.44, '#5aff8a']]) {
          const [X, Y] = P(x, -1.3, 0.05);
          b.fillStyle = rgba(hex, 0.9 * night);
          b.beginPath();
          b.arc(X, Y, 2.2 * u, 0, TAU);
          b.fill();
        }
      }
    });

    // ---- 上がった魚：糸の先から魚倉へ
    for (const n of st.newLandings || []) {
      const t = tips[st.station] || Object.values(tips).find((q) => q.active) || null;
      const from = t ? [t.wx, t.wy] : hauling ? P(M.haulerAt[0] + 0.2, M.haulerAt[1]) : P(0, 0.25);
      for (let i = 0; i < Math.min(5, n); i++) fishFx.push({ born: rt + i * 0.18, from });
    }
    still(() => {
      const [x0, y0, x1, y1] = M.fishBox;
      const box = P((x0 + x1) / 2, (y0 + y1) / 2, 0.05);
      for (let i = fishFx.length - 1; i >= 0; i--) {
        const f = fishFx[i];
        const k = (tw - f.born) / 0.9;
        if (k >= 1) {
          fishFx.splice(i, 1);
          continue;
        }
        if (k < 0) continue;
        const X = lerp(f.from[0], box[0], k);
        const Y = lerp(f.from[1], box[1], k) - Math.sin(Math.PI * k) * 0.42 * S;
        b.save();
        b.translate(X, Y);
        b.rotate(-0.9 + k * 2.2);
        b.beginPath();
        b.ellipse(0, 0, 0.075 * S, 0.028 * S, 0, 0, TAU);
        b.fillStyle = col('#dfe7ea');
        b.fill();
        ink(0.7, 0.9);
        b.beginPath();
        b.moveTo(-0.07 * S, 0);
        b.lineTo(-0.115 * S, -0.03 * S);
        b.lineTo(-0.115 * S, 0.03 * S);
        b.closePath();
        b.fillStyle = col('#9fb4bd');
        b.fill();
        ink(0.6, 0.9);
        b.restore();
      }
    });

    // ---- the brush marks over the boat
    const key = `${LW}x${LH}:${p.line}`;
    if (texKey !== key) {
      texKey = key;
      tex = document.createElement('canvas');
      tex.width = LW;
      tex.height = LH;
      const x = tex.getContext('2d');
      x.lineCap = 'round';
      for (let i = 0; i < 700; i++) {
        const j = h2(i, 3);
        const len = (10 + j * 22) * u;
        const ang = (h2(i, 4) - 0.5) * 0.7;
        const cx = h2(i, 1) * LW;
        const cy = h2(i, 2) * LH;
        x.strokeStyle = i % 2 ? rgba('#fff4dc', 0.16) : rgba(p.line, 0.13);
        x.lineWidth = (3 + h2(i, 5) * 5) * u;
        x.beginPath();
        x.moveTo(cx - (Math.cos(ang) * len) / 2, cy - (Math.sin(ang) * len) / 2);
        x.lineTo(cx + (Math.cos(ang) * len) / 2, cy + (Math.sin(ang) * len) / 2);
        x.stroke();
      }
    }
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalCompositeOperation = 'source-atop';
    b.drawImage(tex, 0, 0);
    b.globalCompositeOperation = 'source-over';

    // ---- onto the picture: the boat rides the swell and leans into a turn
    const amp = o.amp == null ? 1 : o.amp;
    const midY = 1.06 * S * FORE; // the hull's middle, measured up from the stern
    ctx.save();
    ctx.translate(view.cx, view.cy + (o.moored ? 0.4 : 1) * Math.sin(tw * 1.3) * 2.2 * u * amp);
    ctx.rotate((o.moored ? 0.4 : 1) * Math.sin(tw * 0.9 + 1) * 0.022 * amp + clamp(o.yaw || 0, -0.5, 0.5) * 0.7);
    const toX = (X) => X;
    const toY = (Y) => Y + midY;

    // 曳き縄：船尾（張り出し竿の先）から後ろの海へ
    if (sea && st.trollLines) {
      still(() => {
        st.trollLines.forEach((l, i) => {
          if (!l.active) return;
          const off = clamp((l.offset || 0) / 3.54, -1.3, 1.3);
          const wide = Math.abs(off) > 0.8 && st.trollId === 'troll_tr2';
          const sgn = off < 0 ? -1 : 1;
          const from = wide ? P(sgn * 1.28, -0.5, 0.26) : P(sgn * 0.62, 0.1, 0.2);
          const far = clamp((l.len || 40) / 40, 0.15, 1);
          const ex = off * S * 1.25;
          const ey = (0.2 + 1.1 * far) * S;
          ctx.strokeStyle = rgba(night > 0.5 ? '#cfd8e8' : '#f6f6f0', 0.8);
          ctx.lineWidth = 0.9 * u;
          ctx.beginPath();
          ctx.moveTo(toX(from[0]), toY(from[1]));
          ctx.quadraticCurveTo(toX((from[0] + ex) / 2), toY((from[1] + ey) / 2 + 6 * u), toX(ex), toY(ey));
          ctx.stroke();
          const ph = (tw * 0.8 + i * 0.37) % 1;
          ctx.strokeStyle = rgba(p.crest, 0.75 * (1 - ph));
          ctx.lineWidth = 1.2 * u;
          ctx.beginPath();
          ctx.moveTo(toX(ex) - (4 + ph * 12) * u, toY(ey) + (2 + ph * 8) * u);
          ctx.lineTo(toX(ex), toY(ey));
          ctx.lineTo(toX(ex) + (4 + ph * 12) * u, toY(ey) + (2 + ph * 8) * u);
          ctx.stroke();
        });
      });
    }
    // 延縄：入れるときは船尾から後ろへ、揚げるときは揚げ縄機へ右前から
    if (sea && st.llMode) {
      still(() => {
        const set = st.llMode === 'set';
        const from = set ? P(-0.12, 0.08, 0.06) : P(M.haulerAt[0], M.haulerAt[1], 0.12);
        const to = set ? [-0.5 * S, 1.25 * S] : [from[0] + 1.5 * S, from[1] - 0.28 * S];
        ctx.strokeStyle = rgba(night > 0.5 ? '#d8d0b8' : '#f0e6c8', 0.9);
        ctx.lineWidth = 1.3 * u;
        ctx.beginPath();
        ctx.moveTo(toX(from[0]), toY(from[1]));
        ctx.quadraticCurveTo(toX((from[0] + to[0]) / 2), toY((from[1] + to[1]) / 2 + 10 * u), toX(to[0]), toY(to[1]));
        ctx.stroke();
        // the branch lines hang from it
        for (let k = 1; k < 5; k++) {
          const f = ((k / 5 + (set ? 1 : -1) * tw * 0.12) % 1 + 1) % 1;
          const X = lerp(from[0], to[0], f);
          const Y = lerp(from[1], to[1], f) + Math.sin(Math.PI * f) * 5 * u;
          ctx.strokeStyle = rgba('#f6f6f0', 0.6);
          ctx.lineWidth = 0.8 * u;
          ctx.beginPath();
          ctx.moveTo(toX(X), toY(Y));
          ctx.lineTo(toX(X) + 2 * u, toY(Y) + 9 * u);
          ctx.stroke();
        }
      });
    }
    ctx.drawImage(layer, -ox, midY - oy);
    // 集魚灯の光
    if (st.lightsOn && sea) {
      const X = toX(lampP[0]);
      const Y = toY(lampP[1]);
      const R = 1.5 * S;
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, R);
      g.addColorStop(0, 'rgba(255,228,150,0.62)');
      g.addColorStop(0.28, 'rgba(255,215,130,0.18)');
      g.addColorStop(1, 'rgba(255,215,130,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(X - R, Y - R, R * 2, R * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    return { size: S, length: 2.12 * S * FORE, animating: fishFx.length > 0 || wMoving || cMoving };
  }

  return { draw, sizeOf: (model) => (MODELS[model] || MODELS.skiff_1).size, stationNames: (model) => Object.keys((MODELS[model] || MODELS.skiff_1).stations) };
}
