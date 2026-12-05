// The two-frequency sounders (PLAN_R16C 段2): ES-1W fits the small boat; the automatic tana reads the wide low beam only when
// the narrow high beam shows nothing; a voyage saved at sea reads the same way after it is picked up again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage } from '../src/core/voyage.js';
import { snapshotVoyage, restoreVoyage } from '../src/core/voyageSnapshot.js';
import { readTana } from '../src/core/sounder.js';
import { EQUIPMENT, BOATS, METHODS, fits } from '../src/core/data.js';
import { CALM, denseSchool, coreHash } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';

function atEast(dx, sounder = 'sounder_es2', seconds = 20) {
  const p = createProfile({ worldSeed: 1, now: NOW });
  p.methods.handline.xp = 0;
  p.boat.model = 'cruiser_2';
  p.boat.slots = { helm_sounder: { uid: 'x1', itemId: sounder }, starboard_reel: { uid: 'x2', itemId: 'reel_hand' }, port_reel: null, stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: null, roof_lights: null };
  const dep = markDeparture(p, NOW);
  const school = denseSchool({ a: { x: 1500, y: 1500 }, sigmaH: 6, fixedOffBottom: 5 });
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [school] }, start: { x: 1500 + dx, y: 1500, heading: 0 } });
  v.world.time = 8 * 3600;
  v.nextTrackT = v.world.time + 10;
  advanceVoyage(v, seconds);
  return { dep, v };
}

test('ES-1W fits the small boat\'s helm and the cruiser\'s, costs 35,000 and is a two-frequency sounder', () => {
  const it = EQUIPMENT.sounder_es1w;
  assert.equal(it.price, 35000);
  const helm = (m) => BOATS[m].slots.find((s) => s.id === 'helm_sounder');
  assert.ok(fits(it, helm('skiff_1')));
  assert.ok(fits(it, helm('cruiser_2')));
  assert.ok(it.sounder.low && it.sounder.halfAngleDeg === 7.5);
  assert.equal(EQUIPMENT.sounder_es2.sounder.halfAngleDeg, 6);
  assert.equal(EQUIPMENT.sounder_sv1.sounder.halfAngleDeg, 6);
  // the plotter sounders have a 5 m chart and map; the small ones do not
  assert.equal(EQUIPMENT.sounder_es2.sounder.chartStep, 5);
  assert.equal(EQUIPMENT.sounder_sv1.sounder.chartStep, 5);
  assert.equal(EQUIPMENT.sounder_es2.sounder.mapping, 'line');
  assert.equal(EQUIPMENT.sounder_sv1.sounder.mapping, 'swath');
  assert.ok(!it.sounder.mapping && !it.sounder.chartStep && !EQUIPMENT.sounder_es1.sounder.mapping);
});

test('the automatic tana reads the low beam only when the high beam shows nothing', () => {
  const m = METHODS.handline;
  const beside = atEast(24).v;
  const r = readTana(beside.obs, m, 80);
  assert.equal(r.source, 'echo');
  assert.equal(r.band, 'low');
  assert.ok(Math.abs(r.echoDepth - 36.75) < 3, `echo ${r.echoDepth}`);
  const over = readTana(atEast(0).v.obs, m, 80);
  assert.equal(over.source, 'echo');
  assert.equal(over.band, undefined);
  assert.equal(readTana(atEast(40).v.obs, m, 80).source, 'bottom');
  // a single-frequency sounder has no low columns and reads the bottom
  const es1 = atEast(24, 'sounder_es1').v;
  assert.equal(readTana(es1.obs, m, 80).source, 'bottom');
  assert.ok(!es1.obs.low || es1.obs.low.length === 0);
});

test('a voyage saved at sea and picked up again reads the same tana and goes on the same way', () => {
  const m = METHODS.handline;
  const { dep, v } = atEast(24);
  const snap = snapshotVoyage(v, NOW);
  const r = restoreVoyage(JSON.parse(JSON.stringify(snap)), dep.activeVoyage);
  assert.ok(r.ok, r.reason);
  const w = r.voyage;
  assert.equal(w.obs.low.length, 20);
  assert.ok(w.obs.low.every((c) => c.bins instanceof Uint8Array && c.ping != null));
  const a = readTana(v.obs, m, 80);
  const b = readTana(w.obs, m, 80);
  assert.equal(b.source, 'echo');
  assert.equal(b.band, 'low');
  assert.equal(b.tana, a.tana);
  advanceVoyage(v, 60);
  advanceVoyage(w, 60);
  assert.equal(coreHash(w), coreHash(v));
});
