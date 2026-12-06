// 景色（2.5D）を描く本体（PLAN_R17）。Canvas 2D だけ、絵の素材なし。画風 24：ポスターカラーの面の上に、ペンの輪郭と波の線。
// 船首の向きを中心にした横長の景色：空・雲・太陽と月・陸（海図と同じ場所）・海・鳥山などを、方位と距離で並べる。
// scene3d.js と同じ形の createScene(canvas) を返す（render / resize / setCenter / boatScreen / info / setPixelRatio）。
// 乱数はハッシュだけ（シミュレーションの乱数は使わない）。動く部分は 1 秒 8 コマで、変わらないコマは描き直さない。
import { TAU, EYE, h1, h2, lerp, clamp, wrapPi, mix, mixHex, rgba, paletteHour, paletteAt, skyBodies, viewOf, bearingX, seaPoint, LAND_IDS, landProfile, landStale, LANDMARKS } from './scenery.js';
import { createBoat } from './boat2d.js';

export { paletteHour };

const MAX_PIXELS = 1.7e6; // the picture is drawn no larger than this and stretched
const BANDS = 15;
const GRID = 8; // the sea's marks sit on a grid of bearings this many units (of height/540) apart

function dab(ctx, x, y, len, wid, ang, col) {
  ctx.strokeStyle = col;
  ctx.lineWidth = wid;
  ctx.lineCap = 'round';
  const c = (Math.cos(ang) * len) / 2;
  const s = (Math.sin(ang) * len) / 2;
  ctx.beginPath();
  ctx.moveTo(x - c, y - s);
  ctx.lineTo(x + c, y + s);
  ctx.stroke();
}
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const boat = createBoat();
  let ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
  let scale = 1; // canvas pixels per CSS pixel
  let W = 0;
  let H = 0;
  let center = null; // CSS pixels
  let view = viewOf(1, 1, null);
  let hSm = null; // the heading the view follows
  let hAcc = 0; // the same, never wrapped (so the sea's marks do not jump at north)
  let trav = 0; // metres run ahead, for the sea streaming past
  let lastBoat = null;
  let lastTw = 0;
  let lastSig = '';
  let lastModel = '';
  const drift = new Map(); // band identity -> sideways drift (px)
  const land = new Map(); // id -> { prof, bx, by }
  let landTurn = 0;
  let tiles = null;
  const clouds = new Map(); // key -> sprite
  const cloudLast = new Map(); // cloud index -> sprite last drawn
  let grainPat = null;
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

  // ---------------------------------------------------------------- the still textures: brush marks of the sky and of the sea
  function makeTiles() {
    const { hz, ppr, u } = view;
    const TW = Math.round((TAU * ppr) / 4);
    const key = `${TW}:${Math.round(hz)}:${H}`;
    if (tiles && tiles.key === key) return tiles;
    const sky = makeCanvas(TW, hz);
    const sea = makeCanvas(TW, H - hz);
    const n = TW / (1.778 * H);
    let x = sky.getContext('2d');
    for (let i = 0; i < 520 * n; i++) {
      const j = h2(i, 3);
      const col = j < 0.5 ? `rgba(255,255,255,${(0.5 * (0.05 + j * 0.16)).toFixed(3)})` : `rgba(20,40,90,${(0.72 * (j - 0.5) * 0.3).toFixed(3)})`;
      const px = h2(i, 1) * TW;
      const len = (50 + h2(i, 4) * 170) * u;
      for (const dx of [0, -TW, TW]) {
        if (px + dx < -len || px + dx > TW + len) continue;
        dab(x, px + dx, h2(i, 2) * hz, len, (5 + h2(i, 5) * 11) * u, (h2(i, 6) - 0.5) * 0.12, col);
      }
    }
    x = sea.getContext('2d');
    const sh = H - hz;
    for (let i = 0; i < 620 * n; i++) {
      const q = Math.pow(h2(i, 81), 1.4);
      const j = h2(i, 83);
      const col = j < 0.5 ? `rgba(255,255,255,${(0.5 * (0.06 + j * 0.2)).toFixed(3)})` : `rgba(10,14,30,${(0.4 * (j - 0.5) * 0.4).toFixed(3)})`;
      const px = h2(i, 80) * TW;
      const len = (30 + 150 * q + h2(i, 84) * 60) * u;
      for (const dx of [0, -TW, TW]) {
        if (px + dx < -len || px + dx > TW + len) continue;
        dab(x, px + dx, sh * q, len, (2.5 + 9 * q) * u, (h2(i, 85) - 0.5) * 0.06, col);
      }
    }
    tiles = { key, TW, sky, sea };
    return tiles;
  }
  function drawTile(tile, y, alpha) {
    const TW = tiles.TW;
    let x0 = (view.cx - hSm * view.ppr) % TW;
    if (x0 > 0) x0 -= TW;
    ctx.globalAlpha = alpha;
    for (let x = x0; x < W; x += TW) ctx.drawImage(tile, Math.round(x), y);
    ctx.globalAlpha = 1;
  }
  function grain() {
    if (grainPat) return grainPat;
    const c = makeCanvas(256, 256);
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
    grainPat = ctx.createPattern(c, 'repeat');
    return grainPat;
  }

  // ---------------------------------------------------------------- sky: stars, sun and moon, clouds
  function drawStars(p) {
    if (p.night < 0.05) return;
    const { hz, u } = view;
    const tick = Math.floor(lastTw * 2);
    for (let i = 0; i < 260; i++) {
      const x = bearingX(view, hSm, h2(i, 5) * TAU);
      if (x < -4 || x > W + 4) continue;
      const y = Math.pow(h2(i, 6), 1.3) * hz * 0.92;
      const tw = 0.6 + 0.4 * h2(i, tick);
      ctx.fillStyle = `rgba(255,250,235,${(p.night * (0.35 + 0.6 * h2(i, 7)) * tw * (1 - p.overcast * 0.9) * (1 - p.fog)).toFixed(3)})`;
      const r = (0.6 + h2(i, 8) * 1.1) * u;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }
  /** The sun or the moon, if it stands in the picture. Returns its x (for the road of light) or null. */
  function drawBody(p, body, moon) {
    if (!body) return null;
    const { hz, u } = view;
    const x = bearingX(view, hSm, body.az);
    const y = hz - body.alt * view.ppr;
    const br = 0.036 * H;
    const show = (1 - p.overcast * 0.85) * (1 - p.fog);
    if (x < -br * 5 || x > W + br * 5 || y < -br * 5 || show < 0.05) return null;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, hz);
    ctx.clip();
    for (let i = 0; i < 40; i++) {
      const a = h2(i, 20) * TAU;
      const d = br * (1 + h2(i, 21) * 3.4);
      dab(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, (20 + h2(i, 22) * 40) * u, (5 + h2(i, 23) * 8) * u, (h2(i, 24) - 0.5) * 0.2, rgba(p.body, 0.16 * (1 - d / (br * 4.6)) * show));
    }
    const g = ctx.createRadialGradient(x, y, br * 0.7, x, y, br * 1.15);
    g.addColorStop(0, rgba(p.body, show));
    g.addColorStop(1, rgba(p.body, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - br * 1.2, y - br * 1.2, br * 2.4, br * 2.4);
    ctx.strokeStyle = rgba(p.line, 0.85 * show);
    ctx.lineWidth = 1.3 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, 0.038 * H, 0.3, TAU - 0.5);
    ctx.stroke();
    ctx.restore();
    const low = clamp(1 - body.alt / 0.45, 0, 1);
    return low > 0.02 && body.alt > -0.03 ? { x, k: low * show * (moon ? 0.8 : 1) } : null;
  }
  function cloudList(overcast) {
    const out = [];
    const n = overcast ? 14 : 9;
    for (let i = 0; i < n; i++) {
      const s = overcast ? 300 + i : i;
      out.push({
        i: s,
        az: ((i + h2(s, 90) * 0.6) * TAU) / n,
        cw: overcast ? 0.16 + h2(s, 91) * 0.12 : i % 3 === 0 ? 0.15 + h2(s, 91) * 0.05 : 0.06 + h2(s, 91) * 0.06,
        ch: overcast ? 0.26 + h2(s, 92) * 0.2 : i % 3 === 0 ? 0.45 + h2(s, 92) * 0.17 : 0.18 + h2(s, 92) * 0.12,
        base: overcast && i % 2 ? 0.56 : 0.9 + h2(s, 93) * 0.05,
      });
    }
    return out;
  }
  function cloudSprite(c, p) {
    const { u } = view;
    const WR = 1.778 * H;
    const CH = 0.37 * H;
    const pad = 62 * u;
    const w = c.cw * WR * 2 + pad * 2;
    const h = c.ch * CH + pad * 2;
    const sp = makeCanvas(w, h);
    const x = sp.getContext('2d');
    const by = h - 2;
    const cx = w / 2;
    const blobs = [];
    for (let b = 0; b < 46; b++) {
      const fx = h2(c.i * 13 + b, 50) - 0.5;
      const up = Math.pow(h2(c.i * 13 + b, 51), 0.9) * (1 - Math.abs(fx) * 1.5);
      blobs.push({ x: cx + fx * c.cw * WR * 2, y: by - Math.max(0, up) * c.ch * CH, r: (16 + h2(c.i * 13 + b, 52) * 30) * u * (0.7 + c.cw * 2.2) });
    }
    const top = by - c.ch * CH;
    const dabs = [];
    blobs.forEach((b, bi) => {
      for (let k = 0; k < 7; k++) {
        const a = h2(bi * 17 + k, 60 + c.i) * TAU;
        const d = b.r * h2(bi * 17 + k, 61 + c.i) * 0.9;
        const y = Math.min(by, b.y + Math.sin(a) * d * 0.8);
        dabs.push({ x: b.x + Math.cos(a) * d, y, len: b.r * (0.7 + h2(bi * 17 + k, 62) * 0.8), wid: b.r * (0.32 + h2(bi * 17 + k, 63) * 0.3), ang: (h2(bi * 17 + k, 64) - 0.5) * 0.5, lit: clamp((by - y) / Math.max(1, by - top) + (h2(bi * 17 + k, 65) - 0.5) * 0.3, 0, 1) });
      }
    });
    dabs.sort((a, b2) => a.lit - b2.lit);
    for (const d of dabs) dab(x, d.x, d.y, d.len, d.wid, d.ang, d.lit > 0.86 ? rgba(p.cloudHi, 0.9) : mix(p.cloudSh, p.cloud, clamp(d.lit * 1.7, 0, 1), 0.9));
    // the pen: the rim between the shape and the same shape a little larger, with the pen lifted here and there
    const ring = makeCanvas(w, h);
    const r = ring.getContext('2d');
    r.fillStyle = rgba(p.line, 0.85);
    for (const b of blobs) {
      r.beginPath();
      r.arc(b.x, b.y, b.r + 1.5 * u, 0, TAU);
      r.fill();
    }
    r.globalCompositeOperation = 'destination-out';
    r.fillStyle = '#000000';
    for (const b of blobs) {
      r.beginPath();
      r.arc(b.x, b.y, b.r, 0, TAU);
      r.fill();
    }
    for (let k = 0; k < 7; k++) r.fillRect(cx + (h2(c.i * 5 + k, 33) - 0.5) * c.cw * WR * 2.4, 0, 12 * u, h);
    r.fillRect(0, by, w, h);
    x.drawImage(ring, 0, 0);
    x.globalCompositeOperation = 'destination-out';
    x.fillRect(0, by, w, h);
    return { canvas: sp, w, h };
  }
  function drawClouds(p, st) {
    const { hz } = view;
    const overcast = p.overcast > 0;
    const list = cloudList(overcast);
    const driftAz = (st.gameTime || 0) * 3e-6;
    let budget = 1;
    ctx.globalAlpha = 1 - p.fog;
    for (const c of list) {
      const x = bearingX(view, hSm, c.az + driftAz);
      const halfW = c.cw * 1.778 * H + 62 * view.u;
      if (x < -halfW || x > W + halfW) continue;
      const key = `${c.i}:${p.id}:${H}`;
      let sp = clouds.get(key);
      if (!sp) {
        const old = cloudLast.get(c.i);
        if (budget > 0 || !old || old.h !== Math.ceil(c.ch * 0.37 * H + 124 * view.u)) {
          if (old) budget--;
          if (clouds.size > 40) clouds.clear();
          sp = cloudSprite(c, p);
          sp.h = sp.canvas.height;
          clouds.set(key, sp);
        } else sp = old;
      }
      cloudLast.set(c.i, sp);
      ctx.drawImage(sp.canvas, Math.round(x - sp.w / 2), Math.round(c.base * hz - (sp.canvas.height - 2)));
    }
    ctx.globalAlpha = 1;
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
  function drawLand(p, st) {
    const { hz, ppr, u } = view;
    const vis = st.visibility == null ? 3000 : st.visibility;
    const foggy = vis < 2500;
    const list = [];
    for (const e of land.values()) if (e.prof && Number.isFinite(e.prof.near)) list.push(e.prof);
    list.sort((a, b) => b.near - a.near);
    const tone = (d) => mixHex(mixHex(p.islNear, p.islFar, smooth(d, 600, 9000)), p.low, clamp(d / 40000, 0, 0.55));
    for (const f of list) {
      const seed = f.id.length * 7 + f.id.charCodeAt(0);
      // runs of neighbouring bearings that meet this land and lie in the picture
      let run = [];
      const runs = [];
      let px = null;
      for (let i = 0; i < f.n; i++) {
        const az = f.a0 + f.da * i;
        const x = bearingX(view, hSm, az);
        const ok = f.shore[i] > 0 && x > -80 * u && x < W + 80 * u && (px == null || Math.abs(x - px) < f.da * ppr * 6);
        if (ok) run.push({ x, top: hz - f.top[i] * ppr, bot: hz + (ppr * EYE) / f.shore[i], d: f.shore[i], key: Math.round(az / f.da) });
        else if (run.length) {
          runs.push(run);
          run = [];
        }
        px = f.shore[i] > 0 ? x : null;
      }
      if (run.length) runs.push(run);
      for (const r of runs) {
        if (r.length < 2) continue;
        const near = r.reduce((m, q) => Math.min(m, q.d), Infinity);
        const alpha = foggy ? clamp((vis * 1.3 - near) / (vis * 0.6), 0, 1) : 1;
        if (alpha <= 0.02) continue;
        ctx.globalAlpha = alpha;
        const shape = () => {
          ctx.beginPath();
          ctx.moveTo(r[0].x, r[0].bot);
          for (const q of r) ctx.lineTo(q.x, q.top);
          for (let i = r.length - 1; i >= 0; i--) ctx.lineTo(r[i].x, r[i].bot + 1);
          ctx.closePath();
        };
        const x0 = r[0].x;
        const x1 = r[r.length - 1].x;
        const g = ctx.createLinearGradient(x0, 0, x1 === x0 ? x0 + 1 : x1, 0);
        const stops = Math.min(8, r.length - 1);
        for (let k = 0; k <= stops; k++) g.addColorStop(k / stops, tone(r[Math.round((k / stops) * (r.length - 1))].d));
        shape();
        ctx.fillStyle = g;
        ctx.fill();
        // paint marks inside: light on the upper left, shade elsewhere
        ctx.save();
        shape();
        ctx.clip();
        for (const q of r) {
          const th = q.bot - q.top;
          if (th < 3 * u) continue;
          const col = tone(q.d);
          const n = Math.min(4, Math.ceil(th / (40 * u)));
          for (let k = 0; k < n; k++) {
            if (h2(q.key * 5 + k, 70 + seed) > 0.75) continue;
            const fx = h2(q.key * 5 + k, 71 + seed);
            const fy = h2(q.key * 5 + k, 72 + seed);
            const light = fy < 0.55 && fx < 0.6;
            dab(ctx, q.x + (fx - 0.5) * 6 * u, q.top + fy * th, Math.min((10 + h2(q.key + k, 73) * 22) * u, th * 2.2 + 4 * u), Math.min((3 + h2(q.key + k, 74) * 5) * u, th * 0.5 + 1), -0.5 + h2(q.key + k, 75) * 0.5, light ? mix(col, '#fff4d0', q.d > 5000 ? 0.2 : 0.3, 0.7) : mix(col, p.line, 0.25, 0.5));
          }
        }
        ctx.restore();
        // the pen: the skyline, a few hatches on near slopes, and the wash at the foot of a near shore
        ctx.strokeStyle = rgba(p.line, 0.85);
        ctx.lineWidth = (near > 6000 ? 1 : 1.4) * u;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r[0].x, r[0].bot);
        for (const q of r) ctx.lineTo(q.x, q.top);
        ctx.lineTo(r[r.length - 1].x, r[r.length - 1].bot);
        ctx.stroke();
        for (const q of r) {
          const th = q.bot - q.top;
          if (q.d < 5000 && th > 8 * u && h2(q.key, 34 + seed) < 0.12) dab(ctx, q.x, q.top + (0.15 + h2(q.key, 35) * 0.5) * th, 9 * u, 1 * u, -1.1, rgba(p.line, 0.5));
          if (q.d < 3000 && h2(q.key, 36 + seed) < 0.3) dab(ctx, q.x, q.bot + 1 * u, (6 + h2(q.key, 37) * 10) * u, 1.6 * u, 0, rgba(p.crest, 0.7));
        }
        ctx.globalAlpha = 1;
      }
      if (f.id === 'coast') drawLandmarks(p, st, vis, foggy);
    }
  }
  function drawLandmarks(p, st, vis, foggy) {
    const { u } = view;
    const b = { x: st.boat.x, y: st.boat.y, heading: hSm };
    const rt = st.realTime || 0;
    const tint = (hex) => mixHex(mixHex(hex, p.tint, p.tintA), '#000010', p.dark);
    for (const m of LANDMARKS) {
      const s = seaPoint(view, b, m.x, m.y);
      if (s.x < -60 * u || s.x > W + 60 * u) continue;
      if (foggy && s.d > vis) continue;
      if (m.kind === 'lighthouse') {
        if (s.d > 16000) continue;
        const hp = Math.max(m.h * s.scale, 7 * u);
        const wp = Math.max(hp * 0.16, 1.6 * u);
        ctx.beginPath();
        ctx.moveTo(s.x - wp, s.y);
        ctx.lineTo(s.x - wp * 0.6, s.y - hp);
        ctx.lineTo(s.x + wp * 0.6, s.y - hp);
        ctx.lineTo(s.x + wp, s.y);
        ctx.closePath();
        ctx.fillStyle = tint('#f4f1e6');
        ctx.fill();
        ctx.strokeStyle = rgba(p.line, 0.85);
        ctx.lineWidth = 1 * u;
        ctx.stroke();
        ctx.fillStyle = tint('#c8472f');
        ctx.fillRect(s.x - wp * 0.7, s.y - hp - wp * 0.9, wp * 1.4, wp * 0.9);
        if (p.night > 0.3 && (rt * 0.25) % 1 < 0.4) {
          const R = 16 * u;
          const g = ctx.createRadialGradient(s.x, s.y - hp, 0, s.x, s.y - hp, R);
          g.addColorStop(0, `rgba(255,246,200,${0.95 * p.night})`);
          g.addColorStop(0.25, `rgba(255,236,170,${0.4 * p.night})`);
          g.addColorStop(1, 'rgba(255,236,170,0)');
          ctx.fillStyle = g;
          ctx.fillRect(s.x - R, s.y - hp - R, R * 2, R * 2);
        }
        continue;
      }
      if (s.d > 3500) continue;
      const hp = m.h * s.scale;
      const wp = (m.w || 10) * s.scale;
      if (hp < 2.5 && m.kind !== 'pier') continue;
      if (m.kind === 'pier') {
        ctx.fillStyle = tint('#b9b4a8');
        ctx.fillRect(s.x - wp * 0.25, s.y - Math.max(1.5, hp), wp * 0.5, Math.max(1.5, hp));
        continue;
      }
      ctx.fillStyle = tint(m.kind === 'market' ? '#d9d4c4' : ['#e8e0d0', '#c9b9a0', '#f0f0ea', '#b8c4c8'][m.tone || 0]);
      ctx.fillRect(s.x - wp / 2, s.y - hp, wp, hp);
      ctx.fillStyle = tint(m.kind === 'market' ? '#5f7f8f' : '#6a4a3a');
      ctx.beginPath();
      ctx.moveTo(s.x - wp * 0.56, s.y - hp);
      ctx.lineTo(s.x, s.y - hp * 1.4);
      ctx.lineTo(s.x + wp * 0.56, s.y - hp);
      ctx.closePath();
      ctx.fill();
      if (hp > 7) {
        ctx.strokeStyle = rgba(p.line, 0.8);
        ctx.lineWidth = 1 * u;
        ctx.strokeRect(s.x - wp / 2, s.y - hp, wp, hp);
      }
    }
  }

  // ---------------------------------------------------------------- the moving sea
  function seaBands(tw, amp) {
    const { hz, u } = view;
    const phase = trav / 14;
    const fl = Math.floor(phase);
    const fr = phase - fl;
    const dtw = clamp(tw - lastTw, 0, 0.5);
    const out = [];
    const live = new Set();
    for (let k = 0; k < BANDS; k++) {
      const s = k + fr;
      const K = k - fl;
      const q = s / BANDS;
      const dir = (K & 1) === 1 ? 1 : -0.7;
      live.add(K);
      drift.set(K, (drift.get(K) || h1(K) * 500) + dtw * (6 + 34 * q) * u * dir);
      if (s < 0.6) continue;
      out.push({ k, K, s, q, y: hz + (H - hz) * Math.pow(q, 1.75), yNext: hz + (H - hz) * Math.pow(Math.min(1, (s + 1) / BANDS), 1.75), L: (38 + 190 * q) * u, amp: (0.6 + 7.5 * q * q) * u * amp, dir, fade: clamp((s - 0.6) / 0.9, 0, 1), drift: drift.get(K) });
    }
    for (const K of drift.keys()) if (!live.has(K)) drift.delete(K);
    return out;
  }
  /** Marks of one band: fn(x, y, seed, m) for those on the screen. A mark keeps its bearing and its seed as the band comes nearer. */
  function ride(b, tw, spacing, salt, fn) {
    const g = GRID * view.u;
    const prob = g / (b.L * spacing);
    const off = view.cx - hAcc * view.ppr - b.drift;
    const m0 = Math.floor((-b.L - off) / g);
    const m1 = Math.ceil((W + b.L - off) / g);
    for (let m = m0; m <= m1; m++) {
      if (h2(b.K * 131 + salt, m) >= prob) continue;
      const seed = h2(b.K * 131 + salt + 2, m);
      const x = off + (m + h2(b.K * 131 + salt + 4, m) - 0.5) * g;
      fn(x, b.y + b.amp * Math.sin(tw * 1.2 * b.dir + m * 0.7 + b.K * 1.3), seed, m);
    }
  }
  function drawSea(p, st, tw, amp, road) {
    const { u } = view;
    const wind = st.windSpeed == null ? 3 : st.windSpeed;
    const white = 0.8 - 0.28 * clamp((wind - 4) / 6, 0, 1); // more white horses as it blows
    const bands = seaBands(tw, amp);
    ctx.lineCap = 'round';
    for (const b of bands) {
      const q = b.q;
      const base = mixHex(p.seaFar, p.seaNear, q);
      ctx.globalAlpha = b.fade;
      // the paint: dark and light strokes, white on the crests
      ride(b, tw, 0.42, 7, (x, y, s, m) => {
        const len = b.L * (0.22 + s * 0.3);
        const col = s < 0.42 ? mix(base, p.line, 0.2 + s * 0.3, 0.55) : s < white ? mix(base, '#ffffff', 0.1 + s * 0.16, 0.55) : rgba(p.crest, 0.8);
        dab(ctx, x, y + (s - 0.5) * 4 * u, len, (1.6 + 6.5 * q) * u * (s >= white ? 0.7 : 1), (h2(m, b.K) - 0.5) * 0.1, col);
      });
      // the pen: pale washes, and the arc of each wavelet
      ride(b, tw, 0.8, 17, (x, y, s) => {
        const len = b.L * (0.16 + s * 0.2);
        if (s < 0.35) {
          dab(ctx, x, y, len * 2.4, (5 + 12 * q) * u, 0, rgba(s < 0.18 ? '#ffffff' : p.seaNear, 0.12));
          return;
        }
        ctx.strokeStyle = rgba(p.line, 0.35 + 0.4 * q);
        ctx.lineWidth = (0.9 + 1.1 * q) * u;
        ctx.beginPath();
        ctx.moveTo(x - len, y + 2 * u);
        ctx.quadraticCurveTo(x - len * 0.2, y - (3 + 5 * q) * u * Math.max(0.7, amp), x + len, y + 2 * u);
        ctx.stroke();
        if (s > white) dab(ctx, x, y - 1 * u, len, (2 + 3 * q) * u, 0, rgba('#ffffff', lerp(0.8, 0.35, p.night)));
      });
      // the road of light under a low sun or moon
      if (road && p.pathA > 0.02) {
        const k = road.k * p.pathA;
        const half = (10 + 150 * q * q) * u * 1.25;
        for (let j = 0; j < 3 + ((q * 7) | 0); j++) {
          const s = h2(b.k * 33 + j, 61);
          const wob = 0.5 + 0.5 * Math.sin(tw * (1 + s * 2) + s * 60);
          const off = (h2(b.k * 33 + j, 62) - 0.5) * 2;
          dab(ctx, road.x + off * Math.abs(off) * half, b.y + h2(b.k * 33 + j, 63) * (b.yNext - b.y), (8 + 30 * q) * u, (1.6 + 3.4 * q) * u, 0, rgba(p.path, (0.3 + 0.55 * wob) * k));
        }
        for (let j = 0; j < 2 + ((q * 4) | 0); j++) {
          const s = h2(b.k * 31 + j, 60);
          const wob = Math.sin(tw * (0.8 + s) * 2 + s * 30);
          dab(ctx, road.x + (s - 0.5) * half * 1.4 + wob * 6 * u, b.y + j * 4 * u, half * (0.3 + s * 0.5), (2.5 + 4 * q) * u, 0, rgba(p.path, 0.5 * k));
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- what the lookout sees: birds, boils, tide lines, floats
  function drawCues(p, st, tw) {
    const { hz, u } = view;
    const vis = st.visibility == null ? 3000 : st.visibility;
    const b = { x: st.boat.x, y: st.boat.y, heading: hSm };
    const inView = (s, r) => s.x > -r && s.x < W + r && s.d < vis * 1.05;
    const boil = (s, R, n, id, spray) => {
      const rx = Math.max(R * s.scale, 7 * u);
      const ry = Math.max((rx * EYE) / Math.max(s.d, 30), 1.6 * u);
      if (spray) {
        // the water is ruffled dark where the fish drive the bait up
        ctx.fillStyle = rgba(p.line, 0.2);
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rx * 1.15, ry * 1.5 + 1 * u, 0, 0, TAU);
        ctx.fill();
      }
      for (let k = 0; k < n; k++) {
        const j = h2(id + k, 70);
        const on = Math.sin(tw * (3 + j * 4) + j * 50);
        if (on < 0.1) continue;
        const x = s.x + (h2(id + k, 71) - 0.5) * 2 * rx;
        const y = s.y + (h2(id + k, 72) - 0.5) * 2 * ry;
        dab(ctx, x, y, (3 + j * 6) * u * clamp(rx / (20 * u), 0.7, 2), 1.5 * u, 0, rgba(p.crest, 0.5 + 0.4 * on));
        if (spray && k % 3 === 0) {
          // a splash thrown up
          const hgt = clamp(1.4 * s.scale, 3 * u, 16 * u) * (0.5 + on);
          ctx.strokeStyle = rgba(p.crest, 0.9);
          ctx.lineWidth = 1.3 * u;
          ctx.beginPath();
          ctx.moveTo(x - hgt * 0.35, y - hgt * 0.7);
          ctx.lineTo(x, y);
          ctx.lineTo(x + hgt * 0.3, y - hgt);
          ctx.stroke();
        }
      }
    };
    (st.cues || []).forEach((c, ci) => {
      const id = ci * 97 + 11;
      if (c.kind === 'shiome' && c.a && c.b) {
        // 潮目：泡とごみの寄った筋
        let prev = null;
        for (let k = 0; k <= 14; k++) {
          const s = seaPoint(view, b, lerp(c.a.x, c.b.x, k / 14), lerp(c.a.y, c.b.y, k / 14));
          if (prev && Math.abs(s.x - prev.x) < W * 0.5 && inView(s, 40 * u) && s.d > 25) {
            const wd = clamp(6 * s.scale, 1.2 * u, 12 * u);
            ctx.lineCap = 'round';
            ctx.strokeStyle = rgba(p.crest, 0.2 + 0.35 * (c.strength || 0.5));
            ctx.lineWidth = wd;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();
            for (let j = 0; j < 3; j++) {
              const f = h2(id + k * 7 + j, 44);
              dab(ctx, lerp(prev.x, s.x, f), lerp(prev.y, s.y, f) + (h2(id + k * 7 + j, 45) - 0.5) * wd, (4 + f * 6) * u, 1 * u, 0, rgba(p.line, 0.45));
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
      // 鳥山：海面のざわつきの上を鳥が回る
      boil(s, 18, 12, id, false);
      const n = Math.round(6 + 10 * str);
      const R = clamp(34 * s.scale, 9 * u, 70 * u);
      const top = Math.max(s.y - clamp(16 * s.scale, 10 * u, 60 * u), hz - 60 * u);
      const dark = p.night > 0.5 ? 0.5 : 0.92;
      for (let k = 0; k < n; k++) {
        const j = h2(id + k, 73);
        const a = tw * (0.35 + j * 0.4) * (k % 2 ? 1 : -1) + j * TAU;
        const x = s.x + Math.cos(a) * R * (0.25 + h2(id + k, 74) * 0.75);
        const dive = k % 5 === 0 ? Math.max(0, Math.sin(tw * 0.9 + j * 9)) * (s.y - top) * 0.8 : 0;
        const y = top + Math.sin(a) * R * 0.3 - h2(id + k, 76) * R * 0.35 + dive;
        const w = clamp(1.6 * s.scale * (0.8 + j * 0.6), 3 * u, 9 * u);
        const flap = Math.sin(tw * (7 + j * 4) + j * 20) * 0.55;
        ctx.strokeStyle = rgba(p.line, dark);
        ctx.lineWidth = 1.6 * u;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x - w, y - w * flap);
        ctx.quadraticCurveTo(x - w * 0.45, y - w * (0.35 + flap * 0.4), x, y);
        ctx.quadraticCurveTo(x + w * 0.45, y - w * (0.35 + flap * 0.4), x + w, y - w * flap);
        ctx.stroke();
      }
    });
    // 延縄の浮き（ブイ）：オレンジの玉と旗竿
    (st.buoys || []).forEach((bu, i) => {
      const s = seaPoint(view, b, bu.x, bu.y);
      if (!inView(s, 30 * u) || s.d < 12) return;
      const hp = clamp(2.6 * s.scale, 8 * u, 70 * u);
      const bob = Math.sin(tw * 1.6 + i * 2.1) * 1.2 * u;
      const lean = Math.sin(tw * 1.1 + i) * 0.08;
      const tx = s.x + Math.sin(lean) * hp;
      const ty = s.y + bob - hp;
      ctx.strokeStyle = rgba(p.line, 0.9);
      ctx.lineWidth = Math.max(1 * u, hp * 0.04);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y + bob);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = mixHex(mixHex('#ff7a1a', p.tint, p.tintA), '#000010', p.dark * 0.6);
      ctx.beginPath();
      ctx.arc(s.x, s.y + bob, Math.max(1.8 * u, hp * 0.17), 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = mixHex('#d94b3d', '#000010', p.dark * 0.6);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + hp * 0.32, ty + hp * 0.1);
      ctx.lineTo(tx, ty + hp * 0.22);
      ctx.closePath();
      ctx.fill();
    });
  }

  // ---------------------------------------------------------------- the wake, the lit patch of sea, the quay
  function drawWake(p, st, tw, size) {
    const sp = Math.abs(st.boat.speed || 0);
    if (st.mode !== 'sea' || sp < 1) return;
    const { u, cx, cy } = view;
    const k = clamp(sp / 8, 0.2, 1);
    const y0 = cy + size.length / 2;
    // the churned water astern, then the two arms of the wake
    for (let i = 0; i < 90; i++) {
      const f = h2(i, 90);
      const life = ((tw * (0.5 + k) + f * 7) % 1 + 1) % 1;
      const y = y0 + (life * 0.95 + 0.01) * (H - y0 + 20 * u);
      const spread = (y - y0) * 0.4 + size.size * 0.34;
      const mid = i % 3 === 0;
      const side = mid ? (h2(i, 91) - 0.5) * 1.5 : i % 2 ? 1 : -1;
      const x = cx + side * spread + (h2(i, 92) - 0.5) * 12 * u;
      dab(ctx, x, y, (12 + f * 30) * u * (0.6 + life) * (mid ? 0.8 : 1), (2.4 + 3.6 * k) * u, mid ? 0 : side * 0.42, rgba(p.crest, (mid ? 0.4 : 0.85) * (1 - life * 0.9) * k));
      if (!mid && i % 4 === 1) dab(ctx, x - side * 9 * u, y + 3 * u, (16 + f * 26) * u, 1.2 * u, side * 0.42, rgba(p.line, 0.4 * (1 - life) * k));
    }
    // the bow wave
    for (const sgn of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const a = h2(j + (sgn > 0 ? 10 : 0), Math.floor(tw * 8));
        dab(ctx, cx + sgn * (size.size * 0.16 + j * 8 * u), cy - size.length * (0.46 - j * 0.07), (12 + a * 14) * u, (2.2 + 1.6 * k) * u, sgn * 0.95, rgba(p.crest, 0.85 * k));
      }
    }
  }
  function drawLampPatch(st, size) {
    if (!st.lightsOn || st.mode !== 'sea') return;
    const { cx, cy } = view;
    const R = size.size * 2.4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, 'rgba(255,225,150,0.3)');
    g.addColorStop(0.5, 'rgba(255,215,130,0.12)');
    g.addColorStop(1, 'rgba(255,215,130,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
  }
  /** 港：左に岸壁、沖に防波堤と赤い灯標。船は岸壁に着けている。 */
  function drawPort(p, st, tw, S) {
    const { hz, u, cx, cy } = view;
    const tint = (hex) => mixHex(mixHex(hex, p.tint, p.tintA), '#000010', p.dark);
    const ink = rgba(p.line, 0.85);
    // breakwater out to the right, with its beacon
    const by = hz + 0.07 * H;
    const bx = cx + 0.2 * H;
    ctx.fillStyle = tint('#a9a79c');
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(W + 10, by - 2 * u);
    ctx.lineTo(W + 10, by + 15 * u);
    ctx.lineTo(bx - 8 * u, by + 12 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.3 * u;
    ctx.lineJoin = 'round';
    ctx.stroke();
    for (let i = 0; i < 26; i++) dab(ctx, bx + h2(i, 40) * (W - bx), by + (2 + h2(i, 41) * 9) * u, (8 + h2(i, 42) * 14) * u, 2 * u, 0, i % 2 ? rgba('#fff4d0', 0.25) : rgba(p.line, 0.25));
    ctx.fillStyle = tint('#c8472f');
    ctx.beginPath();
    ctx.moveTo(bx + 4 * u, by);
    ctx.lineTo(bx + 7 * u, by - 26 * u);
    ctx.lineTo(bx + 15 * u, by - 26 * u);
    ctx.lineTo(bx + 18 * u, by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (p.night > 0.3 && (tw * 0.33) % 1 < 0.5) {
      const g = ctx.createRadialGradient(bx + 11 * u, by - 28 * u, 0, bx + 11 * u, by - 28 * u, 14 * u);
      g.addColorStop(0, 'rgba(255,90,70,0.95)');
      g.addColorStop(1, 'rgba(255,90,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - 5 * u, by - 44 * u, 32 * u, 32 * u);
    }
    // the quay along the boat's port side: its edge runs to the vanishing point
    const edge = (y) => cx - 0.66 * S * ((y - hz) / (cy - hz));
    const yTop = hz + 0.17 * H;
    const face = (y) => 0.05 * H * ((y - hz) / (cy - hz));
    ctx.fillStyle = tint('#8f8a80');
    ctx.beginPath();
    ctx.moveTo(edge(yTop), yTop);
    ctx.lineTo(edge(H + 40), H + 40);
    ctx.lineTo(edge(H + 40) - 4, H + 40 + face(H + 40));
    ctx.lineTo(edge(yTop), yTop + face(yTop));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tint('#c4bfb2');
    ctx.beginPath();
    ctx.moveTo(-10, yTop);
    ctx.lineTo(edge(yTop), yTop);
    ctx.lineTo(edge(H + 40), H + 40);
    ctx.lineTo(-10, H + 40);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 160; i++) {
      const y = yTop + Math.pow(h2(i, 51), 0.7) * (H - yTop);
      const k = (y - hz) / (cy - hz);
      dab(ctx, h2(i, 50) * edge(y), y, (14 + h2(i, 52) * 40) * u * k, (2 + 3 * k) * u, (h2(i, 53) - 0.5) * 0.1, i % 2 ? rgba('#fff8e4', 0.22) : rgba(p.line, 0.14));
    }
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.moveTo(-10, yTop);
    ctx.lineTo(edge(yTop), yTop);
    ctx.lineTo(edge(H + 40), H + 40);
    ctx.stroke();
    // bollards and the lines to the boat
    for (const f of [0.34, 0.62, 0.95]) {
      const y = lerp(yTop, H, f);
      const k = (y - hz) / (cy - hz);
      const x = edge(y) - 16 * u * k;
      ctx.fillStyle = tint('#3a3836');
      ctx.beginPath();
      ctx.roundRect(x - 5 * u * k, y - 13 * u * k, 10 * u * k, 13 * u * k, 2 * u * k);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y - 13 * u * k, 7.5 * u * k, 3.4 * u * k, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1 * u;
      ctx.stroke();
    }
    const rope = (f, bxr, byr) => {
      const y = lerp(yTop, H, f);
      const k = (y - hz) / (cy - hz);
      ctx.strokeStyle = tint('#e8dcc0');
      ctx.lineWidth = 1.8 * u;
      ctx.beginPath();
      ctx.moveTo(edge(y) - 16 * u * k, y - 9 * u * k);
      ctx.quadraticCurveTo((edge(y) + bxr) / 2, Math.max(y, byr) + 12 * u, bxr, byr);
      ctx.stroke();
    };
    rope(0.34, cx - 0.2 * S, cy - 0.62 * S);
    rope(0.95, cx - 0.42 * S, cy + 0.66 * S);
    // fish crates on the quay
    for (let i = 0; i < 4; i++) {
      const y = lerp(yTop, H, 0.42 + i * 0.07);
      const k = (y - hz) / (cy - hz);
      const x = edge(y) - (70 + (i % 2) * 34) * u * k;
      ctx.fillStyle = tint(['#3f7fb8', '#e6c878', '#3f7fb8', '#d9d4c4'][i]);
      ctx.beginPath();
      ctx.rect(x - 14 * u * k, y - 12 * u * k, 28 * u * k, 12 * u * k);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1 * u;
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- one frame
  function render(st) {
    if (!W || !H) resize();
    const t0 = performance.now();
    const rt = st.realTime || 0;
    const tw = Math.floor(rt * 8) / 8;
    const c = center ? { x: center.x * scale, y: center.y * scale } : null;
    view = viewOf(W, H, c);
    const h = st.boat.heading || 0;
    if (hSm == null || st.snapCamera || lastModel !== `${st.mode}:${st.boatModel}`) {
      hAcc += hSm == null ? h : wrapPi(h - hSm);
      hSm = h;
    } else {
      const step = wrapPi(h - hSm) * Math.min(1, (st.realDt || 0.016) * 5);
      hSm += step;
      hAcc += step;
    }
    lastModel = `${st.mode}:${st.boatModel}`;
    if (lastBoat) {
      const ahead = (st.boat.x - lastBoat.x) * Math.sin(h) + (st.boat.y - lastBoat.y) * Math.cos(h);
      if (Math.abs(ahead) < 60) trav += ahead;
    }
    lastBoat = { x: st.boat.x, y: st.boat.y };
    const p = paletteAt(paletteHour(st.gameTime || 0, st.sun), { season: st.season, weather: st.weather, visibility: st.visibility });
    // a frame that would come out the same is not drawn again (the moving parts step 8 times a second)
    const sig = `${Math.floor(rt * 8)}|${Math.round(hSm * view.ppr * 2)}|${W}x${H}|${Math.round(view.cx)},${Math.round(view.cy)}|${st.mode}|${(st.newLandings || []).length}`;
    if (sig === lastSig) {
      stats.skipped++;
      return;
    }
    lastSig = sig;
    const { hz, u } = view;
    const wind = st.windSpeed == null ? 3 : st.windSpeed;
    const amp = Math.min(1.6, 0.35 + wind / 6);
    const sea = st.mode === 'sea';
    makeTiles();
    refreshLand(st.boat.x, st.boat.y);

    // sky
    let g = ctx.createLinearGradient(0, 0, 0, hz);
    for (const [s, col] of p.sky) g.addColorStop(s, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, hz + 2);
    drawTile(tiles.sky, 0, 1 - 0.45 * p.night);
    drawStars(p);
    const bodies = skyBodies(st.gameTime || 0, st.sun);
    const road = drawBody(p, bodies.sun, false) || drawBody(p, bodies.moon, true);
    drawClouds(p, st);
    // the sea's ground colour (the land's foot stands on it)
    g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, p.seaFar);
    g.addColorStop(1, p.seaNear);
    ctx.fillStyle = g;
    ctx.fillRect(0, hz, W, H - hz);
    drawTile(tiles.sea, Math.round(hz), 1 - 0.4 * p.night);
    dab(ctx, W / 2, hz, W, 1.3 * u, 0.0015, rgba(p.line, 0.85 * (1 - p.fog)));
    drawLand(p, st);
    if (p.fog > 0) {
      // 霧：水平線のあたりが白く閉じる
      g = ctx.createLinearGradient(0, hz - 0.24 * H, 0, hz + 0.3 * H);
      g.addColorStop(0, rgba(p.low, 0));
      g.addColorStop(0.45, rgba(p.low, Math.min(0.95, p.fog * 1.15)));
      g.addColorStop(1, rgba(p.low, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, hz - 0.24 * H, W, 0.54 * H);
    }
    drawSea(p, st, tw, amp, road);
    if (sea) drawCues(p, st, tw);
    const M = st.boatModel === 'cruiser_2' ? 0.238 : 0.2;
    const size = { size: M * H, length: 2.12 * M * H * 0.74 };
    if (!sea) drawPort(p, st, tw, size.size);
    drawWake(p, st, tw, size);
    drawLampPatch(st, size);
    boat.draw(ctx, view, p, st, { rt, amp, yaw: wrapPi(h - hSm), moored: !sea });
    // the paper's grain over everything
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = grain();
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    lastTw = tw;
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
      return { kind: '2d', calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0, pixelRatio: scale, width: W, height: H, drawn: stats.drawn, skipped: stats.skipped, ms: stats.ms };
    },
    setPixelRatio(r) {
      ratio = r;
      resize();
    },
    walkTo: () => false,
    stationNames: () => [],
  };
}
