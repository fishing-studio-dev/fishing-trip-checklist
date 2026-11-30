// 重さ対策（第5期の後）: the speed-ups give the same answers as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage } from '../src/core/voyage.js';
import { snapshotVoyage, snapshotVoyageRaw, restoreVoyage } from '../src/core/voyageSnapshot.js';
import { createWorld, posesAt, schoolPose, schoolDensity } from '../src/core/world.js';

const NOW = '2026-11-30T00:00:00.000Z';

test('海上の保存：1回で作った保存文は、従来の保存と同じ中身で、そのまま読める', () => {
  const p = createProfile({ worldSeed: 77, now: NOW });
  p.day = 19;
  const dep = markDeparture(p, NOW);
  const v = createVoyage(dep, {});
  advanceVoyage(v, 300);
  const raw = snapshotVoyageRaw(v, '2026-11-30T01:00:00.000Z');
  assert.deepEqual(JSON.parse(raw), snapshotVoyage(v, '2026-11-30T01:00:00.000Z'));
  const r = restoreVoyage(raw, dep.activeVoyage);
  assert.ok(r.ok, r.reason);
  assert.equal(r.voyage.world.schools.length, v.world.schools.length);
});

test('近くだけ姿勢を求める：遠い群れの代わりの印は、どの点でも密度0（全部求めたときと同じ）', () => {
  const w = createWorld(77, 20, 8 * 3600);
  const near = { x: 2000, y: 2100, r: 120 };
  const part = posesAt(w, w.time, near);
  let stubs = 0;
  for (let i = 0; i < w.schools.length; i++) {
    if (!part[i].stub) continue;
    stubs++;
    const full = schoolPose(w.schools[i], w.time, w);
    for (const [dx, dy] of [[0, 0], [90, 0], [-90, 40], [0, -120], [120, 0]]) {
      const x = near.x + dx;
      const y = near.y + dy;
      assert.equal(schoolDensity(w.schools[i], part[i], x, y, 10), 0, `stub ${w.schools[i].id} reads zero`);
      assert.equal(schoolDensity(w.schools[i], full, x, y, 10), 0, `the full pose of ${w.schools[i].id} is zero here too`);
    }
  }
  assert.ok(stubs > w.schools.length * 0.8, `${stubs} of ${w.schools.length} schools are far`);
  // the schools left in full are posed exactly as before
  for (let i = 0; i < w.schools.length; i++) if (!part[i].stub) assert.deepEqual(part[i], schoolPose(w.schools[i], w.time, w));
});

test('近くだけ姿勢を求める：時間がたっても（潮表で群れが動いても）、遠いと判定した群れは近づいていない', () => {
  const w = createWorld(77, 20, 5 * 3600);
  const near = { x: -5600, y: 12400, r: 150 }; // beside a bank with reef schools
  for (let t = 5 * 3600; t < 17 * 3600; t += 900) {
    const part = posesAt(w, t, near);
    for (let i = 0; i < w.schools.length; i++) {
      if (!part[i].stub) continue;
      const full = schoolPose(w.schools[i], t, w);
      const d = Math.hypot(full.x - near.x, full.y - near.y);
      assert.ok(d > near.r + 3 * w.schools[i].sigmaH, `${w.schools[i].id} at ${t}: ${d.toFixed(0)} m`);
    }
  }
});
