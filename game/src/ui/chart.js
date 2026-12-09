// 2D chart (GPS plotter). Shows fixed geography and what the player has
// observed (track, marks, operation spots). Fish are only drawn in dev mode,
// clearly labelled, and never in normal play.
import { isShown, observedSize } from './shown.js';
import { canvasDpr } from './canvasDpr.js';
import { AREA, PORT, BOATS } from '../core/data.js';
import { baseDepthAt, depthAt, inBounds, isLand, CHART_LABELS, fmtClock, STRUCTURES, STRUCTURE_LABEL } from '../core/sea.js';
import { schoolCenter, schoolTotal } from '../core/world.js';
import { markTitle } from '../core/marks.js';

/**
 * One of the player's marks: the shape tells how it was made (▲ the boat's
 * place, ■ a sounder echo, ◆ a side-view echo, ✚ a sonar echo). Marks from
 * earlier days are a little darker. `label` is drawn beside it when given.
 */
export function drawMarkSymbol(ctx, m, px, py, { old = false, label = '', selected = false } = {}) {
  ctx.save();
  ctx.fillStyle = old ? '#d9b93a' : '#ffe14d';
  ctx.strokeStyle = 'rgba(10,16,30,0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (m.kind === 'sounder') ctx.rect(px - 4, py - 4, 8, 8);
  else if (m.kind === 'side') {
    ctx.moveTo(px, py - 6);
    ctx.lineTo(px + 5, py);
    ctx.lineTo(px, py + 6);
    ctx.lineTo(px - 5, py);
    ctx.closePath();
  } else if (m.kind === 'sonar') {
    ctx.rect(px - 1.8, py - 6, 3.6, 12);
    ctx.rect(px - 6, py - 1.8, 12, 3.6);
  } else {
    ctx.moveTo(px, py - 6);
    ctx.lineTo(px + 5, py + 3);
    ctx.lineTo(px - 5, py + 3);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (label) {
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(6,14,28,0.85)';
    ctx.strokeText(label, px + 7, py + 4);
    ctx.fillStyle = old ? 'rgba(240,222,160,0.95)' : 'rgba(255,240,190,0.98)';
    ctx.fillText(label, px + 7, py + 4);
  }
  ctx.restore();
}

const RES = 40; // metres per pixel of the static map (the printed chart)

function depthColor(d) {
  // shallow -> light teal, deep -> navy
  const t = Math.max(0, Math.min(1, (d - 2) / 65));
  const a = [128, 196, 205];
  const b = [10, 36, 78];
  return a.map((v, i) => Math.round(v + (b[i] - v) * Math.pow(t, 0.8)));
}

/** The printed chart's picture of a depth grid (land, shading, 10 m lines — and 5 m lines when `step` is 5 —, shore) as image data. */
function paintStatic(depths, w, h, img, stride = w, step = 10) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = depths[j * stride + i];
      const k = (j * w + i) * 4;
      let col;
      if (d < 0) col = [116, 132, 96];
      else {
        col = depthColor(d);
        // 10 m contour lines
        const band = Math.floor(d / 10);
        const nb = stride === w ? [depths[j * stride + Math.min(w - 1, i + 1)], depths[Math.min(h - 1, j + 1) * stride + i]] : [depths[j * stride + i + 1], depths[(j + 1) * stride + i]]; // (a tile's depths have one cell more to the right and below)
        if (nb.some((n) => n >= 0 && Math.floor(n / 10) !== band)) col = col.map((v) => Math.min(255, v + 45));
        else if (step === 5) {
          // a plotter's finer chart: the 5 m lines between the 10 m ones, fainter
          const band5 = Math.floor(d / 5);
          if (nb.some((n) => n >= 0 && Math.floor(n / 5) !== band5)) col = col.map((v) => Math.min(255, v + 22));
        }
        if (nb.some((n) => n < 0)) col = [210, 200, 170];
      }
      img.data[k] = col[0];
      img.data[k + 1] = col[1];
      img.data[k + 2] = col[2];
      img.data[k + 3] = 255;
    }
  }
}

export function buildStaticMap() {
  const w = AREA.W / RES;
  const h = AREA.H / RES;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a244e';
  ctx.fillRect(0, 0, w, h);
  // the seabed is worked out tile by tile on first use (about a second): paint it after the page has started
  setTimeout(() => {
    const img = ctx.createImageData(w, h);
    const depths = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = AREA.X0 + (i + 0.5) * RES;
        const y = AREA.H - (j + 0.5) * RES;
        depths[j * w + i] = isLand(x, y) ? -1 : baseDepthAt(x, y); // the printed chart: small structures are not on it
      }
    }
    paintStatic(depths, w, h, img);
    ctx.putImageData(img, 0, 0);
  }, 30);
  return c;
}

// The printed chart close up: the whole-sea picture has 40 m cells, which show as blocks in the small chart
// (1.3 km round the boat). Near the boat the same picture is drawn again with 10 m / 20 m cells, in tiles of 640 m
// that are made a few milliseconds at a time (nearest the boat first); what is not made yet shows the 40 m picture.
const NEAR_TILE = 640;
const NEAR_MAX_TILES = 160;
const nearCache = new Map(); // key -> { canvas, res, tx, ty, x0, y1 }
let nearVersion = 0; // goes up whenever a tile is added (the still layer of the chart is painted again then)
let nearStep = 10; // the contour step of the close-up tiles: 10 m, or 5 m for a plotter sounder (the whole-sea picture stays at 10 m)
/** Set the close-up chart's contour step (10 or 5 m) from the sounder on the boat. */
export function setChartContour(step) {
  const s = step === 5 ? 5 : 10;
  if (s === nearStep) return;
  nearStep = s;
  nearVersion++;
}
function buildNearTile(res, tx, ty, step) {
  const n = NEAR_TILE / res;
  const x0 = AREA.X0 + tx * NEAR_TILE;
  const y1 = (ty + 1) * NEAR_TILE;
  const s = n + 1; // one more cell to the right and below, so the contour lines meet the next tile without a seam
  const depths = new Float32Array(s * s);
  for (let j = 0; j < s; j++) {
    for (let i = 0; i < s; i++) {
      const x = x0 + (i + 0.5) * res;
      const y = y1 - (j + 0.5) * res;
      depths[j * s + i] = isLand(x, y) ? -1 : baseDepthAt(x, y);
    }
  }
  const c = document.createElement('canvas');
  c.width = n;
  c.height = n;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  paintStatic(depths, n, n, img, s, step);
  ctx.putImageData(img, 0, 0);
  return { canvas: c, res, tx, ty, x0, y1 };
}
/** The finished close-up tiles round (cx, cy); builds missing ones nearest first until budgetMs is used. [{ canvas, x0, y1, size }] */
export function nearTiles(cx, cy, halfW, budgetMs = 4) {
  const res = halfW <= 2000 ? 10 : 20; // finer when closer in; a whole-sea view stays on the 40 m picture
  const r = halfW * 1.3;
  const t0 = Math.max(0, Math.floor((cx - r - AREA.X0) / NEAR_TILE));
  const t1 = Math.min(Math.ceil(AREA.W / NEAR_TILE) - 1, Math.floor((cx + r - AREA.X0) / NEAR_TILE));
  const u0 = Math.max(0, Math.floor((cy - r) / NEAR_TILE));
  const u1 = Math.min(Math.ceil(AREA.H / NEAR_TILE) - 1, Math.floor((cy + r) / NEAR_TILE));
  const want = [];
  for (let ty = u0; ty <= u1; ty++) {
    for (let tx = t0; tx <= t1; tx++) {
      const mx = AREA.X0 + (tx + 0.5) * NEAR_TILE - cx;
      const my = (ty + 0.5) * NEAR_TILE - cy;
      want.push({ tx, ty, d: mx * mx + my * my });
    }
  }
  want.sort((a, b) => a.d - b.d);
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const tStart = now();
  const out = [];
  let added = false;
  for (const w of want) {
    const key = `${res}:${nearStep}:${w.tx}:${w.ty}`;
    let t = nearCache.get(key);
    if (!t) {
      if (now() - tStart >= budgetMs) continue;
      t = buildNearTile(res, w.tx, w.ty, nearStep);
      nearCache.set(key, t);
      added = true;
    }
    out.push({ canvas: t.canvas, x0: t.x0, y1: t.y1, size: NEAR_TILE });
  }
  if (added) {
    nearVersion++;
    if (nearCache.size > NEAR_MAX_TILES) {
      const far = [...nearCache.entries()].map(([k, t]) => {
        const mx = AREA.X0 + (t.tx + 0.5) * NEAR_TILE - cx;
        const my = (t.ty + 0.5) * NEAR_TILE - cy;
        return [k, mx * mx + my * my];
      });
      far.sort((a, b) => b[1] - a[1]);
      for (let i = 0; i < far.length && nearCache.size > NEAR_MAX_TILES; i++) nearCache.delete(far[i][0]);
    }
  }
  return out;
}

