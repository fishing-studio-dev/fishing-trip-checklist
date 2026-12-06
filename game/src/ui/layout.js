// 海の上の窓の並べ方 (PLAN_R9 段5、docs/DESIGN_REVIEW_UX.md §12.4): the windows sit in a workspace as {x, y, w, h} in percent of it.
// Pure functions (no DOM): the table of default layouts, filling the place of a window that is not there, the pixel boxes, and the
// saved layouts (a player's own placement is kept per mode and preset; one that cannot be read gives way to the default).

/** The presets: 探す・釣る（操業の開始・終了で自動で替わる）・海図を大きく・見る. */
export const PRESETS = ['search', 'fish', 'chartBig', 'watch'];

// [x, y, w, h] in percent of the workspace. The sea view is always behind everything and takes no place; where the boat is shown in it is the saved point `boat` (PLAN_R12).
export const DEFAULT_LAYOUTS = {
  pc: {
    search: { chart: [0, 0, 32, 46], sonar: [0, 46, 32, 54], msgs: [32, 80, 32, 20], sounder: [64, 0, 36, 60], op: [64, 60, 36, 40] },
    fish: { chart: [0, 0, 28, 50], sonar: [0, 50, 28, 50], msgs: [28, 82, 34, 18], sounder: [62, 0, 38, 52], op: [62, 52, 38, 48] },
    chartBig: { chart: [0, 0, 62, 82], msgs: [0, 82, 62, 18], sounder: [62, 0, 20, 100], sonar: [82, 0, 18, 42], op: [82, 42, 18, 58] },
    watch: { msgs: [0, 92, 76, 8], sounder: [76, 0, 24, 70], op: [76, 70, 24, 30] },
  },
};

/** The default layout of a mode and preset (a copy), or null when there is none. */
export function defaultLayout(mode, preset) {
  const l = DEFAULT_LAYOUTS[mode] && DEFAULT_LAYOUTS[mode][preset];
  return l ? Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v.slice()])) : null;
}

const touches = (a, b) => {
  const sameCol = Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[2] - b[2]) < 0.5;
  const sameRow = Math.abs(a[1] - b[1]) < 0.5 && Math.abs(a[3] - b[3]) < 0.5;
  if (sameCol && (Math.abs(a[1] + a[3] - b[1]) < 0.5 || Math.abs(b[1] + b[3] - a[1]) < 0.5)) return 'v';
  if (sameRow && (Math.abs(a[0] + a[2] - b[0]) < 0.5 || Math.abs(b[0] + b[2] - a[0]) < 0.5)) return 'h';
  return null;
};

/**
 * Drop the windows that are not there (no gear, closed, nothing to say) and give their place to the neighbour that shares a whole
 * edge with it (above, below, left or right); a window with no such neighbour leaves a hole. Returns {name: [x, y, w, h]}.
 */
export function fillLayout(layout, present) {
  return fillSteps(layout, present).out;
}

/** fillLayout with a record of each step: which window that is not there gave its place to which neighbour. */
export function fillSteps(layout, present) {
  const out = {};
  const steps = [];
  for (const [k, v] of Object.entries(layout)) if (present.includes(k)) out[k] = v.slice();
  for (const [k, v] of Object.entries(layout)) {
    if (present.includes(k)) continue;
    for (const [nk, nv] of Object.entries(out)) {
      const t = touches(v, nv);
      if (!t) continue;
      let u;
      if (t === 'v') {
        const y0 = Math.min(v[1], nv[1]);
        const y1 = Math.max(v[1] + v[3], nv[1] + nv[3]);
        u = [nv[0], y0, nv[2], y1 - y0];
      } else {
        const x0 = Math.min(v[0], nv[0]);
        const x1 = Math.max(v[0] + v[2], nv[0] + nv[2]);
        u = [x0, nv[1], x1 - x0, nv[3]];
      }
      steps.push({ hidden: k, into: nk, pre: nv.slice(), hid: v.slice(), union: u.slice() });
      out[nk] = u;
      break;
    }
  }
  return { out, steps };
}

const mapBox = (from, to, b) => {
  const sx = to[2] / from[2];
  const sy = to[3] / from[3];
  return [to[0] + (b[0] - from[0]) * sx, to[1] + (b[1] - from[1]) * sy, b[2] * sx, b[3] * sy].map((n) => Math.round(n * 100) / 100);
};

/**
 * The layout to keep after an edit that started from fillLayout(base, present): the edited boxes of the windows shown, and each
 * window that was not there put back inside the window that held its place, in the same share (it moves and grows with it).
 */
export function unfillLayout(base, present, edited) {
  const { steps } = fillSteps(base, present);
  const res = {};
  for (const [k, v] of Object.entries(base)) res[k] = v.slice();
  for (const k of present) if (edited[k]) res[k] = edited[k].slice();
  for (let i = steps.length - 1; i >= 0; i--) {
    const st = steps[i];
    const cur = res[st.into];
    res[st.into] = mapBox(st.union, cur, st.pre);
    res[st.hidden] = mapBox(st.union, cur, st.hid);
  }
  return res;
}

