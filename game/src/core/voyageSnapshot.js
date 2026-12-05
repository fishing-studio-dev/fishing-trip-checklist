// Saving a voyage at sea and picking it up again (海上での途中保存).
// The whole voyage is plain data (world counts, RNG state, boat, operation,
// longline, sounder history), so a snapshot restores it exactly: continuing a
// restored voyage gives the same sea, catch and logs as never having stopped.
// Sounder history keeps only its newest columns (what the screen and the
// automatic tana reading need); everything else is kept whole.
import { hashString } from './rng.js';
import { unpackText } from './pack.js';
import { mergeBathy, cellsFromBathy } from './bathy.js';
import { EQUIPMENT } from './data.js';
import { reviveSonar } from './sonar.js';

export const SNAPSHOT_VERSION = 1;
const KEEP_COLS = 40;
const KEEP_LOW = 20; // the low frequency's newest columns (the automatic tana reads the last six)

function encodeCol(c) {
  return { ...c, bins: Array.from(c.bins) };
}
function decodeCol(c) {
  return { ...c, bins: Uint8Array.from(c.bins) };
}

/** The voyage as the plain object that is written out (the instrument history packed, the track in whole metres, the depths as tiles). */
function snapshotBody(v) {
  const obs = { ...v.obs, low: (v.obs.low || []).slice(-KEEP_LOW).map(encodeCol), cols: v.obs.cols.slice(-KEEP_COLS).map(encodeCol), side: (v.obs.side || []).slice(-KEEP_COLS).map((c) => ({ t: c.t, vals: Array.from(c.vals), x: c.x, y: c.y, h: c.h })) };
  // the track is only drawn on the chart: whole metres are enough
  const track = v.track.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), t: Math.round(p.t) }));
  // measured depths: packed as map tiles (compact)
  const bathy = { tiles: mergeBathy(null, (v.bathy && v.bathy.cells) || {}).tiles };
  // the sonar's picture is not saved (it fills again within a turn); only its settings are
  const sonar = v.sonar ? { ...v.sonar, data: [] } : null;
  return { ...v, obs, track, bathy, sonar };
}

/**
 * The stored text of the voyage, made with one JSON pass (the page saves every few seconds, and each extra copy of a
 * 250 KB voyage is a hitch on a phone). Same content as snapshotVoyage; the checksum is of the same data text.
 */
export function snapshotVoyageRaw(v, savedAt = new Date().toISOString()) {
  const body = JSON.stringify(snapshotBody(v));
  return `{"format":"ryoshi-game-voyage","version":${SNAPSHOT_VERSION},"voyageId":${JSON.stringify(v.id)},"day":${JSON.stringify(v.day)},"savedAt":${JSON.stringify(savedAt)},"checksum":${JSON.stringify(hashString(body))},"data":${body}}`;
}

/** A JSON-ready copy of the voyage (with a checksum). */
export function snapshotVoyage(v, savedAt = new Date().toISOString()) {
  const data = JSON.parse(JSON.stringify(snapshotBody(v)));
  const body = JSON.stringify(data);
  return { format: 'ryoshi-game-voyage', version: SNAPSHOT_VERSION, voyageId: v.id, day: v.day, savedAt, checksum: hashString(body), data };
}

/** Check a stored snapshot against the profile's open voyage. Returns {ok, voyage} or {ok:false, reason}. */
export function restoreVoyage(raw, activeVoyage) {
  let snap;
  try {
    snap = typeof raw === 'string' ? JSON.parse(unpackText(raw)) : raw;
  } catch {
    return { ok: false, reason: '海上の保存データを読めません' };
  }
  if (!snap || snap.format !== 'ryoshi-game-voyage') return { ok: false, reason: '海上の保存データの形式が違います' };
  if (snap.version !== SNAPSHOT_VERSION) return { ok: false, reason: '海上の保存データの版が違います' };
  if (!activeVoyage || snap.voyageId !== activeVoyage.id || snap.day !== activeVoyage.day) return { ok: false, reason: '今の航海の保存データではありません' };
  if (hashString(JSON.stringify(snap.data)) !== snap.checksum) return { ok: false, reason: '海上の保存データが壊れています' };
  const v = JSON.parse(JSON.stringify(snap.data));
  v.obs.cols = v.obs.cols.map(decodeCol);
  v.obs.side = (v.obs.side || []).map((c) => ({ t: c.t, vals: Uint8Array.from(c.vals), x: c.x, y: c.y, h: c.h }));
  v.obs.low = (v.obs.low || []).map(decodeCol); // (a save of an earlier shape has none: it fills again within a few seconds)
  v.bathy = { cells: cellsFromBathy(v.bathy) };
  // the sonar: the settings come back, the picture starts empty (saves of an earlier shape are read the same way)
  if (v.sonar && v.equip && v.equip.sonarId && EQUIPMENT[v.equip.sonarId]) v.sonar = reviveSonar(v.sonar, EQUIPMENT[v.equip.sonarId].sonar);
  if (!v.tanaPref) v.tanaPref = {}; // voyages saved before 棚の指定
  // the longlines: `line` is one of `lines` (JSON copies them apart — join them again).
  // Voyages saved before several lines kept only `line`.
  if (!Array.isArray(v.lines)) v.lines = v.line ? [v.line] : [];
  if (v.line) {
    const same = v.lines.findIndex((l) => l.id === v.line.id);
    if (same >= 0) v.line = v.lines[same];
    else v.lines.push(v.line);
  }
  return { ok: true, voyage: v, savedAt: snap.savedAt };
}
