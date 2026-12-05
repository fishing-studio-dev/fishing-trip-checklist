// The sounder screen's pure parts (no DOM): where things sit on the picture, the scale steps, and (PLAN_R16B 段2 on) the
// settings and their commands. Everything here only changes how the picture is drawn; nothing reaches the simulation.
import { hashFloat } from '../core/rng.js';

/** Narrower than this the picture keeps its old plain layout (no header band, colour bar or A-scope): phones. */
export const SOUNDER_WIDE = 220;

/**
 * Where the parts of the sounder canvas sit (css px). PC (220 px or wider): a header band of figures on top, a strip of
 * minute marks under it, a colour bar down the left edge, the picture, the A-scope (this ping alone) and the depth scale
 * on the right. Narrow: just the picture and the scale.
 */
export function sounderLayout(cssW, cssH) {
  const wide = cssW >= SOUNDER_WIDE;
  const L = wide
    ? { header: 14, minute: 3, bar: 8, ascope: 22, scale: 34 }
    : { header: 0, minute: 0, bar: 0, ascope: 0, scale: 34 };
  L.plotX = L.bar;
  L.plotY = L.header + L.minute;
  L.plotW = Math.max(60, Math.floor(cssW - L.bar - L.ascope - L.scale));
  L.plotH = Math.max(1, Math.floor(cssH - L.plotY));
  return L;
}

/** The depth scale's step (m): 10 up to a 60 m range, 20 up to 120 m, 50 beyond. */
export function scaleStep(range) {
  return range <= 60 ? 10 : range <= 120 ? 20 : 50;
}

// ---- the settings (PLAN_R16B 段2). They change how the picture is drawn, never what the sounder records. ----

/** What the knobs read when nothing was touched: the range follows the depth, the gain is the middle, no zoom. */
export const SOUNDER_SET_DEFAULT = Object.freeze({ gain: 5, rangeMode: 'auto', range: 60, shift: 0, speed: 1, wl: false, zoom: 'off', span: 10, mz: 20, freq: 'main' });

/** The ranges the buttons step through (m). */
export const SOUNDER_RANGES = Object.freeze([10, 20, 30, 40, 60, 80, 100, 150, 200, 250]);
const SPEEDS = [0.5, 1, 2];
const ZOOMS = ['off', 'bl', 'bz', 'mz'];
const SPANS = [5, 10, 20];
const FREQS = ['main', 'low', 'dual'];
const SHIFT_STEP = 10;

/**
 * The 256-entry table that turns a stored echo value into the shown one for a gain 0..10 (5 = unchanged).
 * v' = 1 - (1 - v)^m with m = 2^((g-5)/2): the same as multiplying the echo strength constant of the echo formula
 * 1 - exp(-rho K) by m, so a higher gain brings out weak echoes and the noise with them.
 */
export function gainLut(g) {
  const m = 2 ** ((g - 5) / 2);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = i === 0 ? 0 : i === 255 ? 255 : Math.round((1 - (1 - i / 255) ** m) * 255);
  return lut;
}

const clampInt = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.round(x)));
const nextIn = (list, x) => list[(list.indexOf(x) + 1) % list.length];

/** The most the range buttons may reach on a sounder that sees down to maxRange. */
function rangeCap(maxRange) {
  let cap = SOUNDER_RANGES[0];
  for (const r of SOUNDER_RANGES) if (r <= maxRange) cap = r;
  return cap;
}

/**
 * The settings after a command (the old object is not changed). ctx = { autoRange, maxRange, hasLow, bottom }: the range
 * the automatic mode shows now, the deepest range this sounder has, whether it has a low frequency, and the bottom of what
 * is shown (shift + range). It takes no voyage: no setting can reach the simulation.
 */
