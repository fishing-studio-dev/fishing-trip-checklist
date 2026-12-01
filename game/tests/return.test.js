// 帰港の選択: 走って帰る／すぐ港へ — the same time and fuel, without the run being played (PLAN_R8 段4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { denseSchool, CALM } from './helpers.js';
import { advanceVoyage, createVoyage, returnToPort, returnEstimate, summarizeVoyage, startOperation, isOperating } from '../src/core/voyage.js';
import { settleVoyage } from '../src/core/economy.js';
import { createProfile, markDeparture, validateProfile } from '../src/core/profile.js';

const NOW = '2026-11-23T00:00:00.000Z';
const FAR = { x: 2200, y: 9000, heading: 0 };
/** A medium boat with an electric reel, 9 km out over a school. */
function setup() {
  const p0 = createProfile({ worldSeed: 42, now: NOW });
  p0.boat.model = 'cruiser_2';
  p0.boat.slots = { helm_sounder: { uid: 'x1', itemId: 'sounder_es2' }, starboard_reel: { uid: 'x2', itemId: 'reel_electric' }, port_reel: null, stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: null, roof_lights: null };
  assert.deepEqual(validateProfile(p0), []);
  const p = markDeparture(p0, NOW);
  const v = createVoyage(p, { scenario: { conditions: CALM, schools: [denseSchool({ a: { x: 2200, y: 9000 }, fixedOffBottom: 3 })] }, start: FAR });
  v.world.time = 8 * 3600;
  v.nextTrackT = v.world.time + 10;
  return { p, v };
}

function runHome(v) {
  returnToPort(v);
  for (let i = 0; i < 20000 && v.phase !== 'docked'; i++) advanceVoyage(v, 2);
  assert.equal(v.phase, 'docked');
}

test('すぐ港へ: the same time passes and the same distance is run as when the boat runs home', () => {
  const a = setup().v;
  const b = setup().v;
  const t0 = a.world.time;
  runHome(a);
  const r = returnToPort(b, false, { direct: true });
  assert.ok(r.ok && r.direct);
  assert.equal(b.phase, 'docked');
  const ta = a.world.time - t0;
  const tb = b.world.time - t0;
  assert.ok(Math.abs(tb - ta) / ta < 0.05, `time ${Math.round(ta)} s run / ${Math.round(tb)} s direct`);
  const da = summarizeVoyage(a).distanceM;
  const db = summarizeVoyage(b).distanceM;
  assert.ok(Math.abs(db - da) / da < 0.03, `distance ${da} m run / ${db} m direct`);
  // the estimate before pressing says the same
  const est = returnEstimate(setup().v);
  assert.ok(Math.abs(est.seconds - tb) < 1 && Math.abs(est.distM - db) / db < 0.03);
});

test('すぐ港へ: nothing is seen on the way (no sounder columns), the catch and the hold are the same, and it settles like any landing', () => {
  const a = setup();
  const b = setup();
  for (const { v } of [a, b]) {
    advanceVoyage(v, 2);
    const st = startOperation(v);
    assert.ok(st.ok, st.reason);
    advanceVoyage(v, 600);
  }
  const holdA = a.v.hold.count;
  assert.ok(holdA > 0);
  runHome(a.v);
  const pingsBefore = b.v.obs.pingCount;
  const r = returnToPort(b.v, false, { direct: true });
  assert.ok(r.ok);
  // the operation is wound up first, then the trip is skipped
  for (let i = 0; i < 400 && b.v.phase !== 'docked'; i++) advanceVoyage(b.v, 1);
  assert.equal(b.v.phase, 'docked');
  assert.equal(b.v.obs.pingCount < pingsBefore + 600, true, 'no columns for the run home');
  assert.equal(b.v.hold.count, a.v.hold.count, 'the same fish in the hold');
  const sa = settleVoyage(a.p, summarizeVoyage(a.v));
  const sb = settleVoyage(b.p, summarizeVoyage(b.v));
  assert.ok(sa.ok && sb.ok, `${sa.reason} ${sb.reason}`);
  assert.deepEqual(validateProfile(sb.profile), []);
  assert.ok(Math.abs(sb.receipt.sales - sa.receipt.sales) / sa.receipt.sales < 0.05, 'the same catch is sold');
});

test('すぐ港へ is for a boat that is not fishing and has no line out; a fishing boat winds up first; steering or fishing again cancels the wish', () => {
  const { v } = setup();
  advanceVoyage(v, 2);
  const st = startOperation(v);
  assert.ok(st.ok, st.reason);
  assert.ok(isOperating(v));
  const r = returnToPort(v, false, { direct: true });
  assert.ok(r.ok && !r.direct, 'still fishing: it will go home after the gear is up');
  assert.equal(v.directHome, true);
  for (let i = 0; i < 600 && v.phase !== 'docked'; i++) advanceVoyage(v, 1);
  assert.equal(v.phase, 'docked');
  // a plain run home clears the wish
  const w = setup().v;
  returnToPort(w, false, { direct: true });
  assert.equal(w.phase, 'docked');
  const x = setup().v;
  returnToPort(x, false, { direct: false });
  assert.equal(x.directHome, false);
  assert.ok(x.autopilot && x.autopilot.kind === 'return');
  assert.equal(x.phase, 'sea');
});

test('すぐ港へ is deterministic: the same input gives the same state', () => {
  const run = () => {
    const { v } = setup();
    advanceVoyage(v, 30);
    returnToPort(v, false, { direct: true });
    return [v.world.time.toFixed(6), v.boat.distance.toFixed(3), v.phase, v.track.length];
  };
  assert.deepEqual(run(), run());
});
