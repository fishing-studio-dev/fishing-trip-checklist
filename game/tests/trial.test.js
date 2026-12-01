// 1日試遊: one made-up day on which every ground of the map is at its best.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIAL, isTrialDay, PORT } from '../src/core/data.js';
import { createWorld, schoolTotal, schoolCenter, activityAt } from '../src/core/world.js';
import { trialPlan } from '../src/core/trial.js';
import { dayPlan } from '../src/core/season.js';
import { makeDayConditions, afterRough, isLand, depthAt } from '../src/core/sea.js';
import { createProfile, profileAtDay, markDeparture, validateProfile } from '../src/core/profile.js';
import { acquireBriefing } from '../src/core/knowledge.js';

const SEED = 77;
const total = (s) => s.counts.s + s.counts.m + s.counts.l;

test('1日試遊：天気は晴れで凪、前日も荒れていない（どのシードでも）', () => {
  for (const seed of [1, 5, 77, 123456]) {
    const c = makeDayConditions(seed, TRIAL.day);
    assert.equal(c.weather.kind, 'fine');
    assert.equal(c.windSpeed, TRIAL.windSpeed);
    assert.equal(c.waterTemp, TRIAL.waterTemp);
    assert.equal(afterRough(seed, TRIAL.day), false);
  }
  assert.ok(isTrialDay(TRIAL.day) && isTrialDay(TRIAL.day - 1) && !isTrialDay(TRIAL.day + 1));
});

test('1日試遊：群れは各漁場のいちばん多かった日のもの。毎回同じで、元の計画を壊さない', () => {
  const a = trialPlan(SEED);
  const b = trialPlan(SEED);
  assert.deepEqual(a.schools, b.schools);
  a.schools[0].counts.s += 999; // the caller may change what it got
  assert.notEqual(trialPlan(SEED).schools[0].counts.s, a.schools[0].counts.s);
  const plan = trialPlan(SEED);
  assert.ok(plan.schools.length > 400, `many schools: ${plan.schools.length}`);
  // a named ground holds at least what it held on any day we look at
  const named = plan.schools.filter((s) => !s.habitat.startsWith('open-'));
  const byKey = new Map(named.map((s) => [s.id.replace(/^T-/, ''), s]));
  for (const d of [TRIAL.scanFrom, 70, 100, TRIAL.scanFrom + TRIAL.scanDays - 1]) {
    for (const s of dayPlan(SEED, d).schools) {
      const k = s.id.replace(/^D\d+-/, '');
      if (s.habitat.startsWith('open-')) continue;
      assert.ok(total(byKey.get(k)) >= total(s), `${k} on day ${d}`);
    }
  }
  // the ordinary days are untouched
  assert.ok(dayPlan(SEED, 100).schools.every((s) => s.id.startsWith('D100-')));
  assert.ok(createWorld(SEED, 100, 6 * 3600).schools.every((s) => !s.id.startsWith('T-')));
});

test('1日試遊：世界は試遊の群れで、前日（ピアの昨日）も同じ海。どの魚種もそろう', () => {
  const w = createWorld(SEED, TRIAL.day, 6 * 3600);
  const eve = createWorld(SEED, TRIAL.day - 1, 6 * 3600);
  assert.equal(w.schools.length, eve.schools.length);
  assert.ok(w.schools.every((s) => s.id.startsWith('T-') && s.mood && s.mood.id === 'usual' && s.mood.k === 1));
  // (every school can feed: the activity is a real number, not NaN)
  for (const s of w.schools.filter((q) => schoolTotal(q) > 0).slice(0, 80)) {
    const a = activityAt(w, s, 9 * 3600);
    assert.ok(Number.isFinite(a) && a > 0, `${s.id}: ${a}`);
  }
  const kinds = new Set(w.schools.map((s) => s.species));
  for (const k of ['aji', 'madai', 'isaki', 'kasago', 'buri', 'hiramasa', 'kanpachi', 'sawara', 'kensaki', 'yari', 'iwashi']) assert.ok(kinds.has(k), k);
});

test('1日試遊：北の島より北でも、使える群れが近い（探しやすい）', () => {
  const w = createWorld(SEED, TRIAL.day, 8 * 3600);
  const sch = w.schools.filter((s) => schoolTotal(s) >= 5).map((s) => ({ s, c: schoolCenter(s, w.time) }));
  const ds = [];
  for (let x = -6000; x <= 9000; x += 1500) for (let y = 22000; y <= 32000; y += 1500) {
    if (isLand(x, y) || depthAt(x, y) <= 6) continue;
    let best = 1e9;
    for (const o of sch) if (['aji', 'madai', 'buri', 'hiramasa', 'kanpachi', 'isaki'].includes(o.s.species)) best = Math.min(best, Math.hypot(o.c.x - x, o.c.y - y) - 2 * o.s.sigmaH);
    ds.push(Math.max(0, best));
  }
  ds.sort((p, q) => p - q);
  assert.ok(ds.length > 20);
  assert.ok(ds[Math.floor(ds.length / 2)] < 800, `median ${Math.round(ds[Math.floor(ds.length / 2)])} m`);
  assert.ok(Math.hypot(PORT.dock.x, PORT.dock.y) >= 0);
});

test('1日試遊：日付を選ぶ仕組みで入れる。進行は壊れず、朝の案内も作れる', () => {
  const p = createProfile({ worldSeed: SEED, now: '2026-11-30T00:00:00.000Z' });
  p.day = 20;
  const q = profileAtDay(p, TRIAL.day);
  assert.equal(q.day + 1, TRIAL.day);
  assert.deepEqual(validateProfile(q), []);
  const r = acquireBriefing(q, markDeparture(q, '2026-11-30T00:00:00.000Z', null, { crew: 0 }).day);
  assert.ok(r != null);
});
