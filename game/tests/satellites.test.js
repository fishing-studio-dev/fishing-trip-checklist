// 子群れ: smaller groups of the same fish around the big schools (PLAN_R6 段2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SATELLITES, PORT, OFFSHORE, SPECIES } from '../src/core/data.js';
import { dayPlan } from '../src/core/season.js';
import { isLand } from '../src/core/sea.js';

const SEED = 77;
const total = (s) => s.counts.s + s.counts.m + s.counts.l;
const wOf = (s) => Math.max(0, Math.min(1, (Math.hypot(s.a.x - PORT.dock.x, s.a.y - PORT.dock.y) - OFFSHORE.nearR) / (OFFSHORE.farR - OFFSHORE.nearR)));

test('the scripted first days have no 子群れ; ordinary days do', () => {
  for (const d of [1, 2, 3, 4, 5, 6]) assert.ok(!dayPlan(SEED, d).schools.some((s) => s.satellite), `day ${d}`);
  for (const d of [20, 38, 52]) {
    const plan = dayPlan(SEED, d);
    const sats = plan.schools.filter((s) => s.satellite);
    assert.ok(sats.length > 200, `day ${d}: ${sats.length}`);
    // never for 根魚, アマダイ, the bait, or schools tied to a reef face
    assert.ok(sats.every((s) => !['reef', 'burrow'].includes(SPECIES[s.species].habit) && !SPECIES[s.species].bait && !s.holdTo));
  }
});

test('each big school has min..max+farMore groups of its own kind, where there is water', () => {
  const plan = dayPlan(SEED, 38);
  const bodies = plan.schools.filter((s) => !s.satellite);
  let checked = 0;
  for (const b of bodies) {
    const sats = plan.schools.filter((s) => s.id.startsWith(`${b.id}-c`) && s.satellite);
    const sp = SPECIES[b.species];
    if (sats.length === 0) continue;
    checked++;
    assert.ok(sats.length <= SATELLITES.max + SATELLITES.farMore, `${b.id}: ${sats.length}`);
    for (const s of sats) {
      assert.equal(s.species, b.species);
      const dist = Math.hypot(s.a.x - b.a.x, s.a.y - b.a.y);
      assert.ok(dist >= SATELLITES.minD - 1 && dist <= SATELLITES.maxD * SATELLITES.farD + 1, `${s.id} ${dist.toFixed(0)} m`);
      assert.ok(!isLand(s.a.x, s.a.y));
      if (b.b && s.b) assert.ok(Math.abs(s.b.x - s.a.x - (b.b.x - b.a.x)) < 1e-6 && Math.abs(s.b.y - s.a.y - (b.b.y - b.a.y)) < 1e-6, 'it moves with the school');
      assert.ok(s.sigmaH >= SATELLITES.minSigma && s.sigmaH <= Math.max(SATELLITES.minSigma, b.sigmaH * SATELLITES.sigmaK) + 1e-9);
      assert.ok(total(s) < total(b));
    }
    assert.ok(sp);
  }
  assert.ok(checked > 100, `${checked} schools have groups`);
});

test('the fish: near the port the groups are split off the school (the same total), far out they are added', () => {
  const keep = { ...SATELLITES };
  const plain = (d) => {
    Object.assign(SATELLITES, { min: 0, max: 0, farMore: 0 }); // (no groups: the schools as they were)
    try {
      return new Map(dayPlan(SEED, d).schools.map((s) => [s.id, total(s)]));
    } finally {
      Object.assign(SATELLITES, keep);
    }
  };
  let nearN = 0;
  let farN = 0;
  let farMore = 0;
  for (const d of [20, 38]) {
    const was = plain(d);
    const plan = dayPlan(SEED, d);
    for (const s of plan.schools) {
      if (s.satellite || !was.has(s.id) || was.get(s.id) < 200) continue;
      const sats = plan.schools.filter((q) => q.satellite && q.id.startsWith(`${s.id}-c`));
      if (!sats.length) continue;
      const all = total(s) + sats.reduce((a, q) => a + total(q), 0);
      const w = wOf(s);
      if (w === 0) {
        nearN++;
        assert.ok(Math.abs(all - was.get(s.id)) <= 10, `${s.id}: ${all} in all, ${was.get(s.id)} before`);
      }
      if (w === 1) {
        farN++;
        if (all > was.get(s.id) * 1.02) farMore++;
      }
    }
  }
  assert.ok(nearN > 5 && farN > 5, `${nearN} near / ${farN} far`);
  assert.equal(farMore, farN, 'far out the groups are more fish, not the same fish split');
});

test('the same seed and day give the same groups', () => {
  const a = dayPlan(SEED, 41).schools.filter((s) => s.satellite).map((s) => [s.id, s.a.x, s.a.y, total(s)]);
  const b = dayPlan(SEED, 41).schools.filter((s) => s.satellite).map((s) => [s.id, s.a.x, s.a.y, total(s)]);
  assert.deepEqual(a, b);
  assert.ok(a.length > 0);
});
