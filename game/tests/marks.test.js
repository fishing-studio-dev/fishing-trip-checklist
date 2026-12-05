// Item 5: the player's own marks — made from the boat, the sounder, the side
// view and the sonar; named, noted, listed, deleted, kept across days, and a
// route straight to one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture, validateProfile } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, setHelm, summarizeVoyage, returnToPort, addManualMark, boatSpot, addMarkAt, editVoyageMark, removeVoyageMark, routeTo } from '../src/core/voyage.js';
import { settleVoyage } from '../src/core/economy.js';
import { snapshotVoyage, restoreVoyage } from '../src/core/voyageSnapshot.js';
import { editSavedMark, removeSavedMark, markList, markTitle, pushVoyageMark, resolveDayMarks, savedToday, sortMarks, MARK_LIMITS } from '../src/core/marks.js';
import { sideToWorld } from '../src/core/sideview.js';
import { STRUCTURES } from '../src/core/sea.js';
import { CALM } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';
const g1 = STRUCTURES.find((s) => s.id === 'g1');

function cruiser() {
  const p = createProfile({ worldSeed: 5, now: NOW });
  p.boat.model = 'cruiser_2';
  p.boat.slots = { helm_sounder: { uid: 'x1', itemId: 'sounder_sv1' }, starboard_reel: { uid: 'x2', itemId: 'reel_hand' }, port_reel: null, stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: { uid: 'x3', itemId: 'sonar_cs1' }, roof_lights: null };
  assert.deepEqual(validateProfile(p), []);
  return p;
}

function voyage(p, start) {
  const dep = markDeparture(p, NOW);
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [] }, start });
  v.world.time = 7 * 3600;
  return { dep, v };
}

function landAndSettle(dep, v) {
  returnToPort(v);
  for (let i = 0; i < 6000 && v.phase !== 'docked'; i++) advanceVoyage(v, 1);
  assert.equal(v.phase, 'docked');
  const s = settleVoyage(dep, summarizeVoyage(v));
  assert.ok(s.ok, s.reason);
  assert.deepEqual(validateProfile(s.profile), []);
  return s.profile;
}

test('marks made 「ずっと」 are kept at landing with their names and memos, and still there the next day; auto marks are not saved', () => {
  const { dep, v } = voyage(cruiser(), { x: 1200, y: 1200, heading: 0 });
  const a = addManualMark(v);
  const b = addMarkAt(v, 1300, 1400, 'sonar', { keep: 'always' });
  const c = addMarkAt(v, 1250, 1300, 'sounder', { echo: 21.4, bottom: 33, keep: 'always' });
  v.obs.marks.push({ id: v.obs.markSeq++, kind: 'auto', x: 1, y: 1, t: 0, depth: null, bottom: 30 });
  assert.ok(editVoyageMark(v, b.id, { name: '沖の反応', memo: '朝 群れ大きい' }).ok);
  assert.ok(removeVoyageMark(v, a.id).ok);
  assert.ok(!removeVoyageMark(v, a.id).ok);
  const p = landAndSettle(dep, v);
  assert.equal(p.marks.length, 2);
  const sb = p.marks.find((m) => m.kind === 'sonar');
  assert.equal(sb.name, '沖の反応');
  assert.equal(sb.memo, '朝 群れ大きい');
  assert.equal(sb.day, v.day);
  const sc = p.marks.find((m) => m.kind === 'sounder');
  assert.equal(sc.echo, 21.4);
  assert.equal(sc.depth, 33);
  assert.equal(markTitle(sc), `魚探${sc.id.slice(1)}`);
  void c;
  // the next voyage sees them in the list, with the distance and bearing from the boat
  const next = voyage(p, { x: 1300, y: 1300, heading: 0 }).v;
  const rows = markList(p, next);
  const rb = rows.find((r) => r.id === sb.id);
  assert.ok(Math.abs(rb.dist - 100) < 1);
  assert.equal(rb.bearing.name, '北');
  assert.equal(rows.filter((r) => r.source === 'saved').length, 2);
});

test('editing and deleting saved marks returns a new profile and leaves the old one as it was', () => {
  const p0 = cruiser();
  p0.marks = [{ id: 'M1', x: 10, y: 20, name: '', memo: '', day: 1, t: 100, kind: 'manual', depth: 30, echo: null }];
  p0.markSeq = 1;
  const r = editSavedMark(p0, 'M1', { name: '  根の頭\u0007ここ  ', memo: 'x'.repeat(200) });
  assert.ok(r.ok);
  assert.equal(p0.marks[0].name, '');
  assert.equal(r.profile.marks[0].name, '根の頭 ここ');
  assert.equal(r.profile.marks[0].memo.length, MARK_LIMITS.memo);
  assert.equal(editSavedMark(p0, 'M1', { name: 'あ'.repeat(40) }).profile.marks[0].name.length, MARK_LIMITS.name);
  assert.deepEqual(validateProfile(r.profile), []);
  const d = removeSavedMark(r.profile, 'M1');
  assert.ok(d.ok);
  assert.equal(d.profile.marks.length, 0);
  assert.equal(r.profile.marks.length, 1);
  assert.ok(!removeSavedMark(d.profile, 'M1').ok);
});