/** Pixel boxes {left, top, width, height} of every window in a workspace of w × h px, with `gap` px between neighbours. */
export function boxesOf(layout, w, h, gap = 8) {
  const out = {};
  for (const [k, [x, y, bw, bh]] of Object.entries(layout)) {
    const left = (x / 100) * w + gap / 2;
    const top = (y / 100) * h + gap / 2;
    out[k] = { left: Math.round(left), top: Math.round(top), width: Math.max(1, Math.round(((x + bw) / 100) * w - gap / 2 - left)), height: Math.max(1, Math.round(((y + bh) / 100) * h - gap / 2 - top)) };
  }
  return out;
}

/** Which preset the sea screen shows now (the automatic 探す⇄釣る follows the operation when `auto`). */
export function presetFor({ chartBig = false, watch = false, operating = false, auto = true } = {}) {
  if (chartBig) return 'chartBig';
  if (watch) return 'watch';
  return operating && auto ? 'fish' : 'search';
}

// ---- the player's own placement (kept per mode and preset) ----
const KEY = (mode, preset) => `ryoshi-game:layout:${mode}:${preset}`;

/** A saved layout for this mode and preset, completed with the default for any window it lacks; the default when nothing is saved or it cannot be read. */
export function loadLayout(mode, preset, storage = globalThis.localStorage) {
  const base = defaultLayout(mode, preset);
  if (!base) return null;
  try {
    const raw = storage && storage.getItem(KEY(mode, preset));
    if (!raw) return base;
    const o = JSON.parse(raw);
    if (!o || o.v !== 1 || typeof o.panels !== 'object') return base;
    for (const [k, v] of Object.entries(o.panels)) {
      if (base[k] && Array.isArray(v) && v.length === 4 && v.every((n) => Number.isFinite(n)) && v[2] > 2 && v[3] > 2) base[k] = v;
    }
    return base;
  } catch {
    return base; // (an unreadable one is left where it is, never deleted)
  }
}

const pct = (n) => Math.max(0, Math.min(100, n));

/** Where the boat in the sea view is shown in the workspace ([x, y] in percent), or null (the middle of the screen). An old 「海の様子」 window counts as its middle. */
export function loadBoat(mode, preset, storage = globalThis.localStorage) {
  try {
    const raw = storage && storage.getItem(KEY(mode, preset));
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || o.v !== 1) return null;
    const b = o.boat;
    if (Array.isArray(b) && b.length === 2 && b.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) return [b[0], b[1]];
    const s = o.panels && o.panels.sea;
    if (Array.isArray(s) && s.length === 4 && s.every((n) => Number.isFinite(n)) && s[2] > 2 && s[3] > 2) return [pct(s[0] + s[2] / 2), pct(s[1] + s[3] / 2)];
    return null;
  } catch {
    return null;
  }
}

/** Keep a layout (and where the boat is shown, when it is not the middle). */
export function saveLayout(mode, preset, panels, storage = globalThis.localStorage, boat = null) {
  try {
    const p = Object.fromEntries(Object.entries(panels).filter(([k]) => k !== 'sea'));
    storage.setItem(KEY(mode, preset), JSON.stringify({ v: 1, panels: p, ...(boat ? { boat: [boat[0], boat[1]] } : {}) }));
    return true;
  } catch {
    return false;
  }
}

export function resetLayouts(storage = globalThis.localStorage) {
  try {
    for (const mode of Object.keys(DEFAULT_LAYOUTS)) for (const p of PRESETS) storage.removeItem(KEY(mode, p));
  } catch {
    /* storage may be blocked */
  }
}

/** The windows of a layout (percent boxes) that overlap each other: pairs of names. */
export function overlapsOf(panels) {
  const ks = Object.keys(panels);
  const out = [];
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = panels[ks[i]];
      const b = panels[ks[j]];
      if (a[0] < b[0] + b[2] - 0.2 && b[0] < a[0] + a[2] - 0.2 && a[1] < b[1] + b[3] - 0.2 && b[1] < a[1] + a[3] - 0.2) out.push([ks[i], ks[j]]);
    }
  }
  return out;
}

/** Push overlapping windows down (then right) until none overlaps; a window that cannot find room stays where it is. Returns a new layout. */
export function packLayout(panels) {
  const out = {};
  for (const k of Object.keys(panels).sort((a, b) => panels[a][1] - panels[b][1] || panels[a][0] - panels[b][0])) {
    const r = panels[k].slice();
    for (let guard = 0; guard < 40; guard++) {
      const hit = Object.values(out).find((o) => r[0] < o[0] + o[2] - 0.2 && o[0] < r[0] + r[2] - 0.2 && r[1] < o[1] + o[3] - 0.2 && o[1] < r[1] + r[3] - 0.2);
      if (!hit) break;
      const down = hit[1] + hit[3];
      if (down + r[3] <= 100.2) r[1] = down;
      else if (hit[0] + hit[2] + r[2] <= 100.2) {
        r[0] = hit[0] + hit[2];
        r[1] = 0;
      } else break;
    }
    out[k] = r;
  }
  return out;
}