// ---- the own depth map (自作海底図), shown like a plotter's own-chart
// layer: depth shading in colour (shallow red → yellow → green → cyan → blue →
// violet deep), contour lines every 2 m and bold every 10 m with the depth.
// Only cells the player's sounder measured are drawn.
import { NX as MAP_NX, I0 as MAP_I0, CHART_TILE, takeDirty, tilesTouched } from '../core/bathy.js';
import { fillGaps, FILL_GAP } from '../core/fillGaps.js';
const DEPTH_STOPS = [
  [0, [215, 38, 30]],
  [5, [245, 115, 25]],
  [10, [250, 205, 35]],
  [18, [110, 200, 70]],
  [28, [35, 190, 185]],
  [40, [40, 125, 225]],
  [55, [62, 64, 205]],
  [75, [100, 45, 160]],
  [105, [72, 30, 125]], // the deep sea of the wide chart (to about 140 m)
  [140, [48, 18, 92]],
];
export const DEPTH_LEGEND = [0, 10, 20, 30, 40, 60, 80];

/** Colour of a depth on the own depth map. */
export function depthShade(d) {
  if (d <= DEPTH_STOPS[0][0]) return DEPTH_STOPS[0][1];
  for (let i = 0; i < DEPTH_STOPS.length - 1; i++) {
    const [d0, c0] = DEPTH_STOPS[i];
    const [d1, c1] = DEPTH_STOPS[i + 1];
    if (d <= d1) {
      const u = (d - d0) / (d1 - d0);
      return c0.map((c, k) => Math.round(c + (c1[k] - c) * u));
    }
  }
  return DEPTH_STOPS[DEPTH_STOPS.length - 1][1];
}

// ---- 測った水深の層: the measured depths are drawn in tiles (CHART_TILE × CHART_TILE cells = 640 m square), each its own picture and
// contour lines, and only the tiles whose cells changed are built again — a few at a time, within a small time budget — so a map that
// has grown large costs the same to keep up to date as a small one. (A tile reads one cell more on its east and north sides, so the
// contour lines run on across the seams; its picture is the 64 × 64 cells inside.)
const DEPTH_SETS = new WeakMap(); // the voyage's cells object (or NOVOY) -> {base, layers: Map, pending: Set, set}
const NOVOY = {};

function buildTile(ti, tj, baseCells, voyCells, mode = 'map') {
  const n = CHART_TILE + 1;
  const i0 = ti * CHART_TILE;
  const j0 = tj * CHART_TILE;
  const wx0 = (i0 - MAP_I0) * 10;
  const wy0 = j0 * 10;
  let layer;
  if (mode === 'map') {
    // the plotter's own chart: the gaps between the sounded lines are filled in (fillGaps reads FILL_GAP cells beyond the tile)
    const nw = n + 2 * FILL_GAP;
    const win = new Float32Array(nw * nw).fill(NaN);
    for (let jj = 0; jj < nw; jj++) {
      const j = j0 - FILL_GAP + jj;
      if (j < 0) continue;
      for (let ii = 0; ii < nw; ii++) {
        const i = i0 - FILL_GAP + ii;
        if (i < 0 || i >= MAP_NX) continue; // (outside the chart: never read the next row's cells)
        const b = (voyCells && voyCells[j * MAP_NX + i]) || (baseCells && baseCells[j * MAP_NX + i]);
        if (b) win[jj * nw + ii] = b / 2;
      }
    }
    const filled = fillGaps(win, nw, nw, FILL_GAP);
    const depth = new Float32Array(n * n);
    const guess = new Uint8Array(n * n);
    let any = false;
    for (let jj = 0; jj < n; jj++) {
      const from = (jj + FILL_GAP) * nw + FILL_GAP;
      for (let ii = 0; ii < n; ii++) {
        const d = filled.depth[from + ii];
        depth[jj * n + ii] = d;
        guess[jj * n + ii] = filled.guess[from + ii];
        if (!Number.isNaN(d)) any = true;
      }
    }
    if (!any) return null;
    layer = buildDepthLayer(depth, n, n, 10, wx0, wy0, null, { guess });
  } else {
    // a track of points (ES-1 / ES-1W): only the sounded cells, no lines between them
    const depth = new Float32Array(n * n).fill(NaN);
    let any = false;
    for (let jj = 0; jj < n; jj++) {
      const row = (j0 + jj) * MAP_NX + i0;
      for (let ii = 0; ii < n; ii++) {
        if (i0 + ii >= MAP_NX) break;
        const b = (voyCells && voyCells[row + ii]) || (baseCells && baseCells[row + ii]);
        if (b) {
          depth[jj * n + ii] = b / 2;
          any = true;
        }
      }
    }
    if (!any) return null;
    layer = buildDepthLayer(depth, n, n, 10, wx0, wy0, null, { contours: false });
  }
  // the picture is the inside 64 × 64 cells (the extra row and column belong to the next tile)
  layer.box = { x: wx0, y: wy0 + CHART_TILE * 10, w: CHART_TILE * 10, h: CHART_TILE * 10 };
  layer.src = { sx: 0, sy: 1, sw: CHART_TILE, sh: CHART_TILE };
  return layer;
}

/**
 * The layers of the measured depths for the chart: {layers: [...], version, res}. The same object comes back while nothing changes;
 * `version` goes up when a tile was built. With `all` every tile is built at once (the port's chart, drawn once); otherwise at most
 * `ms` milliseconds are spent on tiles in this call and the rest wait for the next. Returns null when nothing has been measured.
 */
export function bathyCanvas(baseCells, voyCells, { all = false, ms = 6, mode = 'map' } = {}) {
  const key = voyCells || NOVOY;
  let st = DEPTH_SETS.get(key);
  if (!st || st.base !== baseCells || st.mode !== mode) {
    st = { base: baseCells, mode, layers: new Map(), pending: new Set(), set: { res: 10, layers: [], version: 0, mode } };
    DEPTH_SETS.set(key, st);
    // every tile with a measured cell (found once)
    for (const src of [baseCells, voyCells]) {
      for (const k in src || {}) {
        const idx = Number(k);
        if (mode === 'map') for (const t of tilesTouched(idx)) st.pending.add(t);
        else st.pending.add(`${Math.floor((idx % MAP_NX) / CHART_TILE)},${Math.floor(Math.floor(idx / MAP_NX) / CHART_TILE)}`);
      }
    }
    if (voyCells) takeDirty(voyCells);
  } else if (voyCells) {
    for (const k of takeDirty(voyCells)) st.pending.add(k);
  }
  if (st.pending.size) {
    const t0 = performance.now();
    for (const k of st.pending) {
      const [ti, tj] = k.split(',').map(Number);
      if (ti < 0 || tj < 0) {
        st.pending.delete(k);
        continue;
      }
      const layer = buildTile(ti, tj, baseCells, voyCells, mode);
      if (layer) st.layers.set(k, layer);
      else st.layers.delete(k);
      st.pending.delete(k);
      st.set.version++;
      st.set.layers = [...st.layers.values()];
      if (!all && performance.now() - t0 > ms) break;
    }
  }
  return st.layers.size ? st.set : null;
}

/**
 * The colour layer and contour lines of a depth grid: depth[j * bw + i] (NaN = nothing), row j counted from
 * the south, cells `res` m wide, the grid's west edge at wx0 and south edge at wy0 (world metres).
 */