test('a tap on a side-view echo puts the mark on the reef itself, though the boat passed 30 m away', () => {
  const { v } = voyage(cruiser(), { x: g1.x - 30, y: g1.y - 200, heading: 0 });
  setHelm(v, { throttle: 3 });
  advanceVoyage(v, 180);
  // the brightest point of the starboard half over the whole pass (what the player would tap)
  let best = null;
  for (const row of v.obs.side) {
    const n = row.vals.length;
    for (let k = Math.ceil(n / 2) + 1; k < n; k++) if (!best || row.vals[k] > best.v) best = { v: row.vals[k], row, offset: -60 + k * 5 };
  }
  const p = sideToWorld(best.row, best.offset);
  assert.ok(Math.hypot(p.x - g1.x, p.y - g1.y) < g1.r + 8, `mark at ${Math.round(p.x)},${Math.round(p.y)} vs reef ${g1.x},${g1.y}`);
  const m = addMarkAt(v, p.x, p.y, 'side');
  assert.equal(m.kind, 'side');
  assert.ok(m.bottom < 40);
});

test('the player\'s marks are not pushed out by the automatic sounder marks', () => {
  const { v } = voyage(cruiser(), { x: 1200, y: 1200, heading: 0 });
  const mine = addManualMark(v);
  for (let i = 0; i < 300; i++) pushVoyageMark(v.obs, { id: v.obs.markSeq++, kind: 'auto', x: i, y: 0, t: i });
  assert.ok(v.obs.marks.includes(mine));
  assert.equal(v.obs.marks.filter((m) => m.kind === 'auto').length, MARK_LIMITS.auto);
  // the player's own marks have their own (larger) cap, oldest first
  for (let i = 0; i < MARK_LIMITS.voyage; i++) addMarkAt(v, 1000 + i, 1000, 'sonar');
  assert.ok(!v.obs.marks.includes(mine));
  assert.equal(v.obs.marks.filter((m) => m.kind !== 'auto').length, MARK_LIMITS.voyage);
});

test('「ここへ」: the boat runs straight to a mark and stops on it', () => {
  const { v } = voyage(cruiser(), { x: 1200, y: 1200, heading: 0 });
  const r = routeTo(v, { x: g1.x, y: g1.y });
  assert.ok(r.ok, r.reason);
  for (let i = 0; i < 600 && v.autopilot; i++) advanceVoyage(v, 1);
  assert.ok(!v.autopilot, 'arrived');
  assert.ok(Math.hypot(v.boat.x - g1.x, v.boat.y - g1.y) < 30, `${Math.round(v.boat.x)},${Math.round(v.boat.y)}`);
  // outside the small boat's zone it is refused and the old route stays
  const p = createProfile({ worldSeed: 5, now: NOW });
  const { v: s } = voyage(p, { x: 1200, y: 1200, heading: 0 });
  s.plannedRoute = [{ x: 1300, y: 1300 }];
  const no = routeTo(s, { x: 5600, y: 9500 });
  assert.ok(!no.ok);
  assert.deepEqual(s.plannedRoute, [{ x: 1300, y: 1300 }]);
});

test('names and memos of today\'s marks survive closing the page at sea', () => {
  const { dep, v } = voyage(cruiser(), { x: 1200, y: 1200, heading: 0 });
  const m = addMarkAt(v, 1250, 1250, 'sonar');
  editVoyageMark(v, m.id, { name: '反応A', memo: 'メモ' });
  const r = restoreVoyage(JSON.stringify(snapshotVoyage(v, NOW)), dep.activeVoyage);
  assert.ok(r.ok, r.reason);
  const back = r.voyage.obs.marks.find((x) => x.id === m.id);
  assert.equal(back.name, '反応A');
  assert.equal(back.memo, 'メモ');
});

test('a mark carries what the player chose when making it: name, memo, kind, and 今日だけ（既定）／ずっと残す; boatSpot makes no mark', () => {
  const { v } = voyage(cruiser(), { x: 1200, y: 1200, heading: 0 });
  advanceVoyage(v, 5);
  const spot = boatSpot(v);
  assert.equal(v.obs.marks.filter((m) => m.kind !== 'auto').length, 0, 'asking where the boat is makes nothing');
  assert.ok(Math.abs(spot.x - v.boat.x) < 1e-9 && Math.abs(spot.y - v.boat.y) < 1e-9);
  const plain = addMarkAt(v, 1300, 1400, 'chart');
  assert.equal(plain.keep, 'today');
  assert.equal(plain.kind, 'chart');
  assert.equal(plain.cat, 'other');
  const named = addMarkAt(v, 1310, 1410, 'sonar', { name: '根のようす', memo: '朝、底から5m', cat: 'ne', keep: 'always' });
  assert.deepEqual([named.name, named.memo, named.cat, named.keep], ['根のようす', '朝、底から5m', 'ne', 'always']);
  const long = addMarkAt(v, 1320, 1420, 'sonar', { name: 'あ'.repeat(40), memo: 'い'.repeat(200), keep: 'bad' });
  assert.equal(Array.from(long.name).length, MARK_LIMITS.name);
  assert.equal(Array.from(long.memo).length, MARK_LIMITS.memo);
  assert.equal(long.keep, 'today', 'anything but 「ずっと」 is for today only');
  const manual = addManualMark(v, { keep: 'always', name: 'ここ' });
  assert.deepEqual([manual.keep, manual.name], ['always', 'ここ']);
});

