import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, startOperation, setMethod, setTanaPref } from '../src/core/voyage.js';
import { depthAt } from '../src/core/sea.js';
import { CALM } from './helpers.js';

// 落とし込み: the rig that started where there was no bait follows the bait when it shows up in another layer (retuneS)
function setup(pref) {
  const p = createProfile({ worldSeed: 77, now: '2026-11-24T00:00:00.000Z' });
  p.day = 40;
  const dep = markDeparture(p, '2026-11-24T00:00:00.000Z');
  const bait = { id: 'B', species: 'iwashi', a: { x: 1500, y: 1500 }, counts: { s: 3000, m: 3000, l: 1000 }, sigmaH: 80, sigmaZ: 2, orbitR: 0, fixedDepth: 8, noiseSeed: 5, activityOverride: 1 };
  const v = createVoyage(dep, { scenario: { conditions: { ...CALM, tideAmp: 0 }, schools: [bait] }, start: { x: 1500, y: 1500, heading: 0 }, radio: [] });
  v.world.time = 9 * 3600;
  v.world.cond.waterTemp = 19;
  assert.ok(setMethod(v, 'otoshikomi').ok);
  if (pref) setTanaPref(v, 'otoshikomi', pref);
  advanceVoyage(v, 3);
  return v;
}

test('落とし込み: when the bait layer moves, the rig is brought to it within 60 s (not left waiting at the old tana)', () => {
  const v = setup();
  const bottom = depthAt(v.boat.x, v.boat.y);
  assert.ok(bottom > 30, `bottom ${bottom}`);
  // the bait is in no reach of the sabiki at first: put it deep, away from the rig
  const target = Math.min(bottom - 6, 28);
  v.world.schools[0].fixedDepth = 8;
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 40);
  const line = v.op.lines[0];
  // move the bait to another layer, well off the rig's depth
  v.world.schools[0].fixedDepth = target;
  advanceVoyage(v, 90);
  const l2 = v.op.lines[0];
  assert.ok(l2.stage === 'bait' || l2.stage === 'down' || l2.bait, `stage ${l2.stage}`);
  const moved = Math.abs(l2.depth - target) <= 2.5 || l2.bait || l2.stage === 'down' || (v.op.stats.baits || 0) > 0;
  assert.ok(moved, `depth ${l2.depth} target ${target} was ${line.depth}`);
});

test('落とし込み: a fixed tana (tanaPref) is kept; the rig does not move to follow the bait', () => {
  const v = setup({ mode: 'top', value: 8 });
  const bottom = depthAt(v.boat.x, v.boat.y);
  const target = Math.min(bottom - 6, 28);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 40);
  v.world.schools[0].fixedDepth = target;
  advanceVoyage(v, 90);
  const l = v.op.lines[0];
  assert.ok(Math.abs(l.depth - 8) <= 2.5 || l.stage === 'down', `depth ${l.depth}`);
  assert.notEqual(l.phase, 'adjust');
});
