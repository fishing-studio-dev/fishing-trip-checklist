// 流され方の手助け (PLAN_R9 段4): the predicted drift of a boat with its engine stopped, and where to stop over a reef.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { predictDrift, driftStartFor, driftVelocity, driftOffTide, createBoatRuntime, stepBoat } from '../src/core/boat.js';
import { currentAt, windAt } from '../src/core/sea.js';
import { createWorld } from '../src/core/world.js';
import { BOATS, DIFFICULTY, DRIFT_AID } from '../src/core/data.js';

const skiff = BOATS.skiff_1 || Object.values(BOATS)[0];
const cond = (over = {}) => createWorld(77, 40, 9 * 3600, { conditions: { tideAmp: 0.6, windSpeed: 0, waterTemp: 18, ...over }, schools: [] }).cond;
const bearing = (dx, dy) => Math.atan2(dx, dy);
const diff = (a, b) => {
  let d = Math.abs(a - b);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return (d * 180) / Math.PI;
};

test('predictDrift: with no wind the line runs along the stream; with wind it leans by the hull windage and the wind speed', () => {
  const c0 = cond({ windSpeed: 0 });
  const t = 9 * 3600;
  const x = 2000;
  const y = 2500;
  const p0 = predictDrift(skiff, c0, t, x, y, 180, 5);
  assert.ok(p0.length > 20);
  const st = currentAt(c0, t, x, y);
  assert.ok(diff(bearing(p0[p0.length - 1].x - x, p0[p0.length - 1].y - y), bearing(st.x, st.y)) < 8, 'along the stream');
  const c1 = cond({ windSpeed: 12 });
  const d1 = driftVelocity(skiff, c1, t, x, y);
  const w = windAt(c1, t);
  const s1 = currentAt(c1, t, x, y);
  assert.ok(Math.abs(d1.x - (s1.x + w.x * skiff.windage)) < 1e-9 && Math.abs(d1.y - (s1.y + w.y * skiff.windage)) < 1e-9);
  assert.ok(driftOffTide(skiff, c1, t, x, y) >= 0);
});

test('predictDrift matches what stepBoat does with the engine stopped', () => {
  const c = cond({ windSpeed: 9 });
  const t = 9 * 3600;
  const boat = createBoatRuntime(skiff, 2000, 2500, 0);
  boat.speed = 0;
  const pts = predictDrift(skiff, c, t, boat.x, boat.y, 120, 5);
  for (let s = 0; s < 120; s += 0.1) stepBoat(boat, skiff, c, t + s, 0.1, 'drift');
  const end = pts[pts.length - 1];
  assert.ok(Math.hypot(end.x - boat.x, end.y - boat.y) < 12, `${Math.hypot(end.x - boat.x, end.y - boat.y)} m apart`);
});

test('predictDrift is pure: the same answer twice, and it does not touch the sea state or the random numbers', () => {
  const w = createWorld(77, 40, 9 * 3600, { conditions: { tideAmp: 0.6, windSpeed: 8, waterTemp: 18 }, schools: [] });
  const before = JSON.stringify(w.rng);
  const a = predictDrift(skiff, w.cond, 9 * 3600, 2000, 2500);
  const b = predictDrift(skiff, w.cond, 9 * 3600, 2000, 2500);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(w.rng), before);
});

test('driftStartFor: starting there and drifting carries the boat over the target', () => {
  const c = cond({ windSpeed: 7 });
  const t = 9 * 3600;
  const target = { x: 2200, y: 2600 };
  const start = driftStartFor(skiff, c, t, target, 30);
  assert.ok(start && start.speed > 0.02);
  const pts = predictDrift(skiff, c, t, start.x, start.y, 240, 2);
  const closest = Math.min(...pts.map((p) => Math.hypot(p.x - target.x, p.y - target.y)));
  assert.ok(closest <= 40, `closest ${closest.toFixed(0)} m`);
});

test('every difficulty has a drift aid: やさしい full, ふつう line, きびしい chip', () => {
  assert.equal(DIFFICULTY.easy.driftAid, 'full');
  assert.equal(DIFFICULTY.normal.driftAid, 'line');
  assert.equal(DIFFICULTY.hard.driftAid, 'chip');
  assert.ok(DRIFT_AID.lineS >= 120 && DRIFT_AID.warnDeg > 10);
});
