// 操業ごとの答え合わせ（PLAN_R15 段2）and the hunch by difficulty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opReviews, OPREVIEW } from '../src/core/dayreview.js';
import { createWorld, activityAt, schoolCenter } from '../src/core/world.js';
import { dayTimes } from '../src/core/calendar.js';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, startOperation, hunchNow } from '../src/core/voyage.js';
import { PROGRESSION, HUNCH } from '../src/core/data.js';
import { CALM } from './helpers.js';

const SEED = 77;
const DAY = 2;
const hours = dayTimes(DAY);
const kita = () => createWorld(SEED, DAY, hours.depart).schools.find((s) => s.id === 'D2-kita_e'); // the アジ of 北の瀬 on day 2

/** An operation log at the school's own place (its centre at the middle of the time). */
function logAt(s, startT, endT, extra = {}) {
  const c = schoolCenter(s, (startT + endT) / 2);
  const p = { x: Math.round(c.x), y: Math.round(c.y) };
  return { id: 'op1', methodId: 'handline', startT, endT, start: p, end: p, count: 10, released: 0, sounder: { echoRatio: 0.6 }, ...extra };
}
/** The start of the 2-hour window (900 s steps) in which the school fed best / the 30 minutes in which it fed worst. */
function bestWindow(s, spanS) {
  const w = createWorld(SEED, DAY, hours.depart);
  const n = spanS / 900;
  let best = null;
  for (let t = hours.depart; t + spanS <= hours.end; t += 900) {
    let a = 0;
    for (let k = 0; k < n; k++) a += activityAt(w, s, t + k * 900);
    if (!best || a / n > best.a) best = { t, a: a / n };
  }
  return best;
}
function worstWindow(s, spanS) {
  const w = createWorld(SEED, DAY, hours.depart);
  const n = spanS / 900;
  let worst = null;
  for (let t = hours.depart; t + spanS <= hours.end; t += 900) {
    let a = 0;
    for (let k = 0; k < n; k++) a += activityAt(w, s, t + k * 900);
    if (!worst || a / n < worst.a) worst = { t, a: a / n };
  }
  return worst;
}

test('opReviews: an operation right in front of the port, where no school is, is 「魚がいない所」', () => {
  const log = { id: 'e', methodId: 'handline', startT: hours.depart + 7200, endT: hours.depart + 7500, start: { x: 1500, y: 300 }, end: { x: 1500, y: 300 }, count: 0, released: 0, sounder: { echoRatio: 0 } };
  const [r] = opReviews(SEED, DAY, [log]);
  assert.equal(r.id, 'e');
  assert.equal(r.verdict, 'empty');
  assert.match(r.head, /魚がいない/);
  assert.ok(r.lines.length >= 1);
});

test('opReviews: working a school in the hours it fed best is 当たり（good か fair）with a reason', () => {
  const s = kita();
  const b = bestWindow(s, 7200);
  const [r] = opReviews(SEED, DAY, [logAt(s, b.t, b.t + 7200)]);
  assert.ok(['good', 'fair'].includes(r.verdict), `${r.verdict} (A ${b.a.toFixed(2)})`);
  assert.ok(r.lines.length >= 1 && r.lines.length <= OPREVIEW.maxLines);
});

test('opReviews: the same school in the hours it fed worst reads lower, and says it was hard to bite', () => {
  const s = kita();
  const b = bestWindow(s, 7200);
  const w = worstWindow(s, 1800);
  const [good] = opReviews(SEED, DAY, [logAt(s, b.t, b.t + 7200)]);
  const [bad] = opReviews(SEED, DAY, [logAt(s, w.t, w.t + 1800)]);
  const rank = { good: 3, fair: 2, dull: 1, empty: 0 };
  assert.ok(rank[bad.verdict] < rank[good.verdict], `${bad.verdict} vs ${good.verdict}`);
  assert.ok(['dull', 'fair'].includes(bad.verdict));
  assert.ok(bad.lines.some((l) => /食いにくい|渋い/.test(l)) || bad.verdict === 'dull', bad.lines.join('/'));
});

test('opReviews: the same arguments give the same answer; the logs keep their order; a release is noted', () => {
  const s = kita();
  const logs = [logAt(s, hours.depart + 3600, hours.depart + 5400, { id: 'a' }), logAt(s, hours.depart + 9000, hours.depart + 10800, { id: 'b', released: 3 })];
  const x = opReviews(SEED, DAY, logs);
  const y = opReviews(SEED, DAY, logs);
  assert.deepEqual(x, y);
  assert.deepEqual(x.map((r) => r.id), ['a', 'b']);
  assert.match(x[1].lines[x[1].lines.length - 1], /3尾をリリース/);
  assert.deepEqual(opReviews(SEED, DAY, []), []);
});

function hunchRun(level, act, difficulty) {
  const p = createProfile({ worldSeed: 9, now: '2026-11-24T00:00:00.000Z', difficulty });
  p.day = 12;
  p.methods.handline.xp = PROGRESSION.xpTable[level - 1];
  const dep = markDeparture(p, '2026-11-24T00:00:00.000Z');
  const aji = { id: 'A', species: 'aji', a: { x: 1500, y: 1500 }, counts: { s: 100, m: 300, l: 100 }, sigmaH: 30, sigmaZ: 3, fixedOffBottom: 3, activityOverride: act, orbitR: 0 };
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [aji] }, start: { x: 1500, y: 1500, heading: 0 }, radio: [] });
  v.world.time = 9 * 3600;
  advanceVoyage(v, 20);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 25 * 60);
  return v;
}

test('漁師の勘 by difficulty: やさしい hunches from Lv1, ふつう from Lv3, きびしい from Lv5', () => {
  assert.deepEqual(HUNCH, { easy: [1, 1], normal: [3, 5], hard: [5, 8] });
  const easy1 = hunchRun(1, 0.01, 'easy');
  assert.ok(hunchNow(easy1), 'easy Lv1');
  assert.ok(easy1.messages.some((m) => /（勘）/.test(m.text)));
  assert.equal(hunchNow(hunchRun(2, 0.01, 'normal')), null, 'normal Lv2');
  assert.ok(hunchNow(hunchRun(3, 0.01, 'normal')), 'normal Lv3');
  assert.equal(hunchNow(hunchRun(4, 0.01, 'hard')), null, 'hard Lv4');
  assert.ok(hunchNow(hunchRun(5, 0.01, 'hard')), 'hard Lv5');
  // the cause (——) comes later: ふつう Lv3 has none yet, Lv5 may
  assert.ok(!/——/.test(hunchNow(hunchRun(3, 0.01, 'normal')).text));
});