/** The smallest a window may be (CSS px): chart 200×160, sounder 180×140, sonar 160×160, operation 220×150, messages 220×56. */
export const MIN_SIZE = { chart: [200, 160], sounder: [180, 140], sonar: [160, 160], op: [220, 150], msgs: [220, 56] };

// ---- phones (PLAN_R11 段2): only the slots can be swapped and the dividers moved (no free dragging) ----
export const PHONE_KINDS = {
  // held upright while fishing: top / middle / bottom-left / bottom-right; rows = share of the room for the top and middle rows; split = bottom-left's share of the width
  portFish: { key: 'ryoshi-game:layout:port:fish', def: { v: 1, slots: { top: 'sounder', mid: 'op', bl: 'chart', br: 'sonar' }, rows: [0.28, 0.48], split: 0.5 } },
  // held sideways with the instruments in columns; widths = null is the built-in sizing (the numbers of before), otherwise shares of the width
  landInst: { key: 'ryoshi-game:layout:land:inst', def: { v: 1, cols: ['chart', 'sounder', 'sonar', 'op'], widths: null } },
};
export const PHONE_PANELS = ['chart', 'sounder', 'sonar', 'op'];
/** The share a row / column may take: 10% to 70% (and, in px, never under 60). */
export const PHONE_SHARE = [0.1, 0.7];

const samePanels = (a) => Array.isArray(a) && a.length === 4 && PHONE_PANELS.every((n) => a.includes(n));

export function defaultPhoneLayout(kind) {
  return JSON.parse(JSON.stringify(PHONE_KINDS[kind].def));
}

/** A saved phone layout, checked; the default when nothing is saved or it cannot be read (an unreadable one is left where it is). */
export function loadPhoneLayout(kind, storage = globalThis.localStorage) {
  const base = defaultPhoneLayout(kind);
  try {
    const raw = storage && storage.getItem(PHONE_KINDS[kind].key);
    if (!raw) return base;
    const o = JSON.parse(raw);
    if (!o || o.v !== 1) return base;
    const [lo, hi] = PHONE_SHARE;
    const share = (n) => Number.isFinite(n) && n >= lo - 1e-6 && n <= hi + 1e-6;
    if (kind === 'portFish') {
      const slots = o.slots && typeof o.slots === 'object' ? o.slots : null;
      if (!slots || !samePanels(['top', 'mid', 'bl', 'br'].map((k) => slots[k]))) return base;
      if (!Array.isArray(o.rows) || o.rows.length !== 2 || !o.rows.every(share) || o.rows[0] + o.rows[1] > 0.85 + 1e-6) return base;
      if (!share(o.split)) return base;
      return { v: 1, slots: { top: slots.top, mid: slots.mid, bl: slots.bl, br: slots.br }, rows: o.rows.slice(), split: o.split };
    }
    if (!samePanels(o.cols)) return base;
    if (o.widths != null) {
      if (!Array.isArray(o.widths) || o.widths.length !== 4 || !o.widths.every((n) => Number.isFinite(n) && n >= 0.08 && n <= 0.7)) return base;
      const sum = o.widths.reduce((a, b) => a + b, 0);
      return { v: 1, cols: o.cols.slice(), widths: o.widths.map((n) => n / sum) };
    }
    return { v: 1, cols: o.cols.slice(), widths: null };
  } catch {
    return base;
  }
}

export function savePhoneLayout(kind, layout, storage = globalThis.localStorage) {
  try {
    storage.setItem(PHONE_KINDS[kind].key, JSON.stringify(layout));
    return true;
  } catch {
    return false;
  }
}

export function resetPhoneLayout(kind, storage = globalThis.localStorage) {
  try {
    storage.removeItem(PHONE_KINDS[kind].key);
  } catch {
    /* storage may be blocked */
  }
}

/** Put `name` into a slot (or column) by swapping with whoever is there now. `list` is an array (cols) or an object (slots); returns a new one. */
export function swapInto(list, where, name) {
  if (Array.isArray(list)) {
    const out = list.slice();
    const from = out.indexOf(name);
    if (from < 0 || where < 0 || where >= out.length) return out;
    [out[from], out[where]] = [out[where], out[from]];
    return out;
  }
  const out = { ...list };
  const from = Object.keys(out).find((k) => out[k] === name);
  if (!from || !(where in out)) return out;
  out[from] = out[where];
  out[where] = name;
  return out;
}

/** Move a divider: the share is kept within 10–70% and within `room` (the most it may be, in shares), and no row/column under `minPx` of `total` px. */
export function clampShare(share, total, room = PHONE_SHARE[1], minPx = 60) {
  const lo = Math.max(PHONE_SHARE[0], total > 0 ? minPx / total : 0);
  const hi = Math.min(PHONE_SHARE[1], room);
  return Math.max(lo, Math.min(Math.max(lo, hi), share));
}
