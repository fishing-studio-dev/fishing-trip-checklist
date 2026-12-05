// The sounder screen's pure parts (no DOM): where things sit on the picture, the scale steps, and (PLAN_R16B 段2 on) the
// settings and their commands. Everything here only changes how the picture is drawn; nothing reaches the simulation.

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
