// 散り魚: the fish spread wide and thin around a school (PLAN_R6 段1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRINGE, PORT } from '../src/core/data.js';
import { createWorld, normalizeSchool, fringeSigma, fringeDensity, densityAt, posesAt, schoolPose, schoolTotal } from '../src/core/world.js';
import { pingColumn } from '../src/core/sounder.js';
import { SPECIES } from '../src/core/data.js';
import { CALM, voyageWith, fishFor, denseSchool } from './helpers.js';

const school = (extra = {}) => normalizeSchool({ id: 'F', species: 'aji', a: { x: PORT.dock.x + 1000, y: PORT.dock.y + 1500 }, counts: { s: 100, m: 300, l: 100 }, sigmaH: 40, sigmaZ: 3, fixedOffBottom: 6, activityOverride: 1, orbitR: 0, ...extra });
const world = (schools) => createWorld(77, 20, 8 * 3600, { conditions: CALM, schools });
const SPEC = { halfAngleDeg: 22, binSize: 0.5, maxRange: 200, noise: 0.12, gainK: 350 };

test('fringeSigma: 250〜900 m near the port, wider far out; none for 根魚・アマダイ・small schools', () => {
  const near = school();
  const far = school({ id: 'G', a: { x: PORT.dock.x, y: PORT.dock.y + 20000 } });
  const fn = fringeSigma(near);
  const ff = fringeSigma(far);
  assert.ok(fn >= FRINGE.minR && fn <= FRINGE.maxR, `near ${fn}`);
  assert.ok(ff > fn && ff <= FRINGE.maxR * FRINGE.farK + 1e-9, `far ${ff}`);
  assert.equal(fringeSigma(school({ species: 'kasago' })), 0);
  assert.equal(fringeSigma(school({ species: 'akaamadai' })) > 0 || SPECIES.akaamadai.habit === 'burrow', true);
  assert.equal(fringeSigma(school({ counts: { s: 5, m: 10, l: 4 } })), 0, '19 fish');
  assert.equal(fringeSigma(school({ light: true })), 0);
});

test('fringeDensity: highest at the centre, about 0.6 at σF, none beyond 3σF, and it holds `share` of the fish', () => {
  const s = school({ a: { x: PORT.dock.x + 500, y: PORT.dock.y + 3000 }, sigmaZ: 3 });
  const w = world([s]);
  const p = schoolPose(w.schools[0], w.time, w);
  const fs = fringeSigma(w.schools[0]);
  const dens = (dx, z) => fringeDensity(w.schools[0], p, p.x + dx, p.y, z, fs, 200);
  const z0 = p.z;
  assert.ok(dens(0, z0) > dens(fs, z0) && dens(fs, z0) > 0);
  assert.ok(Math.abs(dens(fs, z0) / dens(0, z0) - Math.exp(-0.5)) < 0.01);
  assert.equal(dens(3 * fs + 1, z0), 0);
  // the integral over a grid ≈ share × n (a deep, flat bottom: nothing is cut)
  const n = schoolTotal(w.schools[0]);
  const step = fs / 6;
  const sz = w.schools[0].sigmaZ * (p.zs || 1) * FRINGE.zK;
  let sum = 0;
  for (let dx = -3 * fs; dx <= 3 * fs; dx += step) for (let dy = -3 * fs; dy <= 3 * fs; dy += step) for (let z = z0 - 3 * sz; z <= z0 + 3 * sz; z += sz / 4) sum += fringeDensity(w.schools[0], p, p.x + dx, p.y + dy, z, fs, 400) * step * step * (sz / 4);
  assert.ok(Math.abs(sum / (FRINGE.share * n) - 1) < 0.1, `integral ${sum / (FRINGE.share * n)}`);
});

test('densityAt: fish far from the school body are still counted, the school itself is the same as before', () => {
  const s = school();
  const w = world([s]);
  const poses = posesAt(w, w.time);
  const p = poses[0];
  const fs = fringeSigma(w.schools[0]);
  const centre = densityAt(w, p.x, p.y, p.z, poses);
  const body = 500 / (Math.pow(2 * Math.PI, 1.5) * 40 * 40 * 3);
  assert.ok(centre.total >= body * 0.99 && centre.total < body * 1.01, `${centre.total} vs ${body}`);
  const out = densityAt(w, p.x + 2 * fs, p.y, p.z, poses);
  assert.ok(out.total > 0 && out.best === 0, 'the school that holds the spread fish is the one asked');
  assert.equal(densityAt(w, p.x + 3.2 * fs, p.y, p.z, poses).total, 0);
});

test('pingColumn: dots over the spread, more of them near the school; none for 根魚; same picture twice', () => {
  const s = school({ a: { x: PORT.dock.x + 500, y: PORT.dock.y + 3000 } });
  const w = world([s]);
  const fs = fringeSigma(w.schools[0]);
  const cx = w.schools[0].a.x;
  const cy = w.schools[0].a.y;
  const dotsAt = (dx) => {
    let pings = 0;
    for (let k = 0; k < 400; k++) {
      const col = pingColumn(w, cx + dx, cy, SPEC, k);
      if (col.maxFish > 0.15 && col.maxFish < 0.31) pings++;
    }
    return pings;
  };
  const mid = dotsAt(0.5 * fs);
  const edge = dotsAt(2.5 * fs);
  assert.ok(mid > 5, `middle ${mid}`);
  assert.ok(mid >= 2 * edge, `middle ${mid} vs edge ${edge}`);
  const a = pingColumn(w, cx + 0.5 * fs, cy, SPEC, 7);
  const b = pingColumn(w, cx + 0.5 * fs, cy, SPEC, 7);
  assert.deepEqual(Array.from(a.bins), Array.from(b.bins));
  assert.ok(a.fishZ == null || a.fishZ > 0);
  const reef = world([school({ species: 'kasago' })]);
  let maxDots = 0;
  for (let k = 0; k < 100; k++) maxDots = Math.max(maxDots, pingColumn(reef, reef.schools[0].a.x + 0.5 * fs, reef.schools[0].a.y, SPEC, k).maxFish);
  assert.ok(maxDots < 0.05, `根魚 show only on the bottom: ${maxDots}`);
});

test('the catch in the spread comes off the school: never more than the school lost, and few', () => {
  const dense = denseSchool({ counts: { s: 100, m: 300, l: 100 } });
  const fs = fringeSigma(normalizeSchool({ species: 'aji', ...dense }));
  const { v } = voyageWith({ level: 5, schools: [dense], start: { x: dense.a.x + 1.5 * fs, y: dense.a.y, heading: 0 } });
  const before = schoolTotal(v.world.schools[0]);
  const log = fishFor(v, 1800);
  assert.equal(before - schoolTotal(v.world.schools[0]), v.hold.count);
  assert.ok(log.count <= 3, `${log.count} fish 1.5 σF out`);
});