export function sounderCommand(set, cmd, ctx = {}) {
  const s = { ...set };
  const maxRange = ctx.maxRange || 250;
  const cap = rangeCap(maxRange);
  const shown = set.rangeMode === 'auto' ? ctx.autoRange || set.range : set.range;
  const bottomShown = ctx.bottom != null ? ctx.bottom : set.rangeMode === 'auto' ? shown : set.shift + set.range; // the bottom of the picture (m)
  const fitShift = () => {
    s.shift = clampInt(s.shift, 0, Math.max(0, maxRange - s.range));
    s.shift = Math.round(s.shift / SHIFT_STEP) * SHIFT_STEP;
  };
  switch (cmd) {
    case 'gainUp':
      s.gain = clampInt(set.gain + 1, 0, 10);
      break;
    case 'gainDown':
      s.gain = clampInt(set.gain - 1, 0, 10);
      break;
    case 'rangeUp': {
      const next = SOUNDER_RANGES.find((r) => r > shown && r <= cap);
      s.rangeMode = 'manual';
      s.range = next || Math.min(shown, cap);
      fitShift();
      break;
    }
    case 'rangeDown': {
      let next = SOUNDER_RANGES[0];
      for (const r of SOUNDER_RANGES) if (r < shown) next = r;
      s.rangeMode = 'manual';
      s.range = next;
      fitShift();
      break;
    }
    case 'rangeAuto':
      s.rangeMode = 'auto';
      s.shift = 0;
      break;
    case 'shiftDown':
    case 'shiftUp':
      if (set.rangeMode !== 'manual') break;
      s.shift = set.shift + (cmd === 'shiftDown' ? SHIFT_STEP : -SHIFT_STEP);
      s.shift = clampInt(s.shift, 0, Math.max(0, maxRange - set.range));
      break;
    case 'speed':
      s.speed = nextIn(SPEEDS, set.speed);
      break;
    case 'zoom':
      // off -> bottom lock -> bottom zoom -> part zoom -> off; a zoom takes the left half, so the two frequencies are not shown side by side
      s.zoom = nextIn(ZOOMS, set.zoom);
      if (s.zoom !== 'off') s.freq = 'main';
      break;
    case 'freq':
      // a two-frequency sounder: high (the usual) -> low -> both side by side; a sounder with one frequency has nothing to turn.
      // The side-by-side picture and a zoom do not go together, so a change away from the main frequency puts the zoom off.
      if (!ctx.hasLow) break;
      s.freq = nextIn(FREQS, set.freq);
      if (s.freq !== 'main') s.zoom = 'off';
      break;
    case 'span':
      s.span = nextIn(SPANS, set.span);
      s.mz = clampInt(s.mz, 0, Math.max(0, bottomShown - s.span));
      break;
    case 'mzUp':
    case 'mzDown':
      // where the part zoom starts: 1 m a step, from the surface to (the bottom of the picture - the span)
      s.mz = clampInt(set.mz + (cmd === 'mzDown' ? 1 : -1), 0, Math.max(0, bottomShown - set.span));
      break;
    case 'wl':
      s.wl = !set.wl;
      break;
    default:
      break;
  }
  return s;
}

/** The settings from the text kept in the browser; a missing, broken or unknown part reads as its default. */
export function loadSounderSet(text) {
  const d = SOUNDER_SET_DEFAULT;
  let o = null;
  try {
    o = text ? JSON.parse(text) : null;
  } catch {
    o = null;
  }
  if (!o || typeof o !== 'object') return { ...d };
  const int = (x, lo, hi, def) => (Number.isFinite(x) && x >= lo && x <= hi ? Math.round(x) : def);
  const pick = (x, list, def) => (list.includes(x) ? x : def);
  const s = {
    gain: int(o.gain, 0, 10, d.gain),
    rangeMode: pick(o.rangeMode, ['auto', 'manual'], d.rangeMode),
    range: pick(o.range, SOUNDER_RANGES, d.range),
    shift: int(o.shift, 0, 250, d.shift),
    speed: pick(o.speed, SPEEDS, d.speed),
    wl: o.wl === true,
    zoom: pick(o.zoom, ZOOMS, d.zoom),
    span: pick(o.span, SPANS, d.span),
    mz: int(o.mz, 0, 250, d.mz),
    freq: pick(o.freq, FREQS, d.freq),
  };
  if (s.rangeMode === 'auto') s.shift = 0;
  return s;
}

export function saveSounderSet(set) {
  return JSON.stringify(set);
}

const round6 = (x) => Math.round(x * 1e6) / 1e6;

/**
 * The depth range (m) the zoom side shows for one ping column. bl (bottom lock): the bottom is a flat line, `span` above it
 * and a fifth of `span` below. bz (bottom zoom): the same window for every column, from bzTop (the bottom's relief stays).
 * mz (part zoom): from set.mz, `span` deep.
 */
export function zoomWindow(mode, col, set, bzTop = 0) {
  const span = set.span;
  if (mode === 'bl') return { top: round6(col.bottom - span), bottom: round6(col.bottom + span * 0.2) };
  if (mode === 'bz') return { top: round6(bzTop), bottom: round6(bzTop + span * 1.25) };
  return { top: round6(set.mz), bottom: round6(set.mz + span) };
}

/** The top of the bottom-zoom window: the middle of the bottoms now in view, less `span`, to the metre (never above the surface). */
export function bzTopOf(bottoms, span) {
  if (!bottoms.length) return 0;
  const b = [...bottoms].sort((x, y) => x - y);
  const mid = b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2;
  return Math.max(0, Math.round(mid - span));
}

/** The tick step (m) of the zoom side's own scale. */
export function zoomStep(span) {
  return span <= 5 ? 1 : span <= 10 ? 2 : 5;
}

// ---- the bottom-type band (PLAN_R16C 段1): a sounder with 底質 shows the seabed's type as a coloured strip ----

export const BOTTOM_COLORS = ['#6b4a2f', '#e8d8a0', '#a8b0b8', '#b03a2a']; // 泥・砂・礫・岩

/** 画面に出す底質（-1 = 出さない）。水深 5〜100m だけ。1割は隣の種類に外れる（実機の判別は推定）。 */
export function shownBottom(col) {
  if (col.bt == null || !(col.bottomCenter >= 5 && col.bottomCenter <= 100)) return -1;
  const h = hashFloat(Math.round(col.t * 10), 0, 91);
  if (h < 0.05) return Math.max(0, col.bt - 1);
  if (h < 0.1) return Math.min(3, col.bt + 1);
  return col.bt;
}