function buildDepthLayer(depth, bw, bh, res, wx0, wy0, relief = null, { guess = null, contours = true } = {}) {
  const layer = document.createElement('canvas');
  layer.width = bw;
  layer.height = bh;
  const ctx = layer.getContext('2d');
  const img = ctx.createImageData(bw, bh);
  const minor = [];
  const major = [];
  const majorLevel = [];
  for (let idx = 0; idx < depth.length; idx++) {
    const d = depth[idx];
    if (Number.isNaN(d)) continue;
    const i = idx % bw;
    const j = Math.floor(idx / bw);
    const col = depthShade(d).slice();
    if (relief) {
      // 全域図: lift the rises (reefs, ridges, peaks) and sink the hollows, so small structures stand out in deep water
      const r = relief[idx];
      if (r > 0.8) {
        const t = Math.min(0.7, (r - 0.8) / 7);
        for (let k = 0; k < 3; k++) col[k] = Math.round(col[k] + (255 - col[k]) * t);
      } else if (r < -0.8) {
        const t = Math.min(0.45, (-r - 0.8) / 9);
        for (let k = 0; k < 3; k++) col[k] = Math.round(col[k] * (1 - t));
      }
    }
    const p = ((bh - 1 - j) * bw + i) * 4;
    img.data[p] = col[0];
    img.data[p + 1] = col[1];
    img.data[p + 2] = col[2];
    img.data[p + 3] = guess && guess[idx] ? 130 : 230; // (a depth the machine filled in between the lines is fainter)
    if (!contours) continue;
    // contours: the square between this cell's centre and its east / north / north-east neighbours
    if (i + 1 >= bw || j + 1 >= bh) continue;
    const a = d; // (i, j)
    const b = depth[idx + 1]; // (i+1, j)
    const c = depth[idx + 1 + bw]; // (i+1, j+1)
    const e = depth[idx + bw]; // (i, j+1)
    if (Number.isNaN(b) || Number.isNaN(c) || Number.isNaN(e)) continue;
    const lo = Math.min(a, b, c, e);
    const hi = Math.max(a, b, c, e);
    const x0 = wx0 + i * res + res / 2;
    const y0 = wy0 + j * res + res / 2;
    for (let L = Math.ceil(lo / 2) * 2; L < hi; L += 2) {
      if (L <= lo) continue;
      // crossing points on the edges, in order: bottom, right, top, left
      const pts = [];
      const cross = (va, vb, xa, ya, xb, yb) => {
        if ((va < L) !== (vb < L)) {
          const u = (L - va) / (vb - va);
          pts.push(xa + (xb - xa) * u, ya + (yb - ya) * u);
        }
      };
      cross(a, b, x0, y0, x0 + res, y0);
      cross(b, c, x0 + res, y0, x0 + res, y0 + res);
      cross(e, c, x0, y0 + res, x0 + res, y0 + res);
      cross(a, e, x0, y0, x0, y0 + res);
      const out = L % 10 === 0 ? major : minor;
      for (let q = 0; q + 3 < pts.length; q += 4) {
        out.push(pts[q], pts[q + 1], pts[q + 2], pts[q + 3]);
        if (out === major) majorLevel.push(L);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  // the layer's world box: west and north edges, size
  return { layer, minor, major, majorLevel, res, box: { x: wx0, y: wy0 + bh * res, w: bw * res, h: bh * res } };
}

// ---- 試遊用「全域測定済み」: the whole sea as if every cell had been measured. The true depth is drawn for the
// window on screen (10 m cells when zoomed in, coarser for the whole sea) — nothing is stored or saved.
let fullCache = null;

/** A box blur of radius k that ignores NaN cells (separable: rows, then columns). */
function blurNaN(a, bw, bh, k) {
  const pass = (src, w, h, stride, step) => {
    // along one axis: `stride` between neighbours, `step` between lines
    const out = new Float32Array(src.length);
    const cnt = new Float32Array(src.length);
    const lines = step === 1 ? h : w; // number of lines
    const len = step === 1 ? w : h;
    for (let l = 0; l < lines; l++) {
      const base = step === 1 ? l * w : l;
      let sum = 0;
      let n = 0;
      for (let q = 0; q < Math.min(len, k + 1); q++) {
        const v = src[base + q * stride];
        if (!Number.isNaN(v)) {
          sum += v;
          n++;
        }
      }
      for (let q = 0; q < len; q++) {
        out[base + q * stride] = n ? sum / n : NaN;
        cnt[base + q * stride] = n;
        const add = q + k + 1;
        if (add < len) {
          const v = src[base + add * stride];
          if (!Number.isNaN(v)) {
            sum += v;
            n++;
          }
        }
        const drop = q - k;
        if (drop >= 0) {
          const v = src[base + drop * stride];
          if (!Number.isNaN(v)) {
            sum -= v;
            n--;
          }
        }
      }
    }
    return out;
  };
  return pass(pass(a, bw, bh, 1, 1), bw, bh, bw, 0);
}
const FULL_RES = [10, 20, 30, 40, 60, 80];
export function fullBathy(x0, y0, x1, y1) {
  const w = x1 - x0;
  const h = y1 - y0;
  let res = FULL_RES.find((r) => (w / r) * (h / r) <= 260000) || 80;
  const c = fullCache;
  if (c && c.res === res && x0 >= c.box.x && x1 <= c.box.x + c.box.w && y0 >= c.box.y - c.box.h && y1 <= c.box.y) return c;
  // the cached window may be finer than needed: keep it while it still covers the view
  if (c && c.res < res && x0 >= c.box.x && x1 <= c.box.x + c.box.w && y0 >= c.box.y - c.box.h && y1 <= c.box.y) return c;
  const block = res * 40;
  const xs = Math.max(AREA.X0, Math.floor((x0 - block) / block) * block);
  const ys = Math.max(0, Math.floor((y0 - block) / block) * block);
  const xe = Math.min(AREA.X0 + AREA.W, Math.ceil((x1 + block) / block) * block);
  const ye = Math.min(AREA.H, Math.ceil((y1 + block) / block) * block);
  const bw = Math.max(1, Math.ceil((xe - xs) / res));
  const bh = Math.max(1, Math.ceil((ye - ys) / res));
  res = Math.max(res, 10);
  const depth = new Float32Array(bw * bh);
  for (let j = 0; j < bh; j++) {
    for (let i = 0; i < bw; i++) {
      const x = xs + i * res + res / 2;
      const y = ys + j * res + res / 2;
      depth[j * bw + i] = isLand(x, y) || !inBounds(x, y) ? NaN : Math.min(127.5, depthAt(x, y));
    }
  }
  // coarse cells would alias the fine roughness of the rock into a moire: smooth them a little
  if (res >= 20) depth.set(blurNaN(depth, bw, bh, 1));
  // the local relief: this cell's depth against the mean of its surroundings (about 60 m round)
  const k = Math.max(2, Math.round(60 / res));
  const mean = blurNaN(depth, bw, bh, k);
  const relief = new Float32Array(depth.length);
  for (let n = 0; n < relief.length; n++) relief[n] = Number.isNaN(depth[n]) || Number.isNaN(mean[n]) ? 0 : mean[n] - depth[n];
  fullCache = buildDepthLayer(depth, bw, bh, res, xs, ys, relief);
  fullCache.res = res;
  return fullCache;
}

/** Draw the own depth map (colour, contours, depth labels) with a world→screen transform. */
function drawDepthMap(ctx, bathy, toPx, scale, W, H, { labels = true, placed = [] } = {}) {
  if (bathy.layers) {
    // the tiles of the measured depths: only those on the screen (the number labels are spread out over all of them)
    for (const t of bathy.layers) {
      const [tx, ty] = toPx(t.box.x, t.box.y);
      if (tx > W || ty > H || tx + t.box.w * scale < 0 || ty + t.box.h * scale < 0) continue;
      drawDepthMap(ctx, t, toPx, scale, W, H, { labels, placed });
    }
    return;
  }
  const res = bathy.res || 10; // metres per cell of this layer
  const [ox, oy] = toPx(0, AREA.H); // the world origin on screen (for the contour paths)
  const [bx, by] = toPx(bathy.box.x, bathy.box.y);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.92;
  if (bathy.src) ctx.drawImage(bathy.layer, bathy.src.sx, bathy.src.sy, bathy.src.sw, bathy.src.sh, bx, by, bathy.box.w * scale, bathy.box.h * scale);
  else ctx.drawImage(bathy.layer, bx, by, bathy.box.w * scale, bathy.box.h * scale);
  ctx.globalAlpha = 1;
  const seg = (arr, i) => {
    const [x1, y1] = toPx(arr[i], arr[i + 1]);
    const [x2, y2] = toPx(arr[i + 2], arr[i + 3]);
    if ((x1 < -2 && x2 < -2) || (x1 > W + 2 && x2 > W + 2) || (y1 < -2 && y2 < -2) || (y1 > H + 2 && y2 > H + 2)) return null;
    return [x1, y1, x2, y2];
  };
  // the lines are built once as paths in sea coordinates (y up), then drawn with one stroke each
  if (typeof Path2D !== 'undefined' && !bathy.paths) {
    const mk = (arr) => {
      const p = new Path2D();
      for (let i = 0; i < arr.length; i += 4) {
        p.moveTo(arr[i], AREA.H - arr[i + 1]);
        p.lineTo(arr[i + 2], AREA.H - arr[i + 3]);
      }
      return p;
    };
    bathy.paths = { minor: mk(bathy.minor), major: mk(bathy.major) };
  }
  const strokeWorld = (path, arr, px) => {
    if (bathy.paths) {
      ctx.save();
      ctx.transform(scale, 0, 0, scale, ox, oy);
      ctx.lineWidth = px / scale;
      ctx.stroke(path);
      ctx.restore();
      return;
    }
    ctx.lineWidth = px;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i += 4) {
      const s = seg(arr, i);
      if (!s) continue;
      ctx.moveTo(s[0], s[1]);
      ctx.lineTo(s[2], s[3]);
    }
    ctx.stroke();
  };
  // fine 2 m lines only when they are far enough apart to read
  if (scale * res >= 1.4) {
    ctx.strokeStyle = 'rgba(15,20,35,0.42)';
    strokeWorld(bathy.paths && bathy.paths.minor, bathy.minor, 0.8);
  }
  ctx.strokeStyle = 'rgba(8,10,22,0.85)';
  strokeWorld(bathy.paths && bathy.paths.major, bathy.major, scale * res >= 1.4 ? 1.6 : 1);
  if (labels && scale * res >= 0.8) {
    // depth numbers on the bold lines, spread out
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    // (every few segments is enough to find places for the numbers)
    for (let i = 0, n = 0; i < bathy.major.length; i += 16, n += 4) {
      const s = seg(bathy.major, i);
      if (!s) continue;
      const mx = (s[0] + s[2]) / 2;
      const my = (s[1] + s[3]) / 2;
      if (mx < 14 || mx > W - 14 || my < 40 || my > H - 20) continue;
      if (placed.some((p) => Math.hypot(p[0] - mx, p[1] - my) < 90)) continue;
      placed.push([mx, my]);
      const t = `${bathy.majorLevel[n]}`;
      ctx.strokeStyle = 'rgba(8,10,22,0.85)';
      ctx.strokeText(t, mx, my + 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(t, mx, my + 3);
    }
  }
  ctx.restore();
}

/** The colour key for the own depth map (bottom right). */
function drawDepthLegend(ctx, W, H, mode = 'map') {
  const w = 150;
  const x = W - w - 10;
  const y = H - 30;
  // what the key says: 'points' a track of depths, 'filled' an own chart with the gaps between lines filled in (fainter), 'map' the plain key
  const title = mode === 'points' ? '航跡の水深（m）' : '自分の水深図（m）';
  const extra = mode === 'filled' ? '薄い色＝線の間を補った所' : '';
  chartStats.legend = extra ? `${title}　${extra}` : title;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const top = extra ? y - 26 : y - 15;
  ctx.fillRect(x - 6, top, w + 12, y + 17 - top);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  for (let k = 0; k <= 16; k++) {
    const d = (k / 16) * 80;
    const c = depthShade(d);
    grad.addColorStop(k / 16, `rgb(${c[0]},${c[1]},${c[2]})`);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, 7);
  ctx.fillStyle = '#ffffff';
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'center';
  for (const d of DEPTH_LEGEND) ctx.fillText(`${d}`, x + (d / 80) * w, y + 16);
  ctx.textAlign = 'left';
  ctx.fillText(title, x, y - 4);
  if (extra) ctx.fillText(extra, x, y - 15);
  ctx.restore();
}

/**
 * Draw the chart. view: {big:boolean}. data: {voyage, dev}
 */
// zoom steps of the enlarged chart: null = the whole sea, else metres across the shorter side, centred on the boat
export const CHART_SPANS = [null, 12000, 6000, 3000, 1500, 600];
// zoom steps of the small chart: metres across (the default is 1.3 km)
export const SMALL_SPANS = [500, 800, 1300, 2000, 3200, 5000];

function viewOf(v, big, W, H = W, span = null, small = 1300) {
  // enlarged: the whole sea fitted into the canvas, or a zoom around the boat; small: 1.3 km around the boat
  const midX = AREA.X0 + AREA.W / 2;
  if (big && !span) return { cx: midX, cy: AREA.H / 2, scale: Math.min(W / AREA.W, H / AREA.H) };
  if (big) return { cx: v.boat.x, cy: v.boat.y, scale: Math.min(W, H) / span }; // always centred on the boat
  return { cx: v.boat.x, cy: v.boat.y, scale: W / small };
}

// The view is always centred on the boat (plus the pan of a dragged enlarged chart and, if wanted, a look-ahead along the course).
// The whole-sea view never moves. The view of each canvas is kept here, and the click ↔ world conversions read it, so a click lands
// where it is drawn.
const VIEW = new WeakMap(); // chart canvas -> {mode, cx, cy, scale, W, H, big}
const AHEAD = new WeakMap(); // chart canvas -> {x, y}: the look-ahead shift (metres), eased
const CLUSTERS = new WeakMap(); // the chart canvas -> the numbered circles drawn: [{wx, wy, x, y, n}] (world positions)

const clusterPx = (canvas, c) => {
  const st = VIEW.get(canvas);
  return st ? [(c.wx - st.cx) * st.scale + st.W / 2, st.H / 2 - (c.wy - st.cy) * st.scale] : [NaN, NaN];
};

/** The numbered circles on this chart now (for the tests): [{px, py, x, y, n}]. */
export function chartClustersOf(canvas) {
  return (CLUSTERS.get(canvas) || []).map((c) => {
    const [px, py] = clusterPx(canvas, c);
    return { px, py, x: c.x, y: c.y, n: c.n };
  });
}

/** A numbered circle at a point of the canvas (CSS pixels), or null. */
export function chartClusterAt(canvas, px, py) {
  for (const c of CLUSTERS.get(canvas) || []) {
    const [qx, qy] = clusterPx(canvas, c);
    if (Math.hypot(qx - px, qy - py) <= 14) return { px: qx, py: qy, x: c.x, y: c.y, n: c.n };
  }
  return null;
}

/** The view of this canvas for this frame (and remembers it): the boat (+ pan, + look-ahead) in the middle. */
function viewFor(canvas, v, big, W, H, span, small, pan, ahead) {
  if (big && !span) {
    const o = viewOf(v, big, W, H, span, small);
    VIEW.set(canvas, { mode: 'all', ...o, W, H, big });
    return o;
  }
  const scale = big ? Math.min(W, H) / span : W / small;
  let cx = v.boat.x;
  let cy = v.boat.y;
  if (big && pan) {
    cx += pan.x;
    cy += pan.y;
  }
  // look-ahead: the view leans 15% of its width along the course (eased, so a turn does not make it jump)
  let a = AHEAD.get(canvas);
  if (!a) AHEAD.set(canvas, (a = { x: 0, y: 0 }));
  const sog = Math.hypot(v.boat.vx || 0, v.boat.vy || 0);
  const tx = ahead && sog > 0.3 ? ((v.boat.vx || 0) / sog) * 0.15 * (W / scale) : 0;
  const ty = ahead && sog > 0.3 ? ((v.boat.vy || 0) / sog) * 0.15 * (W / scale) : 0;
  a.x += (tx - a.x) * 0.08;
  a.y += (ty - a.y) * 0.08;
  cx += a.x;
  cy += a.y;
  if (big && pan) {
    // a dragged view stays inside the sea
    cx = Math.max(AREA.X0, Math.min(AREA.X0 + AREA.W, cx));
    cy = Math.max(0, Math.min(AREA.H, cy));
  }
  VIEW.set(canvas, { mode: `${big ? 1 : 0}|${span}|${small}|${W}x${H}`, cx, cy, scale, W, H, big });
  return { cx, cy, scale };
}

/** The view last drawn on this canvas ({cx, cy, scale, W, H, big}), or null (for the tests). */
export function chartViewOf(canvas) {
  const st = VIEW.get(canvas);
  return st ? { cx: st.cx, cy: st.cy, scale: st.scale, W: st.W, H: st.H, big: st.big } : null;
}

/** The view a click on the canvas is measured against: the one last drawn, or (before any drawing) the plain one. */
function viewForClick(canvas, v, big, W, H, span) {
  const st = VIEW.get(canvas);
  if (st && st.big === big && Math.abs(st.W - W) <= 1 && Math.abs(st.H - H) <= 1) {
    const expected = big ? (span ? Math.min(W, H) / span : Math.min(W / AREA.W, H / AREA.H)) : null;
    if (!big || Math.abs(st.scale - expected) < 1e-9) return st;
  }
  return viewOf(v, big, W, H, span);
}

/** World coordinates of a click on the chart canvas (CSS pixels). */
export function chartToWorld(canvas, v, big, px, py, span = null) {
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  const { cx, cy, scale } = viewForClick(canvas, v, big, W, H, span);
  return { x: (px - W / 2) / scale + cx, y: cy - (py - H / 2) / scale };
}

/** Canvas position (CSS pixels) of a world point (the inverse of chartToWorld). */
export function worldToChart(canvas, v, big, x, y, span = null) {
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  const { cx, cy, scale } = viewForClick(canvas, v, big, W, H, span);
  return { px: (x - cx) * scale + W / 2, py: H / 2 - (y - cy) * scale };
}

/** The navigation-zone line of a boat model (only small boats have one). */
function drawRangeLimit(ctx, modelId, toPx, W, label = false) {
  const r = BOATS[modelId] && BOATS[modelId].range;
  if (!r || r.maxY == null) return;
  const [, py] = toPx(0, r.maxY);
  if (py < -10 || py > ctx.canvas.height) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,150,120,0.9)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(0, py);
  ctx.lineTo(W, py);
  ctx.stroke();
  if (label) {
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,190,170,0.95)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${BOATS[modelId].name}の航行区域の境`, 6, py - 4);
  }
  ctx.restore();
}

const SPECIES_COLOR = { aji: '#ffd84d', sawara: '#ff8a5c', madai: '#ff6f91' };

/** Marker for an observation report: where and when it was seen (not where fish are now). */
export function drawReportMarker(ctx, r, px, py, label, small = false) {
  const col = r.species ? SPECIES_COLOR[r.species] : '#cfe3ea';
  const s = small ? 4 : 5.5;
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (r.kind === 'catch') ctx.arc(px, py, s, 0, Math.PI * 2), ctx.fill();
  else if (r.kind === 'echo') {
    ctx.arc(px, py, s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, s * 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (r.kind === 'sighting') {
    ctx.moveTo(px, py - s - 1);
    ctx.lineTo(px + s, py + s - 1);
    ctx.lineTo(px - s, py + s - 1);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.moveTo(px - s, py - s);
    ctx.lineTo(px + s, py + s);
    ctx.moveTo(px + s, py - s);
    ctx.lineTo(px - s, py + s);
    ctx.stroke();
  }
  if (label) {
    ctx.font = `${small ? 9 : 10}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(label, px + s + 3, py + 3);
  }
  ctx.restore();
}

function drawRoute(ctx, pts, toPx, style) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.width || 2;
  if (style.dash) ctx.setLineDash(style.dash);
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = toPx(p.x, p.y);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = style.color;
  pts.forEach((p, i) => {
    if (i === 0) return;
    const [x, y] = toPx(p.x, p.y);
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

/** The longline lying on the bottom: the hooks laid so far and the two end buoys. */
function drawLongline(ctx, line, toPx, label) {
  if (!line || !line.hooks.length) return;
  const down = line.hooks.filter((h) => !h.up);
  if (!down.length) return;
  line = { ...line, hooks: down };
  ctx.save();
  ctx.strokeStyle = '#ffc65c';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  line.hooks.forEach((h, i) => {
    const [x, y] = toPx(h.x, h.y);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const ends = [line.hooks[0], line.hooks[line.hooks.length - 1]];
  ends.forEach((h, i) => {
    if (i === 1 && line.hooks.length < 2) return;
    const [x, y] = toPx(h.x, h.y);
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd400';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 11);
    ctx.stroke();
    ctx.fillStyle = '#ffd400';
    ctx.fillRect(x, y - 11, 6, 4);
  });
  if (label) {
    const [x, y] = toPx(ends[0].x, ends[0].y);
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe0a0';
    ctx.fillText(label, x + 8, y + 12);
  }
  ctx.restore();
}

/**
 * Draw the chart at sea. opts: { big, dev, reports: [{r, label}], route: {points, live}, hint, line, lineLabel }
 */

/** 見張りの記号: what the player saw today (鳥山 ∧∧・ナブラ ○・潮目 点線・いい反応 金の点), fading over 30 minutes. */
function drawSights(ctx, sights, now, toPx, W, H, big) {
  for (const s of sights) {
    const age = now - s.t;
    if (age < 0 || age > 1800) continue;
    const [px, py] = toPx(s.x, s.y);
    if (px < -40 || py < -40 || px > W + 40 || py > H + 40) continue;
    ctx.save();
    ctx.globalAlpha = 1 - 0.65 * (age / 1800);
    if (s.kind === 'echo') {
      ctx.fillStyle = '#ffd84d';
      ctx.strokeStyle = 'rgba(10,16,30,0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (s.kind === 'shiome' && s.a && s.b) {
      const [ax, ay] = toPx(s.a.x, s.a.y);
      const [bx, by] = toPx(s.b.x, s.b.y);
      ctx.strokeStyle = '#bfefff';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    } else if (s.kind === 'birds') {
      ctx.strokeStyle = '#bfefff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const dx of [-7, 7]) {
        ctx.moveTo(px + dx - 6, py + 3);
        ctx.lineTo(px + dx, py - 4);
        ctx.lineTo(px + dx + 6, py + 3);
      }
      ctx.stroke();
      if (big) {
        ctx.fillStyle = '#bfefff';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('鳥山', px, py + 17);
      }
    } else {
      ctx.strokeStyle = '#bfefff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.stroke();
      for (const [dx, dy] of [[-10, -6], [10, -8], [0, 11]]) {
        ctx.beginPath();
        ctx.arc(px + dx, py + dy, 1.8, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (big) {
        ctx.fillStyle = '#bfefff';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ナブラ', px, py + 24);
      }
    }
    ctx.restore();
  }
  ctx.textAlign = 'left';
}

/** How many times the still layer was painted / the frame was drawn (for the tests and the performance readout). */
export const chartStats = { back: 0, front: 0, backMs: 0, frontMs: 0, marks: 0, circles: 0, noCache: false, noDev: false, legend: '' }; // (noCache / noDev: switches for measuring: ?chartcache=0 and ?chartdev=0)
const OBJ_IDS = new WeakMap();
let objSeq = 0;
/** A small number that stands for an object (so a changed picture or depth map changes the key of the layer). */
function objId(o) {
  if (!o) return 0;
  let id = OBJ_IDS.get(o);
  if (!id) OBJ_IDS.set(o, (id = ++objSeq));
  return id;
}

function paintBack(ctx, { v, staticMap, bathy, reports, saved, selected, big, W, H, viewW, cx, cy, scale, toPx, nTrack, layers }) {
  ctx.fillStyle = '#0a244e';
  ctx.fillRect(0, 0, W, H);
  // static map: map pixel (i,j) covers world x=X0+i*RES, y=AREA.H-j*RES
  const [ox, oy] = toPx(AREA.X0, AREA.H);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(staticMap, ox, oy, AREA.W * scale, AREA.H * scale);
  if (scale * RES > 1.5 && W / 2 / scale <= 4500) {
    // zoomed in: the 40 m cells would show as blocks — draw the part round the boat again, finer
    for (const t of nearTiles(cx, cy, W / 2 / scale)) {
      const [nx, ny] = toPx(t.x0, t.y1);
      ctx.drawImage(t.canvas, nx, ny, t.size * scale, t.size * scale);
    }
  }
  if (bathy) drawDepthMap(ctx, bathy, toPx, scale, W, H);

  ctx.font = `${big ? 13 : 10}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const l of CHART_LABELS) {
    const [px, py] = toPx(l.x, l.y);
    if (px < -80 || px > W + 80 || py < -14 || py > H + 14) continue; // off the picture: shaping the text is the costly part
    ctx.fillText(l.name, px, py);
  }
  drawRangeLimit(ctx, v.modelId, toPx, W);
  // port
  {
    const [px, py] = toPx(PORT.dock.x, PORT.dock.y);
    ctx.fillStyle = '#ffd25e';
    ctx.fillRect(px - 4, py - 4, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillText('港', px, py + 16);
  }
  // track (the part drawn before the last few points; the rest is drawn with the boat)
  if (nTrack > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < nTrack; i++) {
      const p = v.track[i];
      const [px, py] = toPx(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // (no automatic catch records on the chart: the player marks what matters with M)
  // marks: observation points with their time (not current fish positions)
  // (labels only on the enlarged chart, or when the player named the mark)
  ctx.textAlign = 'left';
  const off = (px, py) => px < -20 || py < -20 || px > W + 20 || py > H + 20;
  const items = [];
  for (const m of saved) {
    if (layers[m.cat || 'other'] === false) continue;
    const [px, py] = toPx(m.x, m.y);
    if (off(px, py)) continue;
    items.push({ m, px, py, old: true, label: big || m.name ? markTitle(m) : '', selected: selected === `s:${m.id}` });
  }
  for (const m of v.obs.marks) {
    if (m.kind === 'auto' ? layers.auto === false : layers.today === false || layers[m.cat || 'other'] === false) continue; // (today's marks: by 「今日打った印」 and by their kind)
    const [px, py] = toPx(m.x, m.y);
    if (off(px, py)) continue;
    if (m.kind === 'auto') {
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (big) {
        ctx.fillStyle = 'rgba(255,230,190,0.9)';
        ctx.fillText(fmtClock(m.t), px + 5, py + 11);
      }
      continue;
    }
    items.push({ m, px, py, old: false, label: big || m.name ? markTitle(m, true) : '', selected: selected === `v:${m.id}` });
  }
  // a wide view (5 km across or more): marks that would sit on one another (within 12 px) are drawn as one numbered circle; a tap on it
  // zooms in there
  const clusters = [];
  if (viewW / scale >= 5000 && items.length > 1) {
    for (const it of items) {
      const c = clusters.find((q) => Math.hypot(q.px - it.px, q.py - it.py) <= 12);
      if (c) c.items.push(it);
      else clusters.push({ px: it.px, py: it.py, items: [it] });
    }
  } else for (const it of items) clusters.push({ px: it.px, py: it.py, items: [it] });
  const found = [];
  for (const c of clusters) {
    if (c.items.length === 1) {
      const it = c.items[0];
      drawMarkSymbol(ctx, it.m, it.px, it.py, { old: it.old, label: it.label, selected: it.selected });
      continue;
    }
    const n = c.items.length;
    const x = c.items.reduce((a, it) => a + it.m.x, 0) / n;
    const y = c.items.reduce((a, it) => a + it.m.y, 0) / n;
    ctx.save();
    ctx.fillStyle = c.items.some((it) => !it.old) ? '#ffe14d' : '#d9b93a';
    ctx.strokeStyle = 'rgba(10,16,30,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c.px, c.py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0a1020';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(n), c.px, c.py + 4);
    ctx.restore();
    found.push({ wx: c.items[0].m.x, wy: c.items[0].m.y, x, y, n });
  }
  chartStats.marks = items.length;
  chartStats.circles = found.length;
  ctx.textAlign = 'left';
  // peers' observations (where and when they were made)
  if (layers.peers !== false) {
    for (const { r, label } of reports) {
      if (!r.spot) continue;
      const [px, py] = toPx(r.spot.x, r.spot.y);
      if (px < -40 || py < -20 || px > W + 40 || py > H + 20) continue;
      drawReportMarker(ctx, r, px, py, big ? label : '', !big);
    }
  }
  return found;
}

// ---- the chart is two layers (R9 段3): a still map layer, drawn wider than the view and moved with a CSS transform as the boat
// moves (no redraw), and a transparent front canvas with the boat, the arrow, the track end, the route and the texts, redrawn only when
// the boat has moved a pixel or something changed. The boat stays in the middle of the view.
let layoutTick = 0;
/** The page was laid out anew (panels moved or resized): the map layer's frame follows the front canvas again. */
export function chartLayoutChanged() {
  layoutTick++;
}
const MAP_PIXELS = 8e6; // device pixels of the map layer at most
const LAYERS = new WeakMap(); // front canvas -> {clip, map, key, mx, my, ...}

function layersOf(canvas) {
  let L = LAYERS.get(canvas);
  if (L) return L;
  const clip = document.createElement('div');
  clip.className = 'chart-clip';
  clip.style.cssText = 'position:absolute;overflow:hidden;pointer-events:none;border-radius:6px;background:#0a244e;z-index:0;margin:0;';
  const map = document.createElement('canvas');
  map.className = 'chart-map';
  map.setAttribute('aria-hidden', 'true');
  map.style.cssText = 'position:absolute;left:0;top:0;margin:0;border-radius:0;max-width:none;will-change:transform;pointer-events:none;aspect-ratio:auto;';
  clip.appendChild(map);
  canvas.parentNode.insertBefore(clip, canvas);
  L = { clip, map, key: '', mx: 0, my: 0, Wm: 0, Hm: 0, mapAt: 0, box: '', tf: '', fsig: '', fcx: NaN, fcy: NaN, fAt: 0, clusters: [] };
  LAYERS.set(canvas, L);
  return L;
}

/** The map layer's content, as a text: when it changes the layer is painted again. */
function mapKey({ W, H, dpr, scale, big, fullMap, bathy, staticMap, saved, selected, v, reports, nTrack, layers }) {
  return [chartStats.noCache ? Math.random() : 0, W, H, dpr, scale.toFixed(6), big ? 1 : 0, fullMap ? 1 : 0, fullMap ? 'full' : objId(bathy), objId(staticMap), saved.length, saved.map((m) => m.name || '').join('').length, selected || '', v.obs.marks.map((m) => `${m.id}${m.name || ''}${m.kind}`).join(','), reports.length, reports.map((q) => q.r.originId || q.r.id || '').join(','), nTrack, v.modelId, ['ne', 'gyogun', 'bait', 'other', 'today', 'auto', 'peers'].map((k) => (layers[k] === false ? 0 : 1)).join('')].join('|');
}

/**
 * Draw the chart. Returns true when something was painted (the map layer or the front), false when nothing had changed.
 */
export function drawChart(canvas, staticMap, v, { big = false, span = null, dev = false, reports = [], route = null, hint = '', line = null, lineLabel = '', lines = null, bathy = null, saved = [], selected = null, fullMap = false, smallSpan = 1300, layers = {}, pan = null, ahead = false, driftLine = null, driftStart = null } = {}) {
  if (!isShown(canvas)) return false; // not on screen (display:none): its size would read as 0
  const dpr = canvasDpr();
  // (the size comes from the ResizeObserver: asking the page for it in the middle of a frame lays it out on the spot)
  const os = observedSize(canvas);
  const cssW = os ? Math.round(os.w) : canvas.clientWidth || canvas.width; // (whole pixels, as clientWidth gives: the click conversions compare them)
  const cssH = os ? Math.round(os.h) : canvas.clientHeight || canvas.height;
  let painted = false;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    painted = true;
  }
  const W = cssW;
  const H = cssH;
  const { cx, cy, scale } = viewFor(canvas, v, big, W, H, span, smallSpan, pan, ahead);
  const L = layersOf(canvas);
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  // the clip box follows the front canvas (its place and size are set by the page's layout)
  // (its place is asked again only when the size changed or the page was laid out anew: see chartLayoutChanged)
  const boxSig = `${W}x${H}|${layoutTick}`;
  if (L.box !== boxSig) {
    L.box = boxSig;
    L.clip.style.left = `${canvas.offsetLeft}px`;
    L.clip.style.top = `${canvas.offsetTop}px`;
    L.clip.style.width = `${W}px`;
    L.clip.style.height = `${H}px`;
  }
  // ---- the map layer: wider than the view (f times), centred where the view was when it was painted
  const whole = big && !span; // the whole sea: the view never moves, no margin needed
  const f = whole ? 1 : Math.max(1.2, Math.min(1.6, Math.sqrt(MAP_PIXELS / (W * H * dpr * dpr))));
  const nTrack = Math.floor(v.track.length / 20) * 20;
  const key = `${mapKey({ W, H, dpr, scale, big, fullMap, bathy, staticMap, saved, selected, v, reports, nTrack, layers })}|${f.toFixed(3)}`;
  const m = (f - 1) / 2; // the margin on each side, as a share of the view
  const offX = Math.abs(cx - L.mx) * scale;
  const offY = Math.abs(cy - L.my) * scale;
  const soft = Math.max(0.5, Math.min(0.25, m - 0.05) * Math.min(W, H));
  const hard = Math.max(1, (m - 0.01) * Math.min(W, H));
  // the measured depths grow all the time while the sounder maps: a new tile is taken into the map layer at most once in 1.5 s
  const bv = !fullMap && bathy && bathy.layers ? bathy.version : 0;
  let repaint = key !== L.key || (bv !== L.bv && nowMs - L.mapAt >= 1500) || (nearVersion !== L.nv && nowMs - L.mapAt >= 300);
  if (!repaint && (offX > soft || offY > soft)) repaint = offX > hard || offY > hard || nowMs - L.mapAt >= 2000; // (at most once in 2 s while the margin lasts)
  if (repaint) {
    const Wm = Math.ceil(W * f);
    const Hm = Math.ceil(H * f);
    // a huge view: the map layer is painted at a lower resolution rather than not at all
    const lr = Math.min(1, Math.sqrt(MAP_PIXELS / (Wm * Hm * dpr * dpr)));
    const pw = Math.max(1, Math.round(Wm * dpr * lr));
    const ph = Math.max(1, Math.round(Hm * dpr * lr));
    if (L.map.width !== pw || L.map.height !== ph) {
      L.map.width = pw;
      L.map.height = ph;
    }
    L.map.style.width = `${Wm}px`;
    L.map.style.height = `${Hm}px`;
    L.Wm = Wm;
    L.Hm = Hm;
    L.mx = cx;
    L.my = cy;
    L.key = key;
    L.bv = bv;
    L.nv = nearVersion; // (taken before painting: tiles made by this paint make the next one come, until all are made)
    L.mapAt = nowMs;
    const toPxM = (x, y) => [(x - cx) * scale + Wm / 2, Hm / 2 - (y - cy) * scale];
    let mb = bathy;
    if (fullMap) mb = fullBathy(cx - Wm / 2 / scale, cy - Hm / 2 / scale, cx + Wm / 2 / scale, cy + Hm / 2 / scale);
    const mctx = L.map.getContext('2d');
    mctx.setTransform(pw / Wm, 0, 0, ph / Hm, 0, 0);
    chartStats.back++;
    const tB = nowMs;
    L.clusters = paintBack(mctx, { v, staticMap, bathy: mb, reports, saved, selected, big, W: Wm, H: Hm, viewW: W, cx, cy, scale, toPx: toPxM, nTrack, layers });
    CLUSTERS.set(canvas, L.clusters);
    chartStats.backMs += (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tB;
    painted = true;
  }
  // moving the layer under the view is all it takes when the boat has moved
  const tx = Math.round(W / 2 - L.Wm / 2 + (L.mx - cx) * scale);
  const ty = Math.round(H / 2 - L.Hm / 2 - (L.my - cy) * scale);
  const tf = `translate(${tx}px,${ty}px)`;
  if (L.tf !== tf) {
    L.tf = tf;
    L.map.style.transform = tf;
  }
  // ---- the front: only when the boat has moved a pixel or turned, or something it shows has changed (and at least once a second)
  const sog = Math.hypot(v.boat.vx || 0, v.boat.vy || 0);
  const lineKey = lines ? lines.map((l) => `${l.label}${l.line.hooks.length}${l.line.hooks.filter((h) => h.up).length}`).join(',') : line ? `${line.hooks.length}` : '';
  const rk = route ? `${route.points.length}:${route.points.length ? `${Math.round(route.points[route.points.length - 1].x)},${Math.round(route.points[route.points.length - 1].y)}` : ''}:${route.live ? 1 : 0}` : '';
  const fsig = [W, H, dpr, big ? 1 : 0, span, smallSpan, dev ? 1 : 0, Math.round((v.boat.heading * 180) / Math.PI / 2), Math.round(sog * 20), v.track.length, rk, lineKey, lineLabel, hint, selected || '', fullMap ? 1 : 0, saved.length, v.obs.marks.length, v.sights ? v.sights.length : 0, driftLine ? `${Math.round(driftLine[driftLine.length - 1].x * scale)},${Math.round(driftLine[driftLine.length - 1].y * scale)}` : '', driftStart ? `${driftStart.x},${driftStart.y}` : ''].join('|');
  const moved = Math.abs(cx - L.fcx) * scale >= 1 || Math.abs(cy - L.fcy) * scale >= 1 || Math.abs(v.boat.x - L.fbx) * scale >= 1 || Math.abs(v.boat.y - L.fby) * scale >= 1;
  if (!(fsig !== L.fsig || moved || nowMs - L.fAt >= 1000 || painted)) return false;
  L.fsig = fsig;
  L.fcx = cx;
  L.fcy = cy;
  L.fbx = v.boat.x;
  L.fby = v.boat.y;
  L.fAt = nowMs;
  const tF = nowMs;
  const ctx = canvas.getContext('2d');
  const toPx = (x, y) => [(x - cx) * scale + W / 2, H / 2 - (y - cy) * scale];
  chartStats.front++;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `${big ? 13 : 10}px sans-serif`;
  ctx.textAlign = 'left';
  // the edge of the sailing area: its name (the line itself is on the map layer)
  {
    const r = BOATS[v.modelId] && BOATS[v.modelId].range;
    if (r && r.maxY != null) {
      const [, py] = toPx(0, r.maxY);
      if (py > -10 && py < H + 10) {
        ctx.fillStyle = 'rgba(255,190,170,0.95)';
        ctx.font = `${big ? 11 : 10}px sans-serif`;
        ctx.fillText(`${BOATS[v.modelId].name}の航行区域の境`, 6, py - 4);
        ctx.font = `${big ? 13 : 10}px sans-serif`;
      }
    }
  }
  // 流され方の予想: the line the boat would take with the engine stopped (3 minutes), and the place to stop over a reef
  if (driftLine && driftLine.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    driftLine.forEach((p, i) => {
      const [px, py] = toPx(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    const e = driftLine[driftLine.length - 1];
    const [ex, ey] = toPx(e.x, e.y);
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#ffe9a0';
    ctx.fillText(`${Math.round((e.t - driftLine[0].t) / 60)}分`, ex + 6, ey + 3);
    ctx.restore();
  }
  if (driftStart) {
    const [sx2, sy2] = toPx(driftStart.x, driftStart.y);
    const [tx2, ty2] = toPx(driftStart.tx, driftStart.ty);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,225,77,0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(sx2, sy2);
    ctx.lineTo(tx2, ty2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx2 - 6, sy2);
    ctx.lineTo(sx2 + 6, sy2);
    ctx.moveTo(sx2, sy2 - 6);
    ctx.lineTo(sx2, sy2 + 6);
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.font = '11px sans-serif';
    ctx.fillText('ここで止めて流す', sx2 + 9, sy2 - 6);
    ctx.restore();
  }
  if (v.sights && v.sights.length) drawSights(ctx, v.sights, v.world.time, toPx, W, H, big);
  // track: the newest points, joined to the part in the map layer, and on to the boat
  if (v.track.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const from = Math.max(0, nTrack - 1);
    v.track.slice(from).forEach((p, i) => {
      const [px, py] = toPx(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    const [bx, by] = toPx(v.boat.x, v.boat.y);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  // trolling route / where the longline would be laid (planned or being run)
  if (route) drawRoute(ctx, route.points, toPx, route.live ? { color: '#7cf2d6', width: 2.5 } : { color: route.color || 'rgba(124,242,214,0.85)', dash: [6, 4] });
  // every longline in the water, each with its number and state (several lines: R07)
  if (lines) for (const l of lines) drawLongline(ctx, l.line, toPx, l.label);
  else if (line) drawLongline(ctx, line, toPx, lineLabel);
  // dev overlay
  if (dev && !chartStats.noDev) {
    ctx.strokeStyle = '#ff5cf0';
    ctx.fillStyle = '#ffb3f6';
    for (const st of STRUCTURES) {
      const [px, py] = toPx(st.x, st.y);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3, st.r * scale), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(`開発表示:${STRUCTURE_LABEL[st.kind]}`, px + 5, py + 12);
    }
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#ff5c5c';
    ctx.fillStyle = '#ff9b9b';
    for (const s of v.world.schools) {
      const c = schoolCenter(s, v.world.time);
      const [px, py] = toPx(c.x, c.y);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3, 2 * s.sigmaH * scale), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(`開発表示:${schoolTotal(s)}`, px + 6, py);
    }
    ctx.setLineDash([]);
  }
  // boat: the white hull points where the bow is; the bold yellow arrow shows where
  // the boat is actually moving over the ground (under way or drifting with tide and wind)
  if (sog >= 0.04) {
    const [px, py] = toPx(v.boat.x, v.boat.y);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(v.boat.vx, v.boat.vy));
    // longer when faster (a slow drift still shows clearly)
    const hl = (big ? 34 : 28) + Math.min(1, sog / 4) * (big ? 34 : 26);
    const shaft = () => {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, -hl + 6);
      ctx.stroke();
    };
    const head = () => {
      ctx.beginPath();
      ctx.moveTo(0, -hl - 10);
      ctx.lineTo(9, -hl + 6);
      ctx.lineTo(-9, -hl + 6);
      ctx.closePath();
    };
    // dark outline first so the arrow stands out on light shallow water too
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 7.5;
    shaft();
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 3;
    head();
    ctx.stroke();
    ctx.strokeStyle = '#ffd84d';
    ctx.lineWidth = 4.5;
    shaft();
    ctx.fillStyle = '#ffd84d';
    head();
    ctx.fill();
    ctx.restore();
  }
  {
    // the boat itself, bow pointed
    const [px, py] = toPx(v.boat.x, v.boat.y);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(v.boat.heading);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0b2236';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(6, -2);
    ctx.lineTo(5, 8);
    ctx.lineTo(-5, 8);
    ctx.lineTo(-6, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // scale bar
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.textAlign = 'left';
  const bar = big ? (span && span <= 1000 ? 100 : span && span <= 2000 ? 200 : 500) : 200;
  ctx.fillRect(8, H - 12, bar * scale, 2);
  ctx.fillText(`${bar}m`, 8, H - 16);
  ctx.textAlign = 'right';
  ctx.fillText('N↑', W - 6, 14);
  // boat speed, large, top left: how fast the boat moves over the ground, under way or drifting alike
  const sp = `船速 ${(sog * 1.944).toFixed(1)}kt`;
  ctx.textAlign = 'left';
  ctx.font = `bold ${big ? 20 : 16}px sans-serif`;
  const spW = ctx.measureText(sp).width;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(6, 6, spW + 14, big ? 30 : 25);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sp, 13, big ? 28 : 24);
  if ((bathy || fullMap) && big) drawDepthLegend(ctx, W, H, fullMap ? 'map' : bathy.mode === 'points' ? 'points' : 'filled');
  const hintY = 6 + (big ? 30 : 25) + 4;
  if (hint && !big) {
    ctx.textAlign = 'left';
    // shrink the hint until it fits the chart's width (narrow phones)
    let fs = big ? 13 : 10;
    ctx.font = `${fs}px sans-serif`;
    while (fs > 8 && ctx.measureText(hint).width + 24 > W) {
      fs -= 0.5;
      ctx.font = `${fs}px sans-serif`;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(hint).width + 12;
    ctx.fillRect(6, hintY, w, big ? 22 : 16);
    ctx.fillStyle = '#bff7ea';
    ctx.fillText(hint, 12, hintY + (big ? 16 : 12));
  }
  chartStats.frontMs += (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tF;
  return true;
}

/** Port briefing chart: whole area, candidates, peers' observations and own operation spots. */
/**
 * 今日の海の答え合わせの地図: the still map of the sea with the day's best spots (near: green, far: orange, numbered) and where
 * the player fished (yellow dots). The view fits the near spots, the port and the player's spots; a far spot outside it is
 * shown as an arrow on the edge with its number.
 */
export function drawReviewChart(canvas, staticMap, review, opSpots = []) {
  if (!canvas || !isShown(canvas)) return;
  const dpr = canvasDpr();
  const cssW = canvas.clientWidth || canvas.width;
  const cssH = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = cssW;
  const H = cssH;
  const spots = (review && review.spots) || [];
  const pts = [PORT.dock, ...spots.filter((p) => p.zone === 'near'), ...opSpots];
  let box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const p of pts) box = { x0: Math.min(box.x0, p.x), x1: Math.max(box.x1, p.x), y0: Math.min(box.y0, p.y), y1: Math.max(box.y1, p.y) };
  const pad = 600;
  box = { x0: box.x0 - pad, x1: box.x1 + pad, y0: box.y0 - pad, y1: box.y1 + pad };
  // at least 4 km wide so a lone spot does not zoom in absurdly
  const minW = 4000;
  if (box.x1 - box.x0 < minW) {
    const c = (box.x0 + box.x1) / 2;
    box.x0 = c - minW / 2;
    box.x1 = c + minW / 2;
  }
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  const scale = Math.min(W / bw, H / bh);
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const toPx = (x, y) => [W / 2 + (x - cx) * scale, H / 2 - (y - cy) * scale];
  ctx.fillStyle = '#0a244e';
  ctx.fillRect(0, 0, W, H);
  const [sx, sy] = toPx(AREA.X0, AREA.H);
  ctx.drawImage(staticMap, sx, sy, AREA.W * scale, AREA.H * scale);
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (const l of CHART_LABELS) {
    const [px, py] = toPx(l.x, l.y);
    if (px > 0 && px < W && py > 0 && py < H) ctx.fillText(l.name, px, py - 12);
  }
  const [hx, hy] = toPx(PORT.dock.x, PORT.dock.y);
  ctx.fillStyle = '#ffd25e';
  ctx.fillRect(hx - 4, hy - 8, 8, 8);
  ctx.fillStyle = '#ffe14d';
  for (const o of opSpots) {
    const [px, py] = toPx(o.x, o.y);
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textBaseline = 'middle';
  spots.forEach((p, i) => {
    const colour = p.zone === 'near' ? '#35c9a8' : '#ff8a5c';
    let [px, py] = toPx(p.x, p.y);
    const m = 12;
    const inside = px >= m && px <= W - m && py >= m && py <= H - m;
    if (inside) {
      ctx.fillStyle = colour;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // out of view: an arrow on the edge, towards the spot
      const ang = Math.atan2(py - H / 2, px - W / 2);
      px = Math.max(m, Math.min(W - m, px));
      py = Math.max(m, Math.min(H - m, py));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#04202a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(String(i + 1), inside ? px : px - Math.cos(0) * 0, py);
  });
}

export function drawBriefingChart(canvas, staticMap, { candidates = [], reports = [], boatModel = null, bathy = null, marks = [], selected = null, fullMap = false, view = 'home' }) {
  if (!isShown(canvas)) return; // not on screen (display:none): its size would read as 0
  const dpr = canvasDpr();
  const cssW = canvas.clientWidth || canvas.width;
  const cssH = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = cssW;
  const H = cssH;
  // the part of the sea the boat can reach, and every candidate and own mark, fitted and centred
  const range = boatModel && BOATS[boatModel] && BOATS[boatModel].range;
  // 段7: a boat with a limit sees the harbour front ('home'), the bay ('bay') or the whole coast ('coast')
  // (PLAN_R15 段4: the frame is the view's own, in x and y — 港前 reaches 沖の瀬, 湾内 the bay up to 西の大瀬, 岸沿い the whole coast to 東の漁礁群)
  const VIEW_BOX = { home: [-300, 3300, 4700], bay: [-4000, 7600, 10300], coast: [-8800, 10900, 10300] };
  const [vx0, vx1, vy1] = VIEW_BOX[view] || VIEW_BOX.home;
  const limited = !!(range && range.maxY != null);
  let box = limited ? { x0: vx0, x1: vx1, y0: 0, y1: vy1 } : { x0: AREA.X0, x1: AREA.X0 + AREA.W, y0: 0, y1: AREA.H };
  if (!limited) {
    for (const p of [...candidates.map((c) => c.point || c.spot).filter(Boolean), ...marks]) {
      if (p.x == null) continue;
      box = { x0: Math.min(box.x0, p.x - 300), x1: Math.max(box.x1, p.x + 300), y0: Math.min(box.y0, p.y - 300), y1: Math.max(box.y1, p.y + 300) };
    }
  }
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  const scale = Math.min(W / bw, H / bh);
  const ox = (W - bw * scale) / 2 - box.x0 * scale;
  const oy = (H - bh * scale) / 2 + box.y1 * scale - AREA.H * scale;
  const toPx = (x, y) => [ox + x * scale, oy + (AREA.H - y) * scale];
  ctx.fillStyle = '#0a244e';
  ctx.fillRect(0, 0, W, H);
  const [sx, sy] = toPx(AREA.X0, AREA.H);
  ctx.drawImage(staticMap, sx, sy, AREA.W * scale, AREA.H * scale);
  if (fullMap) bathy = fullBathy(-ox / scale, AREA.H - (H - oy) / scale, (W - ox) / scale, AREA.H + oy / scale);
  if (bathy) drawDepthMap(ctx, bathy, toPx, scale, W, H, { labels: false });
  if (boatModel) drawRangeLimit(ctx, boatModel, toPx, W, true);
  // (the place names are written last, where nothing else is: see below)
  const small = W < 300;
  const placed = [];
  const [hx, hy] = toPx(PORT.dock.x, PORT.dock.y);
  ctx.fillStyle = '#ffd25e';
  ctx.fillRect(hx - 4, hy - 8, 8, 8);
  for (const { r, label } of reports) {
    if (!r.spot) continue;
    const [px, py] = toPx(r.spot.x, r.spot.y);
    drawReportMarker(ctx, r, px, py, small ? '' : label, true);
    placed.push([px - 9, py - 9, px + 9, py + 9]);
  }
  // the player's own marks (names only when given, to keep the chart readable)
  for (const m of marks) {
    const [px, py] = toPx(m.x, m.y);
    drawMarkSymbol(ctx, m, px, py, { old: true, label: !small && (m.name || selected === `s:${m.id}`) ? markTitle(m) : '', selected: selected === `s:${m.id}` });
    placed.push([px - 8, py - 8, px + 8, py + 8]);
  }
  for (const c of candidates) {
    if (!c.spot) continue;
    const [px, py] = toPx(c.spot.x, c.spot.y);
    ctx.strokeStyle = c.feasible.ok ? '#7cf2d6' : '#f2b45a';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(px, py, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(6,20,33,0.85)';
    ctx.beginPath();
    ctx.arc(px - 16, py - 16, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.letter, px - 16, py - 12);
    placed.push([px - 26, py - 26, px + 26, py + 26]);
  }
  // the place names: only as many as fit without lying on each other or on a marker (the small chart shows a few)
  ctx.font = `${small ? 9 : 11}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  placed.push([hx - 8, hy - 12, hx + 8, hy + 4]);
  let shown = 0;
  const maxLabels = small ? 7 : 16;
  const FIRST = ['黒瀬', '西の漁礁', '二子瀬', '東の砂場', '東の深み', '烏帽子瀬', '松原沖', '辰の瀬', '沖の大型魚礁', '南西の浅瀬'];
  const labels = [...FIRST.map((n) => CHART_LABELS.find((l) => l.name === n)).filter(Boolean), ...CHART_LABELS.filter((l) => !FIRST.includes(l.name))];
  for (const l of labels) {
    if (shown >= maxLabels) break;
    const [px, py] = toPx(l.x, l.y);
    const tw = ctx.measureText(l.name).width;
    const box = [px - tw / 2 - 2, py - 22, px + tw / 2 + 2, py - 10];
    if (box[0] < 2 || box[2] > W - 2 || box[1] < 2 || box[3] > H - 2) continue;
    if (placed.some((q) => box[0] < q[2] && q[0] < box[2] && box[1] < q[3] && q[1] < box[3])) continue;
    placed.push(box);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(6,20,33,0.75)';
    ctx.strokeText(l.name, px, py - 12);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(l.name, px, py - 12);
    shown++;
  }
}
