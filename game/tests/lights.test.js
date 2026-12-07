// PLAN_R19 段3: the metal-halide lamp (MH-4) against the LED lamp (LD-1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, startOperation, stopOperation, setMethod, summarizeVoyage, returnToPort } from '../src/core/voyage.js';
import { settleVoyage } from '../src/core/economy.js';
import { EQUIPMENT, GUIDES } from '../src/core/data.js';
import { CALM } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';
const squid = (extra = {}) => ({ id: 'SQ', species: 'kensaki', a: { x: 1400, y: 1800 }, counts: { s: 150, m: 250, l: 100 }, sigmaH: 150, sigmaZ: 4, orbitR: 0, ...extra });

function voyage({ lightsId = 'lights_ld1', schools = [squid()], x = 1400, y = 1800 } = {}) {
  const p = createProfile({ worldSeed: 9, now: NOW });
  p.boat.slots.roof_lights = { uid: 'L1', itemId: lightsId };
  const dep = markDeparture(p, NOW, null, { night: true });
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools }, start: { x, y, heading: 0 } });
  setMethod(v, 'ika');
  return { dep, v };
}

function run(v, startH, seconds) {
  v.world.time = startH * 3600;
  advanceVoyage(v, 3);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, seconds);
}

test('the metal-halide lamp draws more squid than the LED lamp from the same sea', () => {
  const far = [squid({ a: { x: 1400, y: 2150 } })];
  const g = {};
  for (const id of ['lights_ld1', 'lights_mh1']) {
    const { v } = voyage({ lightsId: id, schools: far });
    run(v, 18, 2 * 3600);
    g[id] = v.op.stats.gathered || 0;
  }
  assert.ok(g.lights_mh1 > g.lights_ld1 * 1.5, JSON.stringify(g));
});

test("the lamp's lit time is counted only after dark and charged at settlement", () => {
  const day = voyage({ lightsId: 'lights_mh1' });
  run(day.v, 13, 1800);
  assert.equal(day.v.lightsLitS || 0, 0);

  const settle = (id) => {
    const { dep, v } = voyage({ lightsId: id });
    run(v, 19, 3600);
    stopOperation(v, 'player');
    returnToPort(v);
    for (let i = 0; i < 8000 && v.phase !== 'docked'; i++) advanceVoyage(v, 1);
    return { v, s: settleVoyage(dep, summarizeVoyage(v)) };
  };
  const mh = settle('lights_mh1');
  assert.ok(mh.v.lightsLitS >= 3500 && mh.v.lightsLitS <= 3700, String(mh.v.lightsLitS));
  assert.ok(mh.s.ok, mh.s.reason);
  assert.equal(mh.s.receipt.costs.lights, Math.round((mh.v.lightsLitS / 3600) * 1000));
  assert.ok(mh.s.receipt.costs.lights > 0);
  const c = mh.s.receipt.costs;
  assert.equal(c.total, c.base + c.fuel + c.crew + c.jigs + c.lights);
  const led = settle('lights_ld1');
  assert.equal(led.s.receipt.costs.lights, 0);
});

test('lamp data', () => {
  const mh = EQUIPMENT.lights_mh1;
  const ld = EQUIPMENT.lights_ld1;
  assert.equal(mh.type, 'lights');
  assert.equal(mh.mount, 'lights');
  assert.ok(mh.price > ld.price);
  assert.ok(mh.lights.power > 1);
  assert.ok(mh.lights.reach > ld.lights.reach);
  assert.ok(mh.lights.fuelPerHour > 0);
  assert.ok(GUIDES.lights_mh1);
});
