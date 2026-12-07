// 景色（2.5D）を描く本体（PLAN_R17・PLAN_R18）。Canvas 2D だけ、絵の素材なし。リアル調（写真に近い景色、C400）。
// 船首の向きを中心にした横長の景色：空・雲・太陽と月・陸（海図と同じ場所）・海・鳥山などを、方位と距離で並べる。
// 空は色のつながりと全周の雲の絵、海は波の模様を水平線から手前へ帯ごとに遠近をつけて貼る、陸は距離でかすむ重なり。
// 時刻・四季・天気・風で色と空気と波が変わる（scenery.js の paletteAt）。
// main.js が使う形の createScene(canvas) を返す（render / resize / setCenter / boatScreen / info / setPixelRatio）。
// 乱数はハッシュだけ（シミュレーションの乱数は使わない）。動く部分は 1 秒 12 コマで、変わらないコマは描き直さない。
import { TAU, EYE, h2, lerp, clamp, wrapPi, mixHex, rgba, lit, paletteHour, paletteAt, skyBodies, viewOf, bearingX, distY, seaPoint, LAND_IDS, landProfile, landStale, LANDMARKS } from './scenery.js';
import { smooth, canvasOf, vn, createSky, cloudLayers, seaTile, landTile, foamPuffsIn, T } from './sceneTex.js';
import { createBoat, grain } from './boat2d.js';
import { coastY } from '../core/sea.js';
import { PORT } from '../core/data.js';

export { paletteHour };

const MAX_PIXELS = 1.7e6; // the picture is drawn no larger than this and stretched
const FPS = 12; // the moving parts step this many times a second
const L0 = 2; // the smallest wave tile covers 2 m of sea
const BAND = 0.032; // a band of the sea is this tall, as a part of its distance under the horizon

// 夜の岸の灯り：港のまわりの家と、岸に沿った町の灯り
const SHORE_LIGHTS = [];
for (let i = 0; i < 90; i++) {
  const x = PORT.dock.x + (h2(i, 1) - 0.5) * (i < 50 ? 900 : 4200);
  SHORE_LIGHTS.push({ x, y: coastY(x) - 6 - h2(i, 2) * (i < 50 ? 130 : 60), h: 4 + h2(i, 3) * 22, warm: h2(i, 4), size: 0.6 + h2(i, 5) * 0.9 });
}

