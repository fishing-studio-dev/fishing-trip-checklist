// The low-frequency picture of a two-frequency sounder (PLAN_R16B 段4): it is a column for the screen only. The simulation
// never reads it, so it must not change a catch, and the picture shows what a wide, low beam shows (a school beside the boat).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage } from '../src/core/voyage.js';
import { snapshotVoyage, restoreVoyage } from '../src/core/voyageSnapshot.js';
import { pingColumn, LOW_COLS } from '../src/core/sounder.js';
import { depthAt } from '../src/core/sea.js';
import { EQUIPMENT, PROGRESSION } from '../src/core/data.js';
import { CALM, denseSchool, fishFor, simHash } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';

function es2Voyage({ withLow = true } = {}) {
  const p = createProfile({ worldSeed: 1, now: NOW });
  p.methods.handline.xp = PROGRESSION.xpTable[0];
  p.boat.model = 'cruiser_2';
  p.boat.slots = {
    helm_sounder: { uid: 'x1', itemId: 'sounder_es2' },
    starboard_reel: { uid: 'x2', itemId: 'reel_hand' },
    port_reel: null,
    stern_troll: null,
    deck_longline: null,
    starboard_hauler: null,
    hull_sonar: null,
    roof_lights: null,
  };
  const dep = markDeparture(p, NOW);
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [denseSchool()] }, start: { x: 1500, y: 1500, heading: 0 } });
  v.world.time = 8 * 3600;
  v.nextTrackT = v.world.time + 10;
  if (!withLow) {
    v.equip.sounder = { ...v.equip.sounder }; // (a copy: the table of equipment must keep its low frequency)
    delete v.equip.sounder.low;
  }
  return { dep, v };
}

test('the two-frequency sounders have a low frequency (wide, 0.5 m), the single one does not', () => {
  assert.equal(EQUIPMENT.sounder_es1w.sounder.low.halfAngleDeg, 23);
  assert.equal(EQUIPMENT.sounder_es1w.sounder.freq.low, '低 50k');
  for (const id of ['sounder_es2', 'sounder_sv1']) {
    const s = EQUIPMENT[id].sounder;
    assert.equal(s.low.halfAngleDeg, 23);
    assert.equal(s.low.binSize, 0.5);
    assert.equal(s.freq.main, '高 200k');
    assert.equal(s.freq.low, '低 50k');
  }
  assert.equal(EQUIPMENT.sounder_es1.sounder.low, undefined);
  assert.equal(EQUIPMENT.sounder_es1.sounder.freq.main, '50kHz');
});

test('over the school the low-frequency columns do not change the result: the same sea and catch with or without them', () => {
  const a = es2Voyage({ withLow: true });
  const b = es2Voyage({ withLow: false });
  const la = fishFor(a.v, 300);
  const lb = fishFor(b.v, 300);
  assert.ok(a.v.obs.low && a.v.obs.low.length > 0, 'the low columns were made');
  assert.ok(!b.v.obs.low || b.v.obs.low.length === 0);
  assert.equal(a.v.obs.pingCount, b.v.obs.pingCount);
  assert.equal(simHash(a.v), simHash(b.v));
  assert.deepEqual(la.landed, lb.landed);
});

test('a low column is made every second ping and at most 180 are kept; a saved voyage keeps the newest 20 and reads them back', () => {
  const { dep, v } = es2Voyage();
  advanceVoyage(v, 20); // 40 pings
  assert.equal(v.obs.pingCount, 40);
  assert.equal(v.obs.low.length, 20);
  assert.ok(v.obs.low.every((c) => c.ping % 2 === 0 && c.binSize === 0.5));
  assert.equal(v.obs.low[v.obs.low.length - 1].ping, 38);
  advanceVoyage(v, 400);
  assert.equal(v.obs.low.length, LOW_COLS);
  const snap = snapshotVoyage(v, NOW);
  assert.equal(snap.data.obs.low.length, 20);
  const r = restoreVoyage(JSON.parse(JSON.stringify(snap)), dep.activeVoyage);
  assert.ok(r.ok, r.reason);
  assert.equal(r.voyage.obs.low.length, 20);
  assert.ok(r.voyage.obs.low.every((c) => c.bins instanceof Uint8Array && c.ping % 2 === 0));
  // and the voyage goes on making them
  advanceVoyage(r.voyage, 10);
  assert.equal(r.voyage.obs.low.length, 30);
});

test('beside a small school the low frequency sees it and the high one does not (beam widths 46° and 12°)', () => {
  const spec = EQUIPMENT.sounder_es2.sounder;
  const school = denseSchool({ a: { x: 1500, y: 1500 }, sigmaH: 6, fixedOffBottom: 5 });
  const p = createProfile({ worldSeed: 1, now: NOW });
  const v = createVoyage(markDeparture(p, NOW), { scenario: { conditions: CALM, schools: [school] }, start: { x: 1500 + 24, y: 1500, heading: 0 } });
  v.world.time = 8 * 3600;
  const mean = (dx, s) => {
    let sum = 0;
    for (let k = 0; k < 6; k++) sum += pingColumn(v.world, 1500 + dx, 1500, s, k).maxFish;
    return sum / 6;
  };
  assert.ok(Math.abs(depthAt(1500, 1500) - 39.4) < 0.5, `depth ${depthAt(1500, 1500)}`);
  const lowSeen = mean(24, spec.low);
  const highSeen = mean(24, spec);
  assert.ok(lowSeen >= 0.5, `low ${lowSeen}`);
  assert.ok(highSeen < 0.05, `high ${highSeen}`);
  // 16 m away both see it, 28 m away neither does
  assert.ok(mean(16, spec.low) >= 0.9 && mean(16, spec) >= 0.9, `16 m: ${mean(16, spec.low)} ${mean(16, spec)}`);
  assert.ok(mean(28, spec.low) < 0.15 && mean(28, spec) < 0.15, `28 m: ${mean(28, spec.low)} ${mean(28, spec)}`);
});
