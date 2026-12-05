// 落とし込みのムラ: the sabiki takes bait readily when the bait is thick and in the mood, hardly when it is thin or dull;
// the big fish bite far more in a good hour than in a dull one (METHODS.otoshikomi: sabiki.half, actPow).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, startOperation, setMethod, isOperating, stopOperation } from '../src/core/voyage.js';
import { CALM } from './helpers.js';

const NOW = '2026-11-24T00:00:00.000Z';

/** One rod on a stopped boat at (1500, 1500) with the schools given; the operation is started and the clock is read in whole seconds. */
function setup(schools, { tideAmp = 0, kick = 0 } = {}) {
  const p = createProfile({ worldSeed: 77, now: NOW });
  p.day = 40;
  p.boat.slots.starboard_reel = { uid: 'r1', itemId: 'reel_electric' };
  p.boat.slots.port_reel = null;
  const dep = markDeparture(p, NOW);
  const v = createVoyage(dep, { scenario: { conditions: { ...CALM, tideAmp }, schools }, start: { x: 1500, y: 1500, heading: 0 }, radio: [] });
  v.world.time = 9 * 3600;
  v.capacityKg = 1000;
  assert.ok(setMethod(v, 'otoshikomi').ok);
  advanceVoyage(v, 3 + kick); // (a different start of the sea's random draws for each trial)
  assert.ok(startOperation(v).ok);
  return v;
}

const bait = (n, extra = {}) => ({ id: 'B', species: 'iwashi', a: { x: 1500, y: 1500 }, counts: { s: n, m: n, l: Math.round(n / 3) }, sigmaH: 60, sigmaZ: 3, fixedDepth: 15, orbitR: 0, activityOverride: 1, ...extra });
const buri = (extra = {}) => ({ id: 'Y', species: 'buri', a: { x: 1500, y: 1500 }, counts: { s: 0, m: 300, l: 0 }, sigmaH: 600, sigmaZ: 5, depthFrac: 0.85, orbitR: 0, activityOverride: 1, ...extra });

/** Seconds from the sabiki reaching the bait layer to the first bait on the hook (cap 900 when none took). */
function attachSeconds(schools, kick, opts) {
  const v = setup(schools, { ...opts, kick });
  let t0 = null;
  for (let i = 0; i < 900; i++) {
    advanceVoyage(v, 1);
    if (t0 == null && v.op.lines[0].phase === 'sabiki') t0 = i;
    if (v.op.stats.baits >= 1) return t0 == null ? 0 : i - t0;
  }
  return 900;
}

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const TRIALS = [0, 1, 2, 3, 4, 5, 6, 7];

test('落とし込み: the same bait takes the sabiki far sooner in a good mood (食い気 1.5) than in a dull one (0.1)', () => {
  const dull = TRIALS.map((k) => attachSeconds([bait(8000, { activityOverride: 0.1 })], k));
  const good = TRIALS.map((k) => attachSeconds([bait(8000, { activityOverride: 1.5 })], k));
  assert.ok(median(dull) >= 3 * median(good) + 30, `dull ${dull.join(',')} vs good ${good.join(',')}`);
  assert.ok(dull.filter((s) => s >= 240).length >= 3, `a dull hour often gets nothing in 4 minutes: ${dull.join(',')}`);
  assert.ok(good.filter((s) => s >= 240).length <= 1, `a good hour almost always takes within 4 minutes: ${good.join(',')}`);
});

test('落とし込み: a thin show of bait (density about 0.001) takes the sabiki slowly, a thick one (about 0.05) quickly', () => {
  const thin = TRIALS.map((k) => attachSeconds([bait(170)], k));
  const thick = TRIALS.map((k) => attachSeconds([bait(8500)], k));
  assert.ok(median(thin) >= 3 * median(thick) + 20, `thin ${thin.join(',')} vs thick ${thick.join(',')}`);
});

test('落とし込み: the big fish bite far more often when they are feeding (食い気 1.5) than when dull (0.3)', () => {
  const bites = (act, kick) => {
    const v = setup([bait(8000), buri({ activityOverride: act })], { kick });
    advanceVoyage(v, 3600);
    const n = v.op.stats.bites;
    stopOperation(v, 'player');
    while (isOperating(v)) advanceVoyage(v, 1);
    return n;
  };
  const dull = [0, 1].map((k) => bites(0.3, k)).reduce((a, b) => a + b, 0);
  const good = [0, 1].map((k) => bites(1.5, k)).reduce((a, b) => a + b, 0);
  assert.ok(good >= 5 * Math.max(1, dull), `dull ${dull} vs good ${good}`);
});
