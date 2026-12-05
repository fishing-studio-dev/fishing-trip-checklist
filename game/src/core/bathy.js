// Depth mapping (自作海底図): depths measured by a mapping sounder are
// remembered on a 10 m grid, across days. Only what the player's own sounder
// measured is stored — the printed chart is never filled in for them.
// Runtime form: { cells: { [cellIndex]: byte } } (byte = depth × 2, 1..255;
// 0 = not measured). Saved form (profile): { res, tiles: { 'tx,ty': base64 } }.
import { AREA } from './data.js';
import { FILL_GAP } from './fillGaps.js';

export const RES = 10; // m per cell
export const TILE = 10; // cells per tile side (100 m)
// cells are counted from the west edge (x = AREA.X0); saved tiles keep the
// absolute cell column (floor(x / RES), negative in the west) so maps saved
// before the sea grew stay where they were
export const NX = Math.ceil(AREA.W / RES);
export const NY = Math.ceil(AREA.H / RES);
export const I0 = Math.round(-AREA.X0 / RES);

export function cellIndex(x, y) {
  const i = Math.floor(x / RES) + I0;
  const j = Math.floor(y / RES);
  if (i < 0 || j < 0 || i >= NX || j >= NY) return -1;
  return j * NX + i;
}

export function cellCenter(idx) {
  return { x: ((idx % NX) - I0) * RES + RES / 2, y: Math.floor(idx / NX) * RES + RES / 2 };
}

/** Cells of a voyage saved before the sea grew (300 columns from x = 0) → today's cells. */
export function remapOldCells(cells, oldNX = 300) {
  const out = {};
  for (const [k, b] of Object.entries(cells || {})) {
    const idx = Number(k);
    out[Math.floor(idx / oldNX) * NX + (idx % oldNX) + I0] = b;
  }
  return out;
}

export function emptyBathy() {
  return { res: RES, tiles: {} };
}

// 描き直しの印: the chart draws the measured depths in tiles of CHART_TILE cells and redraws only the tiles whose cells changed.
// Which tiles changed is kept beside the cells object (not in it: the cells are saved), by recordDepth.
export const CHART_TILE = 64;
const DIRTY = new WeakMap();
/** The chart tiles ('ti,tj') whose picture a cell can change: its own, and the neighbours within reach of the gap filling. */
export function tilesTouched(idx) {
  const i = idx % NX;
  const j = Math.floor(idx / NX);
  const ti = Math.floor(i / CHART_TILE);
  const tj = Math.floor(j / CHART_TILE);
  const a = i % CHART_TILE;
  const b = j % CHART_TILE;
  const di = a <= FILL_GAP ? -1 : a >= CHART_TILE - FILL_GAP ? 1 : 0;
  const dj = b <= FILL_GAP ? -1 : b >= CHART_TILE - FILL_GAP ? 1 : 0;
  const out = [`${ti},${tj}`];
  if (di) out.push(`${ti + di},${tj}`);
  if (dj) out.push(`${ti},${tj + dj}`);
  if (di && dj) out.push(`${ti + di},${tj + dj}`);
  return out;
}
function markDirty(cells, idx) {
  let set = DIRTY.get(cells);
  if (!set) DIRTY.set(cells, (set = new Set()));
  for (const k of tilesTouched(idx)) set.add(k);
}
/** The chart tiles ('ti,tj') whose cells changed since the last call (and forget them). */
export function takeDirty(cells) {
  const set = DIRTY.get(cells);
  if (!set || !set.size) return [];
  const out = [...set];
  set.clear();
  return out;
}

/** Record one measured depth (voyage cells: plain object, JSON-ready). */
export function recordDepth(cells, x, y, depth) {
  const idx = cellIndex(x, y);
  if (idx < 0 || !(depth > 0)) return false;
  const b = Math.max(1, Math.min(255, Math.round(depth * 2)));
  const was = cells[idx];
  cells[idx] = b;
  if (was !== b) markDirty(cells, idx);
  return was !== b;
}

export function depthOfByte(b) {
  return b ? b / 2 : null;
}

const b64 = {
  enc: (bytes) => globalThis.btoa(String.fromCharCode(...bytes)),
  dec: (s) => Uint8Array.from(globalThis.atob(s), (c) => c.charCodeAt(0)),
};

/** Saved tiles -> runtime cells (only measured cells). */
export function cellsFromBathy(bathy) {
  const cells = {};
  if (!bathy || !bathy.tiles) return cells;
  for (const [key, s] of Object.entries(bathy.tiles)) {
    const [tx, ty] = key.split(',').map(Number);
    const bytes = b64.dec(s);
    for (let k = 0; k < bytes.length; k++) {
      if (!bytes[k]) continue;
      const i = tx * TILE + (k % TILE) + I0;
      const j = ty * TILE + Math.floor(k / TILE);
      if (i >= 0 && i < NX && j >= 0 && j < NY) cells[j * NX + i] = bytes[k];
    }
  }
  return cells;
}

/** Merge a voyage's measured cells into the saved map; returns a new bathy object. */
export function mergeBathy(bathy, cells) {
  const out = { res: RES, tiles: { ...((bathy && bathy.tiles) || {}) } };
  const byTile = new Map();
  for (const [k, b] of Object.entries(cells || {})) {
    const idx = Number(k);
    const i = (idx % NX) - I0; // the absolute column
    const j = Math.floor(idx / NX);
    const key = `${Math.floor(i / TILE)},${Math.floor(j / TILE)}`;
    if (!byTile.has(key)) byTile.set(key, out.tiles[key] ? b64.dec(out.tiles[key]) : new Uint8Array(TILE * TILE));
    byTile.get(key)[(j % TILE) * TILE + (((i % TILE) + TILE) % TILE)] = b;
  }
  for (const [key, bytes] of byTile) out.tiles[key] = b64.enc(bytes);
  return out;
}

export function bathyCellCount(bathy) {
  return Object.keys(cellsFromBathy(bathy)).length;
}