export function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const boat = createBoat();
  const sky = createSky();
  let ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
  let scale = 1; // canvas pixels per CSS pixel
  let W = 0;
  let H = 0;
  let center = null; // CSS pixels
  let view = viewOf(1, 1, null);
  let hSm = null; // the heading the view follows
  let lastSig = '';
  let lastModel = '';
  const land = new Map(); // id -> { prof, bx, by }
  let landTurn = 0;
  let glintLayer = null;
  let maskLayer = null;
  let pm = null; // one matrix, used again and again for the patterns
  // the sea's frame: which way the wave tile lies on the screen (cs, sn) and where the boat is in it (bx, by: metres)
  const seaFrame = { cs: 1, sn: 0, bx: 0, by: 0, last: null };
  const stats = { drawn: 0, skipped: 0, ms: 0 };

  function resize() {
    const cw = canvas.clientWidth || canvas.width || 1;
    const ch = canvas.clientHeight || canvas.height || 1;
    scale = Math.min(ratio, Math.sqrt(MAX_PIXELS / (cw * ch)));
    W = Math.max(1, Math.round(cw * scale));
    H = Math.max(1, Math.round(ch * scale));
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    lastSig = '';
  }

  // ---------------------------------------------------------------- sky
  function drawSky(p, body, bp, st) {
    const { hz, u } = view;
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    for (const [s, col] of p.sky) g.addColorStop(s, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, hz + 2);
    // the glow of the sky round the sun (or the moon)
    if (body && body.show > 0.03) {
      const R = H * (body.isSun ? 1.0 : 0.5);
      if (bp.y > -R && bp.x > -R && bp.x < W + R) {
        const k = (body.isSun ? lerp(0.62, 0.3, smooth(0.2, 0.45, body.alt)) : 0.3) * p.bloom * body.show * (body.isSun ? 1 : p.night);
        const gl = ctx.createRadialGradient(bp.x, bp.y, 0, bp.x, bp.y, R);
        gl.addColorStop(0, rgba(p.glow, Math.min(0.95, k)));
        gl.addColorStop(0.25, rgba(p.glow, k * 0.45));
        gl.addColorStop(1, rgba(p.glow, 0));
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = gl;
        ctx.fillRect(0, 0, W, hz + 2);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    // stars
    const starK = p.night * (1 - p.haze01 * 0.7) * (1 - p.overcast * 0.85) * (1 - p.fog);
    if (starK > 0.04) {
      for (let i = 0; i < 1700; i++) {
        const sx = bearingX(view, hSm, h2(i, 31) * TAU);
        if (sx < -2 || sx > W + 2) continue;
        const sy = hz * (1 - Math.pow(h2(i, 32), 0.7)) * 0.98;
        const m = h2(i, 33);
        const a = (0.25 + 0.75 * m * m) * smooth(0.0, 0.25, 1 - sy / hz) * starK;
        ctx.fillStyle = `rgba(${(220 + h2(i, 34) * 35) | 0},${(225 + h2(i, 35) * 25) | 0},255,${a.toFixed(3)})`;
        const r = (0.5 + m * m * 0.9) * u;
        ctx.fillRect(sx, sy, r, r);
      }
    }
    // the sun or the moon itself
    if (body && body.show > 0.05 && bp.y > -H * 0.2 && bp.y < hz + 12 * u && bp.x > -80 * u && bp.x < W + 80 * u) {
      const r = (body.isSun ? 9.5 : 8) * u;
      const k = body.show * (body.isSun ? 1 : p.night);
      const halo = ctx.createRadialGradient(bp.x, bp.y, r * 0.6, bp.x, bp.y, r * (body.isSun ? 7 : 5));
      halo.addColorStop(0, rgba(p.sunC, (body.isSun ? 0.85 : 0.4) * k));
      halo.addColorStop(0.18, rgba(p.sunC, (body.isSun ? 0.35 : 0.14) * k));
      halo.addColorStop(1, rgba(p.sunC, 0));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, hz);
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = halo;
      ctx.fillRect(bp.x - r * 8, bp.y - r * 8, r * 16, r * 16);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(mixHex(p.sunC, p.fogC, clamp(p.haze01 - 0.45, 0, 0.4) + p.fog * 0.5), Math.min(1, k * 1.4));
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r, 0, TAU);
      ctx.fill();
      if (!body.isSun) {
        // the moon's grey seas
        ctx.fillStyle = `rgba(120,130,150,${0.22 * k})`;
        for (const [dx, dy, rr] of [[-0.3, -0.2, 0.34], [0.25, 0.1, 0.28], [-0.05, 0.42, 0.2]]) {
          ctx.beginPath();
          ctx.arc(bp.x + dx * r, bp.y + dy * r, rr * r, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    // clouds: the part of the sky in view is worked out now, the rest of the circle a little each frame
    const lay = cloudLayers(p.season, p.weather);
    const driftAz = (st.gameTime || 0) * (p.weather === 'rough' ? 1.2e-4 : 6e-5);
    sky.ensure(view, lay, hSm - driftAz - view.cx / view.ppr, hSm - driftAz + (W - view.cx) / view.ppr, 3);
    sky.colour(p, body, driftAz);
    sky.draw(ctx, view, hSm, driftAz, 1);
    // 水平線のかすみ（空の側）
    const band = ctx.createLinearGradient(0, hz - H * 0.07, 0, hz);
    band.addColorStop(0, rgba(p.haze, 0));
    band.addColorStop(1, rgba(p.haze, 0.25 + p.haze01 * 0.6));
    ctx.fillStyle = band;
    ctx.fillRect(0, hz - H * 0.07, W, H * 0.07 + 1);
  }

  // ---------------------------------------------------------------- land
  function refreshLand(bx, by) {
    // every piece of land on the first frame; after that, one stale piece a frame
    for (let n = 0; n < LAND_IDS.length; n++) {
      const id = LAND_IDS[(landTurn + n) % LAND_IDS.length];
      const e = land.get(id);
      if (e) {
        const moved = Math.hypot(bx - e.bx, by - e.by);
        if (moved < (e.prof && Number.isFinite(e.prof.near) ? landStale(e.prof.near) : 300)) continue;
      }
      land.set(id, { prof: landProfile(id, bx, by), bx, by });
      if (e) {
        landTurn = (landTurn + n + 1) % LAND_IDS.length;
        return;
      }
    }
  }
  /** The land in view as runs of neighbouring bearings, far pieces first: { pts: [{ x, ys, yt, d, az }], near, id }. */
  function landRuns(vis) {
    const { hz, ppr, u } = view;
    const list = [];
    for (const e of land.values()) if (e.prof && Number.isFinite(e.prof.near)) list.push(e.prof);
    list.sort((a, b) => b.near - a.near);
    const out = [];
    for (const f of list) {
      if (f.near > vis * 1.3 && vis < 2500) continue;
      let run = [];
      let px = null;
      const flush = () => {
        if (run.length >= 2) out.push({ pts: run, near: run.reduce((m, q) => Math.min(m, q.d), Infinity), id: f.id });
        run = [];
      };
      for (let i = 0; i < f.n; i++) {
        const az = f.a0 + f.da * i;
        const x = bearingX(view, hSm, az);
        const ok = f.shore[i] > 0 && x > -80 * u && x < W + 80 * u && (px == null || Math.abs(x - px) < f.da * ppr * 6);
        if (ok) {
          const ys = distY(view, f.shore[i]);
          run.push({ x, ys, yt: Math.min(ys - 0.6, hz - f.top[i] * ppr), d: f.shore[i], az });
        } else flush();
        px = f.shore[i] > 0 ? x : null;
      }
      flush();
    }
    return out;
  }
  function drawLand(p, runs, body, vis) {
    const { u } = view;
    const foggy = vis < 2500;
    const colAt = (d, base) => mixHex(base, p.air, 1 - Math.exp(-d / p.visR));
    for (const run of runs) {
      const q = run.pts;
      const n = q.length;
      const x0 = q[0].x;
      const x1 = q[n - 1].x;
      if (x1 - x0 < 0.5) continue;
      const dmin = run.near;
      const alpha = foggy ? clamp((vis * 1.3 - dmin) / (vis * 0.6), 0, 1) : 1;
      if (alpha <= 0.02) continue;
      ctx.globalAlpha = alpha;
      const layer = (k, baseCol, dk) => {
        // one layer of the hill: k = how high it reaches (1 = the skyline), dk = how much nearer it is than the far ridge
        const gr = ctx.createLinearGradient(x0, 0, x1, 0);
        const step = Math.max(1, Math.floor(n / 14));
        for (let i = 0; i < n; i += step) {
          const a = q[i];
          const j = Math.min(n - 1, i + step);
          const slope = (q[j].yt - a.yt) / Math.max(1, q[j].x - a.x); // >0: the skyline falls to the right
          const sunLeft = body ? wrapPi(body.az - a.az) < 0 : true;
          const face = clamp(0.5 + slope * (sunLeft ? -1.6 : 1.6), 0, 1); // lit when it faces the sun's side
          const c0 = mixHex(baseCol, p.landLit, face * 0.55 * (k === 1 ? 1 : 0.6) * (body ? body.show : 0.3));
          gr.addColorStop(clamp((a.x - x0) / (x1 - x0), 0, 1), colAt(a.d * dk, c0));
        }
        ctx.fillStyle = gr;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = q[i];
          let y = a.yt;
          if (k < 1) {
            const wob = 0.72 + 0.56 * vn(a.az * (18 + k * 30) + k * 9, k * 7.3, 5);
            y = a.ys - (a.ys - a.yt) * Math.min(0.96, k * wob);
          }
          if (i === 0) ctx.moveTo(a.x, y);
          else ctx.lineTo(a.x, y);
        }
        for (let i = n - 1; i >= 0; i--) ctx.lineTo(q[i].x, q[i].ys + 0.5);
        ctx.closePath();
        ctx.fill();
      };
      layer(1, p.landNear, 1);
      if (dmin < 14000) {
        layer(0.66, mixHex(p.landNear, '#000008', 0.12), 0.8);
        if (dmin < 7000) layer(0.38, mixHex(p.landNear, '#000008', 0.22), 0.62);
      }
      const outline = () => {
        ctx.beginPath();
        q.forEach((a, i) => (i ? ctx.lineTo(a.x, a.yt) : ctx.moveTo(a.x, a.yt)));
        for (let i = n - 1; i >= 0; i--) ctx.lineTo(q[i].x, q[i].ys + 0.5);
        ctx.closePath();
      };
      // 木立ちのむら（近い陸だけ）と、岸の岩と浜
      const texA = clamp(1.15 - dmin / 5200, 0, 1) * (1 - 0.65 * p.night) * alpha;
      if (texA > 0.03) {
        const tex = landTile(ctx, mixHex(p.landNear, '#000a08', 0.55), p.landLit, p.accent, p.accentK);
        const sc2 = Math.max(0.35, (2.6 * view.ppr) / dmin);
        if (!pm) pm = new globalThis.DOMMatrix();
        pm.a = sc2;
        pm.b = 0;
        pm.c = 0;
        pm.d = sc2 * 0.8;
        pm.e = x0;
        pm.f = 0;
        tex.pat.setTransform(pm);
        ctx.save();
        outline();
        ctx.clip();
        ctx.globalAlpha = texA;
        ctx.fillStyle = tex.pat;
        ctx.fillRect(x0 - 2, 0, x1 - x0 + 4, H);
        ctx.globalAlpha = Math.min(1, texA * 1.2);
        const sc = view.ppr / dmin;
        ctx.fillStyle = mixHex(mixHex(p.shore, p.landNear, 0.25), p.air, 1 - Math.exp(-dmin / p.visR));
        ctx.beginPath();
        q.forEach((a, i) => {
          const hb = Math.max(1.2 * u, 16 * sc * (0.25 + 1.1 * vn(a.az * 160, 3.3, 7) * vn(a.az * 37 + 5, 1.1, 8)));
          if (i) ctx.lineTo(a.x, a.ys - hb);
          else ctx.moveTo(a.x, a.ys - hb);
        });
        for (let i = n - 1; i >= 0; i--) ctx.lineTo(q[i].x, q[i].ys + 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = alpha;
      }
      // 根もとのもや
      const tall = q.reduce((m, a) => Math.max(m, a.ys - a.yt), 0);
      const mistA = clamp((0.12 + p.haze01 * 0.5 + p.mist * 0.5) * (1 - Math.exp(-dmin / 2500)), 0, 0.92);
      if (mistA > 0.03 && tall > 2) {
        const ymax = q.reduce((m, a) => Math.max(m, a.ys), 0);
        const mg = ctx.createLinearGradient(0, ymax - tall * (0.45 + p.mist * 0.4), 0, ymax);
        mg.addColorStop(0, rgba(p.haze, 0));
        mg.addColorStop(1, rgba(p.haze, mistA));
        ctx.fillStyle = mg;
        outline();
        ctx.fill();
      }
      // 波打ちぎわの白い線（近い陸だけ）
      if (dmin < 5000 && p.night < 0.6) {
        ctx.strokeStyle = rgba(lit('#f4f4ee', p.light), 0.7 * (1 - dmin / 5000) * (1 - p.night));
        ctx.lineWidth = Math.max(0.7, 1.1 * u);
        ctx.beginPath();
        q.forEach((a, i) => (i ? ctx.lineTo(a.x, a.ys) : ctx.moveTo(a.x, a.ys)));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  /** 灯台と、港の建物（近いときだけ）。 */
  function drawLandmarks(p, st, vis, body) {
    const { u } = view;
    const b = { x: st.boat.x, y: st.boat.y, heading: hSm };
    const foggy = vis < 2500;
    const sunRight = body ? wrapPi(body.az - hSm) > 0 : true;
    const airAt = (hex, d) => mixHex(lit(hex, p.light), p.air, 1 - Math.exp(-d / p.visR));
    for (const m of LANDMARKS) {
      const s = seaPoint(view, b, m.x, m.y);
      if (s.x < -60 * u || s.x > W + 60 * u) continue;
      if (foggy && s.d > vis) continue;
      if (m.kind === 'lighthouse') {
        if (s.d > 16000) continue;
        const hh = Math.max(3 * u, m.h * s.scale);
        const ww = Math.max(1.2 * u, hh * 0.16);
        const g = ctx.createLinearGradient(s.x - ww, 0, s.x + ww, 0);
        g.addColorStop(sunRight ? 1 : 0, airAt('#f4f2ea', s.d));
        g.addColorStop(sunRight ? 0 : 1, airAt('#a9adb8', s.d));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(s.x - ww * 0.62, s.y);
        ctx.lineTo(s.x - ww * 0.42, s.y - hh);
        ctx.lineTo(s.x + ww * 0.42, s.y - hh);
        ctx.lineTo(s.x + ww * 0.62, s.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = airAt('#30343c', s.d);
        ctx.fillRect(s.x - ww * 0.7, s.y - hh - ww * 0.5, ww * 1.4, ww * 0.6);
        continue;
      }
      if (s.d > 3500) continue;
      const hp = m.h * s.scale;
      const wp = (m.w || 10) * s.scale;
      if (hp < 2.5 && m.kind !== 'pier') continue;
      if (m.kind === 'pier') {
        ctx.fillStyle = airAt('#a9a59a', s.d);
        ctx.fillRect(s.x - wp * 0.25, s.y - Math.max(1.5, hp), wp * 0.5, Math.max(1.5, hp));
        continue;
      }
      const wall = m.kind === 'market' ? '#d9d4c4' : ['#e8e0d0', '#c9b9a0', '#f0f0ea', '#b8c4c8'][m.tone || 0];
      const g = ctx.createLinearGradient(s.x - wp / 2, 0, s.x + wp / 2, 0);
      g.addColorStop(sunRight ? 1 : 0, airAt(wall, s.d));
      g.addColorStop(sunRight ? 0 : 1, airAt(mixHex(wall, '#4a5068', 0.4), s.d));
      ctx.fillStyle = g;
      ctx.fillRect(s.x - wp / 2, s.y - hp, wp, hp);
      ctx.fillStyle = airAt(m.kind === 'market' ? '#5f7f8f' : '#5a4038', s.d);
      ctx.beginPath();
      ctx.moveTo(s.x - wp * 0.56, s.y - hp);
      ctx.lineTo(s.x, s.y - hp * 1.4);
      ctx.lineTo(s.x + wp * 0.56, s.y - hp);
      ctx.closePath();
      ctx.fill();
      if (p.night > 0.4 && hp > 4) {
        ctx.fillStyle = rgba('#ffd890', 0.85 * p.night);
        ctx.fillRect(s.x - wp * 0.25, s.y - hp * 0.6, wp * 0.18, hp * 0.25);
      }
    }
  }
  /** The lights of the shore at night, with their streaks on the water (the lighthouse turns, the streaks shimmer). */
  function drawShoreLights(p, st, t, vis) {
    if (p.night < 0.25) return;
    const { u } = view;
    const b = { x: st.boat.x, y: st.boat.y, heading: hSm };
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
    const fogK = (1 - p.haze01 * 0.55) * p.night;
    const far = Math.min(9000, vis * 2.5);
    for (let i = 0; i < SHORE_LIGHTS.length; i++) {
      const L = SHORE_LIGHTS[i];
      const q = seaPoint(view, b, L.x, L.y);
      if (q.x < -20 || q.x > W + 20 || q.d > far) continue;
      const col = L.warm > 0.3 ? '#ffc070' : L.warm > 0.12 ? '#fff0d0' : '#a8d8ff';
      const a = clamp(0.95 * fogK * L.size, 0, 1);
      dot(q.x, q.y - L.h * q.scale, (2.2 + L.size * 1.8) * u, col, a);
      streak(q.x, q.y + 1 * u, (10 + L.size * 16) * u, col, a * 0.5, i);
    }
    const lh = LANDMARKS.find((m) => m.kind === 'lighthouse');
    if (lh) {
      const q = seaPoint(view, b, lh.x, lh.y);
      if (q.x > -40 && q.x < W + 40 && q.d < Math.min(16000, vis * 4)) {
        const turn = Math.pow(Math.max(0, Math.cos(t * 0.9)), 10);
        const Y = q.y - Math.max(3 * u, lh.h * q.scale);
        dot(q.x, Y, (5 + turn * 26) * u, '#fff6d8', (0.6 + 0.4 * turn) * p.night);
        streak(q.x, q.y + 1 * u, (18 + turn * 40) * u, '#fff6d8', (0.35 + turn * 0.5) * p.night, 99);
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- the sea
  /**
   * Lay a tile over the sea from the horizon to the bottom of the picture, band by band, each with the scale of its distance:
   * far bands show the tile stretched into long streaks, near ones show its detail. The tile lies in the sea's frame (seaFrame:
   * it comes nearer when the boat moves and turns a little when the boat turns). alphaOf(g, d) gives the strength for a band
   * g pixels under the horizon; span(g) may give [x0, x1].
   */
  function seaRows(c, pat, t, alphaOf, span) {
    const { hz, ppr, cx } = view;
    if (!pm) pm = new globalThis.DOMMatrix();
    let y = Math.floor(hz) + 1;
    const K = EYE * ppr;
    const { cs, sn, bx, by } = seaFrame;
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
            const cc = mv * m; // and down
            const speed = 1.1 * Math.sqrt((L * 10) / T); // the waves of this size run this fast (m/s)
            const side = ((k + o) & 1 ? 0.3 : -0.3) * speed * t;
            // the tile's coordinates of the point at the middle of the band's top edge
            let U0 = m * (bx + dTop * sn + side);
            let V0 = -m * (by + dTop * cs - speed * t);
            U0 = ((U0 % T) + T) % T;
            V0 = ((V0 % T) + T) % T;
            pm.a = cs / a;
            pm.b = -sn / cc;
            pm.c = sn / a;
            pm.d = cs / cc;
            pm.e = cx - (pm.a * U0 + pm.c * V0);
            pm.f = y - (pm.b * U0 + pm.d * V0);
            pat.setTransform(pm);
            c.globalAlpha = al * wgt;
            c.fillStyle = pat;
            c.fillRect(xa, y, xb - xa, bh);
          }
        }
      }
      y += bh;
    }
    c.globalAlpha = 1;
  }

  function drawSea(p, st, runs, body, bp, t, vis) {
    const { hz, u, ppr } = view;
    const HS = H - hz;
    // the body of the sea: its own colour near, the sky's low colour far
    const g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, p.seaHz);
    g.addColorStop(0.03, mixHex(p.seaHz, p.seaFar, 0.75));
    g.addColorStop(0.09, p.seaFar);
    g.addColorStop(0.3, p.seaMid);
    g.addColorStop(1, p.seaNear);
    ctx.fillStyle = g;
    ctx.fillRect(0, hz, W, HS);
    // 鏡の海（なぎ）：空の色と島を映す
    if (p.mirror > 0.03) {
      const mg = ctx.createLinearGradient(0, hz, 0, hz + HS * 0.9);
      const n = p.sky.length;
      for (let i = 0; i < n; i++) {
        const [s, col] = p.sky[n - 1 - i];
        mg.addColorStop(clamp(Math.pow(1 - s, 0.8), 0, 1), rgba(mixHex(col, p.seaMid, 0.18 + 0.4 * (1 - s)), p.mirror * (0.95 - 0.5 * (1 - s))));
      }
      ctx.fillStyle = mg;
      ctx.fillRect(0, hz, W, HS);
      for (const run of runs) {
        const q = run.pts;
        ctx.fillStyle = rgba(mixHex(mixHex(p.landNear, p.seaMid, 0.25), p.air, 1 - Math.exp(-run.near / p.visR)), p.mirror * 0.62);
        ctx.beginPath();
        q.forEach((a, i) => (i ? ctx.lineTo(a.x, a.ys) : ctx.moveTo(a.x, a.ys)));
        for (let i = q.length - 1; i >= 0; i--) {
          const a = q[i];
          ctx.lineTo(a.x + Math.sin(a.ys * 0.9 + t * 0.8 + i * 0.4) * 1.2 * u, a.ys + (a.ys - a.yt) * 1.05);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    // 太陽（月）の側の海の明るさ
    const rel = body ? wrapPi(body.az - hSm) : 9;
    const inView = Math.abs(rel) < 1.1 && body.alt > -0.05;
    const low = body ? (body.isSun ? clamp(1 - body.alt / 0.45, 0, 1) : p.night) : 0;
    const road = inView ? low * p.glit * body.show : 0;
    const roadShape = (c, x0, y0, k) => {
      // a soft shape under the sun: narrow at the horizon, wide near the viewer
      c.save();
      c.translate(x0 + (x0 - view.cx) * 0.12, y0 + HS * 1.12);
      const rx = ppr * 0.3;
      c.scale(1, (HS * 1.14) / rx);
      const g2 = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      const kn = k * (p.wave === 'calm' ? 0.4 : 0.8);
      g2.addColorStop(0, rgba(p.glow, kn));
      g2.addColorStop(0.55, rgba(p.glow, kn * 0.6));
      g2.addColorStop(1, rgba(p.glow, 0));
      c.fillStyle = g2;
      c.fillRect(-rx, -rx, rx * 2, rx);
      c.restore();
      // and the bright place right under it, at the horizon
      c.save();
      c.translate(x0, y0);
      const r2 = ppr * 0.2;
      c.scale(1, (HS * 0.42) / r2);
      const g3 = c.createRadialGradient(0, 0, 0, 0, 0, r2);
      g3.addColorStop(0, rgba(p.glow, k));
      g3.addColorStop(0.4, rgba(p.glow, k * 0.4));
      g3.addColorStop(1, rgba(p.glow, 0));
      c.fillStyle = g3;
      c.fillRect(-r2, 0, r2 * 2, r2);
      c.restore();
    };
    if (road > 0.02) {
      ctx.globalCompositeOperation = 'screen';
      const R = HS * 0.95;
      const sg = ctx.createRadialGradient(bp.x, hz, 0, bp.x, hz, R);
      const k = Math.min(0.85, (body.isSun ? 0.5 : 0.16) * road);
      sg.addColorStop(0, rgba(p.glow, k));
      sg.addColorStop(0.35, rgba(p.glow, k * 0.35));
      sg.addColorStop(1, rgba(p.glow, 0));
      ctx.fillStyle = sg;
      ctx.fillRect(0, hz, W, HS);
      roadShape(ctx, bp.x, hz, Math.min(0.8, (body.isSun ? 0.5 : 0.2) * road));
      ctx.globalCompositeOperation = 'source-over';
    }
    // 波（高い太陽の細かい光も同じタイルに入れてある）
    const far = (gc) => 0.3 + 0.7 * smooth(0, HS * 0.12, gc);
    const spark = road > 0.02 || !body || !body.isSun ? 0 : Math.min(1, p.dayGlint) * body.show;
    const wave = seaTile(ctx, p.wave, [['dark', p.seaDark, p.waveDark], ['light', p.seaLight, p.waveLight], ['spark', p.glint, Math.round(spark * 10) / 10]]);
    seaRows(ctx, wave.pat, t, (gc) => far(gc) * (1 - p.haze01 * 0.35 * (1 - smooth(0, HS * 0.2, gc))), null);
    // 白波（風が強いときだけ、別に重ねる）
    if (p.whitecap > 0.01) {
      const foam = seaTile(ctx, 'normal', [[`foam${clamp(Math.round(Math.min(1, p.whitecap * 2) * 2), 0, 2)}`, mixHex(lit('#ffffff', p.light), '#8a98b0', p.night), 1]]);
      seaRows(ctx, foam.pat, t * 0.8, (gc) => Math.min(1, 0.4 + p.whitecap * 1.2) * (0.12 + 0.88 * smooth(HS * 0.03, HS * 0.28, gc)) * (1 - 0.6 * smooth(HS * 0.4, HS * 0.95, gc)), null);
    }
    // きらめき：太陽（月）の道。道の幅だけの別の面に描き、やわらかい形で切り抜いてから重ねる
    if (road > 0.02) {
      const glint = seaTile(ctx, 'normal', [['backs', p.glint, 1]]);
      const R = Math.ceil(ppr * 0.32 + Math.abs(bp.x - view.cx) * 0.13);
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
      seaRows(gx, glint.pat, t * 1.6, () => 1, () => [gx0, gx0 + R * 2]);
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
      ctx.globalAlpha = Math.min(1, (body.isSun ? 1.25 : 0.9) * road);
      ctx.drawImage(glintLayer, gx0, hz, R * 2, HS);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    // 霧：遠い海ほど白い空気にとける
    if (p.fog > 0) {
      const K = EYE * ppr;
      const fg = ctx.createLinearGradient(0, hz, 0, H);
      for (const gy of [0, 3, 8, 16, 30, 55, 100, 180, 320, HS]) {
        if (gy > HS) break;
        const d = K / Math.max(gy, 0.5);
        fg.addColorStop(clamp(gy / HS, 0, 1), rgba(p.fogC, clamp(1 - Math.exp(-d / (vis * 0.55)), 0, 0.985)));
      }
      ctx.fillStyle = fg;
      ctx.fillRect(0, hz - 1, W, HS + 1);
    }
    // 水平線：海と空の境をかすませる
    const hb = ctx.createLinearGradient(0, hz - 3 * u, 0, hz + HS * 0.05);
    hb.addColorStop(0, rgba(p.haze, 0));
    hb.addColorStop(0.2, rgba(p.haze, p.hzSoft * 0.8));
    hb.addColorStop(1, rgba(p.haze, 0));
    ctx.fillStyle = hb;
    ctx.fillRect(0, hz - 3 * u, W, HS * 0.05 + 3 * u);
    if (p.mist > 0.02) {
      const mb = ctx.createLinearGradient(0, hz - H * 0.035, 0, hz + HS * 0.07);
      mb.addColorStop(0, rgba(p.haze, 0));
      mb.addColorStop(0.4, rgba(p.haze, p.mist * 0.8));
      mb.addColorStop(1, rgba(p.haze, 0));
      ctx.fillStyle = mb;
      ctx.fillRect(0, hz - H * 0.035, W, HS * 0.07 + H * 0.035);
    }
  }

  // ---------------------------------------------------------------- what the lookout sees: birds, boils, tide lines, floats
  function drawCues(p, st, t, vis, body) {
    const { hz, u } = view;
    const b = { x: st.boat.x, y: st.boat.y, heading: hSm };
    const inView = (s, r) => s.x > -r && s.x < W + r && s.d < vis * 1.05;
    const white = mixHex(lit('#ffffff', p.light), '#9aa8c0', p.night * 0.8);
    const puffs = foamPuffsIn(white);
    const backlit = body && body.isSun && Math.abs(wrapPi(body.az - hSm)) < 0.7 && body.alt < 0.4 && body.show > 0.5;
    const airK = (d) => clamp(1 - Math.exp(-d / (p.visR * 0.8)), 0, 0.85); // far things fade into the air
    /** 海面のざわつき：泡のかたまりと、はねるしぶき。 */
    const boil = (s, R, n, id, spray) => {
      const rx = Math.max(R * s.scale, 7 * u);
      const ry = Math.max((rx * EYE) / Math.max(s.d, 30), 1.8 * u);
      const fade = 1 - airK(s.d);
      // the water is ruffled dark where the fish drive the bait up
      const dg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 1.2);
      dg.addColorStop(0, rgba(p.seaDark, (spray ? 0.5 : 0.3) * fade));
      dg.addColorStop(0.7, rgba(p.seaDark, (spray ? 0.25 : 0.14) * fade));
      dg.addColorStop(1, rgba(p.seaDark, 0));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(1, Math.max(0.08, (ry * 1.5) / rx));
      ctx.fillStyle = dg;
      ctx.fillRect(-rx * 1.2, -rx * 1.2, rx * 2.4, rx * 2.4);
      ctx.restore();
      for (let k = 0; k < n; k++) {
        const j = h2(id + k, 70);
        const on = Math.sin(t * (3 + j * 4) + j * 50);
        if (on < 0.05) continue;
        const x = s.x + (h2(id + k, 71) - 0.5) * 2 * rx;
        const y = s.y + (h2(id + k, 72) - 0.5) * 2 * ry;
        const w = (3 + j * 6) * u * clamp(rx / (20 * u), 0.7, 2.2);
        ctx.globalAlpha = (0.45 + 0.5 * on) * fade;
        ctx.drawImage(puffs[k % 3], x - w, y - w * 0.3, w * 2, w * 0.6);
        if (spray && k % 3 === 0) {
          // a splash thrown up
          const hgt = clamp(1.4 * s.scale, 3 * u, 18 * u) * (0.5 + on);
          ctx.globalAlpha = 0.8 * on * fade;
          ctx.drawImage(puffs[(k + 1) % 3], x - hgt * 0.35, y - hgt, hgt * 0.7, hgt);
        }
      }
      ctx.globalAlpha = 1;
    };
    (st.cues || []).forEach((c, ci) => {
      const id = ci * 97 + 11;
      if (c.kind === 'shiome' && c.a && c.b) {
        // 潮目：なめらかな帯と、泡やごみの寄った筋
        let prev = null;
        for (let k = 0; k <= 14; k++) {
          const s = seaPoint(view, b, lerp(c.a.x, c.b.x, k / 14), lerp(c.a.y, c.b.y, k / 14));
          if (prev && Math.abs(s.x - prev.x) < W * 0.5 && inView(s, 40 * u) && s.d > 25) {
            const wd = clamp(7 * s.scale, 1.4 * u, 14 * u);
            const fade = 1 - airK(s.d);
            ctx.lineCap = 'round';
            ctx.strokeStyle = rgba(p.seaLight, (0.12 + 0.2 * (c.strength || 0.5)) * fade);
            ctx.lineWidth = wd * 2.2;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();
            ctx.strokeStyle = rgba(white, (0.25 + 0.35 * (c.strength || 0.5)) * fade);
            ctx.lineWidth = Math.max(1, wd * 0.35);
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();
            for (let j = 0; j < 3; j++) {
              const f = h2(id + k * 7 + j, 44);
              ctx.fillStyle = rgba(lit('#4a4030', p.light), 0.5 * fade);
              ctx.fillRect(lerp(prev.x, s.x, f), lerp(prev.y, s.y, f) + (h2(id + k * 7 + j, 45) - 0.5) * wd, (2 + f * 4) * u, Math.max(1, 0.9 * u));
            }
          }
          prev = s;
        }
        return;
      }
      const s = seaPoint(view, b, c.x, c.y);
      if (!inView(s, 80 * u)) return;
      const str = c.strength == null ? 0.6 : c.strength;
      if (c.kind === 'nabura') {
        boil(s, 22, Math.round(12 + 16 * str), id, true);
        return;
      }
      if (c.kind !== 'birds') return;
      // 鳥山：海面のざわつきの上を鳥が回り、ときどき突っこむ
      boil(s, 18, 12, id, false);
      const n = Math.round(6 + 10 * str);
      const R = clamp(34 * s.scale, 9 * u, 70 * u);
      const top = Math.max(s.y - clamp(16 * s.scale, 10 * u, 60 * u), hz - 60 * u);
      const fade = 1 - airK(s.d) * 0.7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let k = 0; k < n; k++) {
        const j = h2(id + k, 73);
        const a = t * (0.35 + j * 0.4) * (k % 2 ? 1 : -1) + j * TAU;
        const x = s.x + Math.cos(a) * R * (0.25 + h2(id + k, 74) * 0.75);
        const dive = k % 5 === 0 ? Math.max(0, Math.sin(t * 0.9 + j * 9)) * (s.y - top) * 0.8 : 0;
        const y = top + Math.sin(a) * R * 0.3 - h2(id + k, 76) * R * 0.35 + dive;
        const w = clamp(1.6 * s.scale * (0.8 + j * 0.6), 3 * u, 9 * u);
        const flap = Math.sin(t * (7 + j * 4) + j * 20) * 0.55;
        const up = w * (0.2 + 0.4 * flap);
        const wing = (col, lw, k0, k1) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(x - w * k1, y - up * 0.2 * k1 - (k1 < 1 ? up * 0.5 : 0));
          ctx.quadraticCurveTo(x - w * 0.45, y - up - w * 0.12, x - w * k0, y);
          ctx.quadraticCurveTo(x + w * 0.45, y - up - w * 0.12, x + w * k1, y - up * 0.2 * k1 - (k1 < 1 ? up * 0.5 : 0));
          ctx.stroke();
        };
        if (backlit || p.night > 0.5) wing(rgba('#14161c', (p.night > 0.5 ? 0.5 : 0.85) * fade), Math.max(0.8, w * 0.2), 0, 1);
        else {
          wing(rgba(lit('#6a727c', p.light), 0.8 * fade), Math.max(0.8, w * 0.2), 0, 1); // grey wing tips
          wing(rgba(lit('#f8f9fa', p.light), 0.95 * fade), Math.max(0.8, w * 0.22), 0, 0.7); // white body and inner wings
        }
      }
    });
    // 延縄の浮き（ブイ）：オレンジの玉と旗竿
    (st.buoys || []).forEach((bu, i) => {
      const s = seaPoint(view, b, bu.x, bu.y);
      if (!inView(s, 30 * u) || s.d < 12) return;
      const hp = clamp(2.6 * s.scale, 8 * u, 70 * u);
      const bob = Math.sin(t * 1.6 + i * 2.1) * 1.2 * u;
      const lean = Math.sin(t * 1.1 + i) * 0.08;
      const tx = s.x + Math.sin(lean) * hp;
      const ty = s.y + bob - hp;
      const r = Math.max(1.8 * u, hp * 0.17);
      const fade = 1 - airK(s.d) * 0.8;
      ctx.globalAlpha = fade;
      // its reflection, broken by the ripples
      ctx.fillStyle = rgba(lit('#c8501e', p.light), 0.3);
      for (let k = 0; k < 3; k++) ctx.fillRect(s.x - r * (0.8 - k * 0.2) + Math.sin(t * 2 + k + i) * r * 0.3, s.y + bob + r * (0.5 + k * 0.7), r * (1.6 - k * 0.4), Math.max(1, r * 0.3));
      ctx.strokeStyle = lit('#2c2c30', p.light);
      ctx.lineWidth = Math.max(1 * u, hp * 0.035);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y + bob);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      const bg = ctx.createRadialGradient(s.x - r * 0.3, s.y + bob - r * 0.35, r * 0.1, s.x, s.y + bob, r);
      bg.addColorStop(0, lit('#ffb066', p.light));
      bg.addColorStop(1, mixHex(lit('#d8541c', p.light), lit('#d8541c', p.shade), 0.5));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(s.x, s.y + bob, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = lit('#d94b3d', p.light);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + hp * 0.32, ty + hp * 0.1 + Math.sin(t * 5 + i) * hp * 0.03);
      ctx.lineTo(tx, ty + hp * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  // ---------------------------------------------------------------- the wake, the lit patch of sea, the quay
  function drawWake(p, st, t, size) {
    const sp = Math.abs(st.boat.speed || 0);
    if (st.mode !== 'sea' || sp < 0.8) return;
    const { u, cx, cy } = view;
    const k = clamp(sp / 8, 0.15, 1);
    const y0 = cy + size.length * 0.5;
    const puffs = foamPuffsIn(mixHex(lit('#ffffff', p.light), '#8a98b4', p.night * 0.8));
    // the smooth, pale water the propeller leaves, widening astern
    const g = ctx.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, rgba(p.seaLight, 0.4 * k));
    g.addColorStop(1, rgba(p.seaLight, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - size.size * 0.3, y0 - 4 * u);
    ctx.lineTo(cx + size.size * 0.3, y0 - 4 * u);
    ctx.lineTo(cx + size.size * 0.3 + (H - y0) * 0.34, H);
    ctx.lineTo(cx - size.size * 0.3 - (H - y0) * 0.34, H);
    ctx.closePath();
    ctx.fill();
    // foam: churned in the middle, and the two arms of the wake
    for (let i = 0; i < 80; i++) {
      const f = h2(i, 90);
      const life = (((t * (0.45 + k * 0.9) + f * 7) % 1) + 1) % 1;
      const y = y0 + (life * 0.95 + 0.01) * (H - y0 + 30 * u);
      const spread = (y - y0) * 0.4 + size.size * 0.36;
      const mid = i % 3 === 0;
      const side = mid ? (h2(i, 91) - 0.5) * 1.3 : i % 2 ? 1 : -1;
      const x = cx + side * spread + (h2(i, 92) - 0.5) * 14 * u;
      const w = (14 + f * 30) * u * (0.6 + life * 1.4) * (mid ? 0.9 : 1) * (0.6 + 0.4 * k);
      ctx.globalAlpha = (mid ? 0.5 : 0.9) * (1 - life) * (1 - life * 0.5) * k;
      ctx.drawImage(puffs[i % 3], x - w, y - w * 0.28, w * 2, w * 0.56);
    }
    // the bow wave, thrown out to both sides
    for (const sgn of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const a = h2(j + (sgn > 0 ? 10 : 0), Math.floor(t * FPS));
        const w = (12 + a * 12) * u * (0.7 + 0.5 * k);
        ctx.globalAlpha = 0.85 * k * (1 - j / 9);
        ctx.drawImage(puffs[(j + (sgn > 0 ? 1 : 0)) % 3], cx + sgn * (size.size * 0.2 + j * size.size * 0.075) - w, cy - size.length * (0.46 - j * 0.13) - w * 0.3, w * 2, w * 0.6);
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawLampPatch(st, size) {
    if (!st.lightsOn || st.mode !== 'sea') return;
    const { cx, cy } = view;
    // メタハラは強く広く、海を青緑に光らせる（集魚灯の海の色）。LED は暖かい白で狭い
    const mh = st.lightsId === 'lights_mh1';
    const R = size.size * (mh ? 4.4 : 2.6);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    if (mh) {
      g.addColorStop(0, 'rgba(170,255,225,0.5)');
      g.addColorStop(0.3, 'rgba(90,220,190,0.24)');
      g.addColorStop(0.65, 'rgba(60,170,160,0.09)');
      g.addColorStop(1, 'rgba(60,170,160,0)');
    } else {
      g.addColorStop(0, 'rgba(255,232,170,0.34)');
      g.addColorStop(0.5, 'rgba(240,225,160,0.13)');
      g.addColorStop(1, 'rgba(240,225,160,0)');
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
  }
  /** 港：左に岸壁、沖に防波堤と赤い灯標。船は岸壁に着けている。 */
  function drawPort(p, st, t, S) {
    const { hz, u, cx, cy } = view;
    const L = (hex) => lit(hex, p.light);
    const Sh = (hex, k = 1) => mixHex(L(hex), lit(hex, p.shade), k);
    // breakwater out to the right, with its beacon
    const by = hz + 0.07 * H;
    const bx = cx + 0.2 * H;
    let g = ctx.createLinearGradient(0, by - 2 * u, 0, by + 15 * u);
    g.addColorStop(0, L('#b6b3a8'));
    g.addColorStop(0.25, Sh('#a09d92', 0.4));
    g.addColorStop(1, Sh('#77766e', 0.8));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(W + 10, by - 2 * u);
    ctx.lineTo(W + 10, by + 15 * u);
    ctx.lineTo(bx - 8 * u, by + 12 * u);
    ctx.closePath();
    ctx.fill();
    // 消波ブロックのでこぼこ
    for (let i = 0; i < 40; i++) {
      const x = bx + h2(i, 40) * (W - bx);
      ctx.fillStyle = i % 2 ? rgba(L('#d8d5ca'), 0.35) : rgba(lit('#2a2c34', p.shade), 0.3);
      ctx.fillRect(x, by + (4 + h2(i, 41) * 9) * u, (5 + h2(i, 42) * 9) * u, (2 + h2(i, 43) * 3) * u);
    }
    ctx.fillStyle = rgba(L('#ffffff'), 0.5 * (1 - p.night));
    ctx.fillRect(bx - 8 * u, by + 13.5 * u, W - bx + 18 * u, Math.max(1, 1.2 * u));
    g = ctx.createLinearGradient(bx + 4 * u, 0, bx + 18 * u, 0);
    g.addColorStop(0, L('#d2503a'));
    g.addColorStop(1, Sh('#a83828', 0.7));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx + 4 * u, by);
    ctx.lineTo(bx + 7 * u, by - 26 * u);
    ctx.lineTo(bx + 15 * u, by - 26 * u);
    ctx.lineTo(bx + 18 * u, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = L('#e8e4d8');
    ctx.fillRect(bx + 8 * u, by - 31 * u, 6 * u, 5 * u);
    if (p.night > 0.3 && (t * 0.33) % 1 < 0.5) {
      const gg = ctx.createRadialGradient(bx + 11 * u, by - 28 * u, 0, bx + 11 * u, by - 28 * u, 16 * u);
      gg.addColorStop(0, 'rgba(255,90,70,0.95)');
      gg.addColorStop(1, 'rgba(255,90,70,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gg;
      ctx.fillRect(bx - 7 * u, by - 46 * u, 36 * u, 36 * u);
      ctx.globalCompositeOperation = 'source-over';
    }
    // the quay along the boat's port side: its edge runs to the vanishing point
    const edge = (y) => cx - 0.66 * S * ((y - hz) / (cy - hz));
    const yTop = hz + 0.17 * H;
    const face = (y) => 0.05 * H * ((y - hz) / (cy - hz));
    // the wall's face down to the water, wet and dark at the foot
    g = ctx.createLinearGradient(edge(H) - 30 * u, 0, edge(H) + 10 * u, 0);
    g.addColorStop(0, Sh('#8f8a80', 0.5));
    g.addColorStop(1, Sh('#5e5a54', 0.9));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(edge(yTop), yTop);
    ctx.lineTo(edge(H + 40), H + 40);
    ctx.lineTo(edge(H + 40) + face(H + 40) * 0.5, H + 40 + face(H + 40));
    ctx.lineTo(edge(yTop) + face(yTop) * 0.5, yTop + face(yTop));
    ctx.closePath();
    ctx.fill();
    // the top of the quay: concrete, lighter where the sun reaches
    g = ctx.createLinearGradient(0, yTop, 0, H);
    g.addColorStop(0, mixHex(L('#c9c5b8'), p.air, 0.25));
    g.addColorStop(1, L('#bdb8aa'));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-10, yTop);
    ctx.lineTo(edge(yTop), yTop);
    ctx.lineTo(edge(H + 40), H + 40);
    ctx.lineTo(-10, H + 40);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    // the grain of the concrete: coarse near the eye, fine far off
    {
      const pat = ctx.createPattern(grain(), 'repeat');
      for (const [y0, y1, k] of [[yTop, lerp(yTop, H, 0.3), 1.2], [lerp(yTop, H, 0.3), lerp(yTop, H, 0.62), 2], [lerp(yTop, H, 0.62), H + 40, 3.2]]) {
        pat.setTransform(new globalThis.DOMMatrix([k * 2, 0, 0, k * 0.9, 0, y0]));
        ctx.fillStyle = pat;
        ctx.globalAlpha = 0.6;
        ctx.fillRect(-10, y0, W, y1 - y0 + 1);
      }
      ctx.globalAlpha = 1;
      // the far end stands in haze, the near end takes the light
      const gq = ctx.createLinearGradient(edge(H) - 0.5 * H, 0, edge(H), 0);
      gq.addColorStop(0, rgba(lit('#1c2233', p.shade), 0.14));
      gq.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gq;
      ctx.fillRect(-10, yTop, W, H);
    }
    // joints and stains of the concrete
    ctx.strokeStyle = rgba(lit('#4a463e', p.light), 0.35);
    ctx.lineWidth = Math.max(0.6, 1 * u);
    for (let i = 1; i < 7; i++) {
      const y = lerp(yTop, H, Math.pow(i / 7, 1.6));
      ctx.beginPath();
      ctx.moveTo(-10, y);
      ctx.lineTo(edge(y), y);
      ctx.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const y = yTop + Math.pow(h2(i, 51), 0.7) * (H - yTop);
      const k = (y - hz) / (cy - hz);
      ctx.fillStyle = i % 2 ? rgba(L('#f4f0e2'), 0.14) : rgba(lit('#3a362e', p.light), 0.1);
      ctx.beginPath();
      ctx.ellipse(h2(i, 50) * edge(y), y, (10 + h2(i, 52) * 26) * u * k, (1.5 + 2.5 * k) * u, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // the quay's edge: a pale kerb
    ctx.strokeStyle = L('#e0dccf');
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    ctx.moveTo(edge(yTop), yTop);
    ctx.lineTo(edge(H + 40), H + 40);
    ctx.stroke();
    // bollards and the lines to the boat
    for (const f of [0.34, 0.62, 0.95]) {
      const y = lerp(yTop, H, f);
      const k = (y - hz) / (cy - hz);
      const x = edge(y) - 16 * u * k;
      ctx.fillStyle = rgba(lit('#20222c', p.shade), 0.4);
      ctx.beginPath();
      ctx.ellipse(x - 5 * u * k, y, 9 * u * k, 3.2 * u * k, 0, 0, TAU);
      ctx.fill();
      const bg = ctx.createLinearGradient(x - 6 * u * k, 0, x + 6 * u * k, 0);
      bg.addColorStop(0, Sh('#2c2a28', 0.8));
      bg.addColorStop(0.6, L('#5a5650'));
      bg.addColorStop(1, Sh('#3a3836', 0.5));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x - 5 * u * k, y - 13 * u * k, 10 * u * k, 13 * u * k, 2 * u * k);
      ctx.fill();
      ctx.fillStyle = L('#6a665e');
      ctx.beginPath();
      ctx.ellipse(x, y - 13 * u * k, 7.5 * u * k, 3.4 * u * k, 0, 0, TAU);
      ctx.fill();
    }
    const rope = (f, bxr, byr) => {
      const y = lerp(yTop, H, f);
      const k = (y - hz) / (cy - hz);
      ctx.strokeStyle = L('#d8ccb0');
      ctx.lineWidth = 1.8 * u;
      ctx.beginPath();
      ctx.moveTo(edge(y) - 16 * u * k, y - 9 * u * k);
      ctx.quadraticCurveTo((edge(y) + bxr) / 2, Math.max(y, byr) + 12 * u, bxr, byr);
      ctx.stroke();
    };
    rope(0.34, cx - 0.3 * S, cy - 0.8 * S);
    rope(0.95, cx - 0.45 * S, cy + 0.72 * S);
    // fish crates on the quay
    for (let i = 0; i < 4; i++) {
      const y = lerp(yTop, H, 0.42 + i * 0.07);
      const k = (y - hz) / (cy - hz);
      const x = edge(y) - (70 + (i % 2) * 34) * u * k;
      const col = ['#3f7fb8', '#e6c878', '#3f7fb8', '#d9d4c4'][i];
      ctx.fillStyle = rgba(lit('#20222c', p.shade), 0.35);
      ctx.fillRect(x - 18 * u * k, y - 2 * u * k, 32 * u * k, 4 * u * k);
      ctx.fillStyle = Sh(col, 0.55);
      ctx.fillRect(x - 14 * u * k, y - 9 * u * k, 28 * u * k, 9 * u * k);
      ctx.fillStyle = L(col);
      ctx.fillRect(x - 14 * u * k, y - 13 * u * k, 28 * u * k, 4.5 * u * k);
    }
  }

  // ---------------------------------------------------------------- one frame
  function render(st) {
    if (!W || !H) resize();
    const t0 = performance.now();
    const rt = st.realTime || 0;
    const tw = Math.floor(rt * FPS) / FPS;
    const c = center ? { x: center.x * scale, y: center.y * scale } : null;
    view = viewOf(W, H, c);
    const h = st.boat.heading || 0;
    if (hSm == null || st.snapCamera || lastModel !== `${st.mode}:${st.boatModel}`) hSm = h;
    else hSm += wrapPi(h - hSm) * Math.min(1, (st.realDt || 0.016) * 5);
    lastModel = `${st.mode}:${st.boatModel}`;
    const gt = st.gameTime || 0;
    const vis = st.visibility == null ? 3000 : st.visibility;
    const p = paletteAt(paletteHour(gt, st.sun), { season: st.season, weather: st.weather, visibility: vis, wind: st.windSpeed, swell: st.swell, murk: st.murk });
    // a frame that would come out the same is not drawn again (the moving parts step 12 times a second)
    const sig = `${Math.floor(rt * FPS)}|${Math.round(hSm * view.ppr * 2)}|${W}x${H}|${Math.round(view.cx)},${Math.round(view.cy)}|${st.mode}|${(st.newLandings || []).length}`;
    if (sig === lastSig) {
      stats.skipped++;
      return;
    }
    lastSig = sig;
    const sea = st.mode === 'sea';
    refreshLand(st.boat.x, st.boat.y);
    // the sun, or else the moon: where it stands and how much of it shows through the weather
    const bodies = skyBodies(gt, st.sun);
    const raw = bodies.sun || bodies.moon;
    const body = raw ? { az: raw.az, alt: raw.alt, isSun: !!bodies.sun, show: p.sunShow * smooth(-0.06, 0.0, raw.alt + 0.03) } : null;
    const bp = body ? { x: bearingX(view, hSm, body.az), y: view.hz - body.alt * view.ppr } : { x: -1e6, y: -1e6 };

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // 波の向き：風下へ走る波を、船の向きから見た角度で傾ける。真横からの波でも傾きは 0.5 ラジアンまで
    // （遠くの海はどの向きの波も横の筋に見える。帯ごとに貼る作りでは、大きく回すと帯の境がずれる）
    {
      const th = hSm - (st.windDir == null ? 0.7 : st.windDir);
      const e = 0.5 * Math.sin(th);
      seaFrame.cs = Math.cos(e);
      seaFrame.sn = Math.sin(e);
      const lp = seaFrame.last;
      if (lp) {
        const dx = st.boat.x - lp.x;
        const dy = st.boat.y - lp.y;
        if (Math.abs(dx) + Math.abs(dy) < 120) {
          const ahead = dx * Math.sin(hSm) + dy * Math.cos(hSm);
          const right = dx * Math.cos(hSm) - dy * Math.sin(hSm);
          seaFrame.bx += ahead * seaFrame.sn + right * seaFrame.cs;
          seaFrame.by += ahead * seaFrame.cs - right * seaFrame.sn;
        }
      }
      seaFrame.last = { x: st.boat.x, y: st.boat.y };
    }
    drawSky(p, body, bp, st);
    const runs = landRuns(vis);
    drawSea(p, st, runs, body, bp, tw, vis);
    drawLand(p, runs, body, vis);
    drawLandmarks(p, st, vis, body);
    drawShoreLights(p, st, tw, vis);
    if (sea) drawCues(p, st, tw, vis, body);
    const dims = boat.dims(st.boatModel, H);
    if (!sea) drawPort(p, st, tw, dims.size);
    drawWake(p, st, tw, dims);
    drawLampPatch(st, dims);
    boat.draw(ctx, view, p, st, { rt, tw, amp: p.amp, yaw: wrapPi(h - hSm), moored: !sea, body, sunRel: body ? wrapPi(body.az - hSm) : 0 });
    // 霧：近くの物（自分の船）にも白い空気がかかる
    if (p.fog > 0) {
      ctx.fillStyle = rgba(p.fogC, clamp((1 - Math.exp(-40 / (vis * 0.55))) * 0.9, 0, 0.6));
      ctx.fillRect(0, 0, W, H);
    }
    stats.drawn++;
    stats.ms = performance.now() - t0;
  }

  resize();
  return {
    kind: '2d',
    render,
    resize,
    setCenter(c) {
      const next = c && Number.isFinite(c.x) && Number.isFinite(c.y) ? { x: c.x, y: c.y } : null;
      if ((next && center && next.x === center.x && next.y === center.y) || (!next && !center)) return;
      center = next;
      lastSig = '';
    },
    /** Where the boat's point is drawn, in CSS pixels of the canvas. */
    boatScreen() {
      return { x: view.cx / scale, y: view.cy / scale };
    },
    info() {
      const s = sky.info();
      return { kind: '2d', calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0, pixelRatio: scale, width: W, height: H, drawn: stats.drawn, skipped: stats.skipped, ms: stats.ms, skyLeft: s.left };
    },
    setPixelRatio(r) {
      ratio = r;
      resize();
    },
    walkTo: () => false,
    stationNames: () => [],
  };
}
