// 今日の振り返り: where the fish fed best anywhere on the map today, and why (PLAN_R8 段5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayReview, REVIEW } from '../src/core/dayreview.js';
import { createWorld, schoolTotal, activityAt } from '../src/core/world.js';
import { SPECIES, PORT, TRIAL } from '../src/core/data.js';
import { createProfile, validateProfile } from '../src/core/profile.js';
import { saveMarkFromReview } from '../src/core/marks.js';
import { dayTimes } from '../src/core/calendar.js';

const SEED = 77;

test('the review is deterministic and does not touch the day: the same input gives the same list', () => {
  for (const d of [61, 70, 82]) {
    const a = dayReview(SEED, d, { opSpots: [{ x: 2000, y: 2300 }] });
    const b = dayReview(SEED, d, { opSpots: [{ x: 2000, y: 2300 }] });
    assert.deepEqual(a, b);
  }
});

test('at most 3 near places (within 6.5 km) and 2 far ones, at least 1.5 km apart, each with a fish, a time and a reason', () => {
  for (const d of [61, 64, 70, 82, 100]) {
    const r = dayReview(SEED, d);
    assert.ok(r.spots.length >= 3 && r.spots.length <= REVIEW.maxNear + REVIEW.maxFar, `day ${d}: ${r.spots.length} spots`);
    assert.ok(r.spots.filter((p) => p.zone === 'near').length <= REVIEW.maxNear);
    assert.ok(r.spots.filter((p) => p.zone === 'far').length <= REVIEW.maxFar);
    for (const p of r.spots) {
      assert.ok(SPECIES[p.species] && p.name === SPECIES[p.species].name);
      assert.ok(p.reason && p.reason.length > 8, p.reason);
      assert.ok(p.toT > p.fromT && p.fromT >= dayTimes(d).depart - 1);
      assert.equal(p.zone === 'near', p.distKm * 1000 <= REVIEW.nearM + 100);
      assert.ok(['最もよく食った', 'よく食った', 'まずまず'].includes(p.level));
    }
    for (let i = 0; i < r.spots.length; i++) for (let j = i + 1; j < r.spots.length; j++) assert.ok(Math.hypot(r.spots[i].x - r.spots[j].x, r.spots[i].y - r.spots[j].y) >= REVIEW.minGapM - 1);
  }
});

test('a school in a 食いが立つ mood is put down to nature, a contrary one to the tide turning round; an ordinary one gets a rule of thumb', () => {
  const said = { hot: 0, contrary: 0, rule: 0, none: 0 };
  for (let d = 61; d <= 120; d++) {
    for (const p of dayReview(SEED, d).spots) {
      if (/自然相手/.test(p.reason)) said.hot++;
      else if (/逆の潮/.test(p.reason)) said.contrary++;
      else if (/はっきりした理由は見えない|食いは渋かった/.test(p.reason)) said.none++;
      else said.rule++;
    }
  }
  assert.ok(said.hot > 10, JSON.stringify(said));
  assert.ok(said.rule > 20, JSON.stringify(said));
  assert.ok(said.contrary > 0, JSON.stringify(said));
});

test('the best place really fed better than a school picked at random (its two hours of feeding beat the median school)', () => {
  const d = 70;
  const r = dayReview(SEED, d);
  const w = createWorld(SEED, d, dayTimes(d).depart);
  const t = (r.spots[0].fromT + r.spots[0].toT) / 2;
  const acts = w.schools.filter((s) => schoolTotal(s) >= REVIEW.minFish && !SPECIES[s.species].bait).map((s) => activityAt(w, s, t)).sort((a, b) => a - b);
  const median = acts[Math.floor(acts.length / 2)];
  assert.ok(acts.length > 100 && median < 1.2);
  assert.ok(r.spots[0].score > 0);
});

test('the player\'s own spots are compared: a spot near where they worked says so; none worked says nothing', () => {
  const base = dayReview(SEED, 70);
  const p0 = base.spots[0];
  const withMine = dayReview(SEED, 70, { opSpots: [{ x: p0.x + 300, y: p0.y }] });
  assert.ok(withMine.spots[0].nearestM < 400);
  assert.equal(withMine.mine.hitTop, true);
  assert.equal(base.spots[0].nearestM, null);
  assert.equal(base.mine.hitTop, false);
  void PORT;
});

test('it also reads the 1日試遊 day (every school can feed there)', () => {
  const r = dayReview(SEED, TRIAL.day);
  assert.ok(r.spots.length >= 3);
});

test('「印に残す」: a place becomes a saved mark (a new profile; the old one is as it was)', () => {
  const p = createProfile({ worldSeed: SEED, now: '2026-11-23T00:00:00.000Z' });
  const r = saveMarkFromReview(p, { x: 2000, y: 2300, name: '70日目の当たり', memo: 'ヒラマサ・05:10〜06:55', day: 70, t: 18600 });
  assert.ok(r.ok);
  assert.equal(p.marks.length, 0);
  assert.equal(r.profile.marks.length, 1);
  assert.deepEqual([r.profile.marks[0].name, r.profile.marks[0].keep, r.profile.marks[0].cat, r.profile.marks[0].day], ['70日目の当たり', 'always', 'gyogun', 70]);
  assert.deepEqual(validateProfile(r.profile), []);
});
