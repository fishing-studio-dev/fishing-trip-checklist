// The player's own marks (印). Marks are made at sea from the boat's position, a
// sonar echo or a press on the chart, each only after the player saves it in the
// window that asks for a name and whether the mark is for today only; they are kept across days
// (profile.marks) with a name and a memo the player writes. Marks only hold
// what the player saw (position, time, depths read from the instruments) —
// never what fish are there now.
import { depthAt } from './sea.js';

export const MARK_KINDS = {
  manual: { label: '現在地の印', short: '印' },
  sounder: { label: '魚探の反応', short: '魚探' },
  side: { label: 'サイドビューの反応', short: '左右' },
  sonar: { label: 'ソナーの反応', short: 'ソナー' },
  chart: { label: '海図の印', short: '印' },
  auto: { label: '魚探の自動の印', short: '自動' },
};
export const MARK_LIMITS = { name: 16, memo: 60, saved: 300, voyage: 80, auto: 40 };
// 印の種類（第3期後半）: what the player says the place is — chosen when the mark is made
export const MARK_CATS = { ne: '根・漁礁', gyogun: '魚群', bait: 'ベイト', other: 'その他' };
const catOf = (c) => (MARK_CATS[c] ? c : 'other');

/** Text the player typed, made safe to keep: no control characters, trimmed, length-capped. */
export function cleanText(s, max) {
  return Array.from(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, max).join('');
}

/** What a mark is called in lists and on the chart (today's unsaved marks read 「今日の…」). */
export function markTitle(m, today = false) {
  if (m.name) return m.name;
  const k = MARK_KINDS[m.kind] || MARK_KINDS.manual;
  const n = String(m.id).replace(/^M/, '');
  return `${today ? '今日の' : ''}${k.short}${n}`;
}

/** Push a voyage mark; automatic sounder marks and the player's marks are capped separately. */
export function pushVoyageMark(obs, m) {
  obs.marks.push(m);
  const auto = m.kind === 'auto';
  const same = obs.marks.filter((x) => (x.kind === 'auto') === auto);
  const cap = auto ? MARK_LIMITS.auto : MARK_LIMITS.voyage;
  if (same.length > cap) {
    const drop = same[0];
    obs.marks.splice(obs.marks.indexOf(drop), 1);
  }
}

/** A new voyage mark record at (x, y). */
export function newVoyageMark(obs, kind, x, y, t, { echo = null, bottom = null, name = '', memo = '', cat = 'other', keep = 'today' } = {}) {
  return {
    id: obs.markSeq++,
    kind,
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    t,
    depth: echo != null ? Math.round(echo * 10) / 10 : null, // fish echo depth read at the time (if any)
    bottom: bottom != null ? Math.round(bottom * 10) / 10 : Math.round(depthAt(x, y) * 10) / 10,
    name: cleanText(name, MARK_LIMITS.name),
    memo: cleanText(memo, MARK_LIMITS.memo),
    cat: catOf(cat),
    keep: keep === 'always' ? 'always' : 'today', // 今日だけ / ずっと残す (chosen when the mark is made)
  };
}

// ---------------------------------------------------------------- saved marks (pure: new profile)

/** Rename / re-memo a saved mark. Returns {ok, profile} with a whole new profile. */
export function editSavedMark(profile, id, { name, memo, cat }) {
  if (!profile.marks.some((m) => m.id === id)) return { ok: false, reason: 'その印は見つかりません。' };
  const marks = profile.marks.map((m) =>
    m.id === id ? { ...m, name: name !== undefined ? cleanText(name, MARK_LIMITS.name) : m.name, memo: memo !== undefined ? cleanText(memo, MARK_LIMITS.memo) : m.memo, cat: cat !== undefined ? catOf(cat) : catOf(m.cat) } : { ...m },
  );
  return { ok: true, profile: { ...profile, marks } };
}

/** Delete several saved marks at once. Returns {ok, profile, n}. */
export function removeSavedMarks(profile, ids) {
  const set = new Set(ids);
  const keep = profile.marks.filter((m) => !set.has(m.id)).map((m) => ({ ...m }));
  return { ok: true, profile: { ...profile, marks: keep }, n: profile.marks.length - keep.length };
}

/** The list sorted and filtered as the player chose: sort 'new' | 'name' | 'dist' | 'cat'; filter 'all' | 'today' | a category. */
export function sortMarks(rows, { sort = 'new', filter = 'all', layers = null } = {}) {
  // 'shown': only the kinds the chart is set to show (表示)
  const shown = (r) => !layers || (layers[catOf(r.cat)] !== false && (r.source !== 'voyage' || layers.today !== false));
  let out = rows.filter((r) => filter === 'all' || (filter === 'shown' ? shown(r) : filter === 'today' ? r.source === 'voyage' : catOf(r.cat) === filter));
  const by = {
    new: (a, b) => b.day - a.day || b.t - a.t,
    name: (a, b) => a.title.localeCompare(b.title, 'ja'),
    dist: (a, b) => (a.dist != null && b.dist != null ? a.dist - b.dist : 0),
    cat: (a, b) => Object.keys(MARK_CATS).indexOf(catOf(a.cat)) - Object.keys(MARK_CATS).indexOf(catOf(b.cat)) || b.day - a.day || b.t - a.t,
  }[sort] || ((a, b) => b.day - a.day || b.t - a.t);
  out = out.slice().sort(by);
  return out;
}

/** Delete a saved mark. Returns {ok, profile}. */
export function removeSavedMark(profile, id) {
  if (!profile.marks.some((m) => m.id === id)) return { ok: false, reason: 'その印は見つかりません。' };
  return { ok: true, profile: { ...profile, marks: profile.marks.filter((m) => m.id !== id).map((m) => ({ ...m })) } };
}

