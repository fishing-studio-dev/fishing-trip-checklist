// PLAN_R20 段3: the prices of boats and gear and the costs of a voyage (C413). The price of fish is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, summarizeVoyage } from '../src/core/voyage.js';
import { settleVoyage } from '../src/core/economy.js';
import { EQUIPMENT, BOATS, BOAT_OFFERS, ECONOMY, CREW, LONGLINE_LINES } from '../src/core/data.js';
import { CALM } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';

test('段3: prices of gear and boats', () => {
  const gear = { sounder_es1w: 46000, sounder_es2: 91000, sounder_sv1: 234000, reel_electric: 29000, troll_tr1: 20000, troll_tr2: 72000, longline_ll1: 24000, sonar_cs1: 390000, hauler_lh1: 52000, rod_jg1: 24000, lights_ld1: 117000, lights_mh1: 195000, machine_af1: 59000 };
  for (const [k, v] of Object.entries(gear)) assert.equal(EQUIPMENT[k].price, v, k);
  assert.equal(LONGLINE_LINES.extraPrice, 20000);
  const offers = { new_cruiser: 840000, used_cruiser_a: 460000, used_cruiser_b: 640000, new_skiff: 240000, used_skiff: 140000 };
  for (const [k, v] of Object.entries(offers)) assert.equal(BOAT_OFFERS.find((o) => o.id === k).price, v, k);
  assert.equal(BOATS.skiff_1.tradeIn, 80000);
  assert.equal(BOATS.cruiser_2.tradeIn, 360000);
});

test('段3: running costs', () => {
  assert.equal(ECONOMY.tripBaseCost, 3000);
  assert.equal(ECONOMY.fuelPerKm, 100);
  assert.equal(BOATS.skiff_1.fuelPerKm, 100);
  assert.equal(BOATS.cruiser_2.fuelPerKm, 200);
  assert.equal(CREW.wage, 12000);
});

function costsOf(model, km, crew) {
  const p = createProfile({ worldSeed: 1, now: NOW });
  if (model === 'cruiser_2') {
    p.boat.model = 'cruiser_2';
    p.boat.slots = { helm_sounder: { uid: 'x1', itemId: 'sounder_es1' }, starboard_reel: { uid: 'x2', itemId: 'reel_hand' }, port_reel: null, stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: null, roof_lights: null };
  }
  p.funds = 100000;
  const dep = markDeparture(p, NOW, null, { crew });
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [] }, start: { x: 1500, y: 1500, heading: 0 } });
  v.boat.distance = km * 1000;
  const res = settleVoyage(dep, { ...summarizeVoyage(v), id: dep.activeVoyage.id });
  assert.ok(res.ok, res.reason);
  return res.receipt.costs;
}

test('段3: a 7 km skiff voyage costs 3000 + 7 x 100; a 14 km cruiser voyage with a deckhand 3000 + 14 x 200 + 12000', () => {
  assert.equal(costsOf('skiff_1', 7, 0).total, 3000 + 7 * 100);
  assert.equal(costsOf('cruiser_2', 14, 1).total, 3000 + 14 * 200 + 12000);
});