test('after landing: 「ずっと」 marks are saved at once; today-only and automatic marks wait to be sorted, and what is left is dropped at the next departure', () => {
  const { dep, v } = voyage(cruiser(), { x: 1200, y: 1200, heading: 0 });
  const always = addMarkAt(v, 1300, 1400, 'sonar', { name: 'ずっと', keep: 'always' });
  const today = addMarkAt(v, 1310, 1410, 'chart', { name: '今日だけ' });
  const today2 = addMarkAt(v, 1320, 1420, 'chart', { name: 'これも' });
  v.obs.marks.push({ id: v.obs.markSeq++, kind: 'auto', x: 5, y: 6, t: 100, depth: null, bottom: 30 });
  const p = landAndSettle(dep, v);
  assert.deepEqual(p.marks.map((m) => m.name), ['ずっと']);
  assert.equal(p.marks[0].keep, 'always');
  assert.equal(p.lastDayMarks.length, 3);
  assert.deepEqual(p.lastDayMarks.map((m) => m.keep), ['today', 'today', 'today']);
  assert.ok(p.lastDayMarks.some((m) => m.kind === 'auto'));
  assert.equal(savedToday(p).length, 1);
  assert.deepEqual(validateProfile(p), []);
  // the port's list shows them as waiting
  const rows = markList(p);
  assert.equal(rows.filter((r) => r.source === 'pending').length, 3);
  assert.equal(rows.filter((r) => r.source === 'saved').length, 1);
  void always;
  // sorting: keep one of them, give up the saved one
  const keepId = p.lastDayMarks.find((m) => m.name === '今日だけ').id;
  const r = resolveDayMarks(p, { keepIds: [keepId], dropSavedIds: [p.marks[0].id] });
  assert.ok(r.ok);
  assert.deepEqual(r.profile.marks.map((m) => m.name), ['今日だけ']);
  assert.equal(r.profile.marks[0].keep, 'always');
  assert.deepEqual(r.profile.lastDayMarks, []);
  assert.equal(p.lastDayMarks.length, 3, 'the old profile is as it was');
  assert.deepEqual(validateProfile(r.profile), []);
  void today;
  void today2;
  // not sorted at all: the next departure lets them go; the saved one stays
  const dep2 = markDeparture(p, NOW);
  assert.deepEqual(dep2.lastDayMarks, []);
  assert.equal(dep2.marks.length, 1);
});

test('the saved list is capped and a 整理 never goes past it', () => {
  const p = cruiser();
  for (let i = 0; i < MARK_LIMITS.saved; i++) p.marks.push({ id: `M${i}`, x: i, y: 0, name: '', memo: '', day: 1, t: 0, kind: 'manual', depth: 10, echo: null, keep: 'always' });
  p.markSeq = MARK_LIMITS.saved;
  p.lastDayMarks = [{ id: 'M9999', x: 1, y: 1, name: 'あたらしい', memo: '', cat: 'other', day: 2, t: 0, kind: 'chart', depth: 10, echo: null, keep: 'today' }];
  const r = resolveDayMarks(p, { keepIds: ['M9999'] });
  assert.equal(r.profile.marks.length, MARK_LIMITS.saved);
  assert.equal(r.profile.marks[r.profile.marks.length - 1].name, 'あたらしい');
});

test('the marks list can be cut to the kinds the chart shows (表示): a kind switched off, or today\'s marks switched off, drops out', () => {
  const rows = [
    { key: 's:1', source: 'saved', cat: 'ne', title: 'a', day: 1, t: 1 },
    { key: 's:2', source: 'saved', cat: 'gyogun', title: 'b', day: 1, t: 2 },
    { key: 'v:3', source: 'voyage', cat: 'ne', title: 'c', day: 2, t: 3 },
    { key: 'v:4', source: 'voyage', cat: 'bait', title: 'd', day: 2, t: 4 },
  ];
  const keys = (layers) => sortMarks(rows, { filter: 'shown', layers }).map((r) => r.key).sort();
  assert.deepEqual(keys({}), ['s:1', 's:2', 'v:3', 'v:4']);
  assert.deepEqual(keys({ ne: false }), ['s:2', 'v:4']);
  assert.deepEqual(keys({ today: false }), ['s:1', 's:2']);
  assert.deepEqual(keys(null), ['s:1', 's:2', 'v:3', 'v:4']);
  assert.equal(sortMarks(rows, { filter: 'all', layers: { ne: false } }).length, 4, 'all still shows everything');
});