/** Marks made at sea → saved marks (at settlement). Mutates the profile copy it is given. */
export function keepVoyageMarks(p, marks, day) {
  // 「ずっと残す」 marks go into the saved list at once (a closed page never loses them); today's other marks and the automatic ones
  // wait in `lastDayMarks` for the player to decide (帰港後の整理) — what is not decided is dropped when the next voyage starts
  const pending = [];
  for (const m of marks || []) {
    p.markSeq += 1;
    const auto = m.kind === 'auto';
    const rec = {
      id: `M${p.markSeq}`,
      x: Math.round(m.x),
      y: Math.round(m.y),
      name: cleanText(m.name, MARK_LIMITS.name),
      memo: cleanText(m.memo, MARK_LIMITS.memo),
      cat: catOf(m.cat),
      day,
      t: Math.round(m.t),
      kind: MARK_KINDS[m.kind] ? m.kind : 'manual',
      depth: m.bottom != null ? Math.round(m.bottom * 10) / 10 : null, // the bottom depth there
      echo: m.depth != null ? Math.round(m.depth * 10) / 10 : null, // the fish echo depth seen
      keep: !auto && m.keep === 'always' ? 'always' : 'today',
    };
    if (rec.keep === 'always') p.marks.push(rec);
    else pending.push(rec);
  }
  if (p.marks.length > MARK_LIMITS.saved) p.marks.splice(0, p.marks.length - MARK_LIMITS.saved);
  p.lastDayMarks = pending.slice(-(MARK_LIMITS.voyage + MARK_LIMITS.auto));
}

/**
 * 帰港後の印の整理: the marks of the last voyage that were waiting (`lastDayMarks`) go into the saved list when their id is in
 * `keepIds`, the rest are dropped (with `all: false` only the ones named in `keepIds`/`dropIds` are settled and the others keep
 * waiting); `dropSavedIds` are marks saved today (「ずっと」) that the player changed their mind about.
 * Returns {ok, profile} with a whole new profile.
 */
export function resolveDayMarks(profile, { keepIds = [], dropIds = [], dropSavedIds = [], all = true } = {}) {
  const p = JSON.parse(JSON.stringify(profile));
  const keep = new Set(keepIds);
  const drop = new Set(dropIds);
  const left = [];
  for (const m of p.lastDayMarks || []) {
    if (keep.has(m.id)) p.marks.push({ ...m, keep: 'always' });
    else if (!all && !drop.has(m.id)) left.push(m); // one at a time (the port's list): the others keep waiting
  }
  if (dropSavedIds.length) {
    const drop = new Set(dropSavedIds);
    p.marks = p.marks.filter((m) => !drop.has(m.id));
  }
  if (p.marks.length > MARK_LIMITS.saved) p.marks.splice(0, p.marks.length - MARK_LIMITS.saved);
  p.lastDayMarks = left;
  return { ok: true, profile: p };
}

/**
 * A place the player chose to keep without having marked it at sea (the 今日の振り返り' 「印に残す」): a saved mark with its
 * name and memo. Returns {ok, profile} with a whole new profile.
 */
export function saveMarkFromReview(profile, { x, y, name, memo = '', cat = 'gyogun', day, t = 0 }) {
  const p = JSON.parse(JSON.stringify(profile));
  p.markSeq += 1;
  p.marks.push({
    id: `M${p.markSeq}`,
    x: Math.round(x),
    y: Math.round(y),
    name: cleanText(name, MARK_LIMITS.name),
    memo: cleanText(memo, MARK_LIMITS.memo),
    cat: catOf(cat),
    day,
    t: Math.round(t),
    kind: 'chart',
    depth: Math.round(depthAt(x, y) * 10) / 10,
    echo: null,
    keep: 'always',
  });
  if (p.marks.length > MARK_LIMITS.saved) p.marks.splice(0, p.marks.length - MARK_LIMITS.saved);
  return { ok: true, profile: p };
}

/** The marks made on the last voyage and saved for good (「ずっと残す」）: what the 整理 can still take back. */
export const savedToday = (profile) => ((profile && profile.marks) || []).filter((m) => m.day === profile.day && m.keep === 'always');

// ---------------------------------------------------------------- the list

const DIRS = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
/** Compass bearing (degrees, 0 = north) and its name, from one point to another. */
export function bearingOf(from, to) {
  const deg = ((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI + 360) % 360;
  return { deg, name: DIRS[Math.round(deg / 45) % 8] };
}

/**
 * Every mark the player has, saved ones and (at sea) today's, newest first,
 * with the distance and bearing from the boat when there is one.
 */
export function markList(profile, v = null) {
  const rows = [];
  for (const m of (profile && profile.marks) || []) rows.push({ key: `s:${m.id}`, source: 'saved', ...m, cat: catOf(m.cat), echo: m.echo != null ? m.echo : null, title: markTitle(m) });
  for (const m of (profile && profile.lastDayMarks) || []) rows.push({ key: `p:${m.id}`, source: 'pending', ...m, cat: catOf(m.cat), echo: m.echo != null ? m.echo : null, title: markTitle(m) });
  if (v) {
    for (const m of v.obs.marks) {
      if (m.kind === 'auto') continue;
      rows.push({ key: `v:${m.id}`, source: 'voyage', ...m, cat: catOf(m.cat), id: m.id, day: v.day, depth: m.bottom, echo: m.depth, title: markTitle(m, true) });
    }
  }
  if (v) {
    for (const r of rows) {
      r.dist = Math.hypot(r.x - v.boat.x, r.y - v.boat.y);
      r.bearing = bearingOf(v.boat, r);
    }
  }
  rows.sort((a, b) => b.day - a.day || b.t - a.t);
  return rows;
}
