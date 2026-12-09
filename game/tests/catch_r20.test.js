// PLAN_R20 段1: the squid and the hand line catch less (C410)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS } from '../src/core/data.js';

test('段1: tuned numbers', () => {
  assert.equal(METHODS.ika.biteRateMax, 0.008);
  assert.equal(METHODS.ika.gatherRate, 0.000015);
  assert.equal(METHODS.handline.biteRateMax, 0.067);
  assert.equal(METHODS.handline.actPow, 2);
  assert.equal(METHODS.longline.biteRateMax, 0.00015);
});

test('段1: hand line bite strength by activity', () => {
  const m = METHODS.handline;
  const at = (a) => m.biteRateMax * Math.pow(a, m.actPow);
  assert.ok(Math.abs(at(1.5) - 0.15) <= 0.003);
  assert.ok(at(0.6) <= 0.06 * 0.45);
});
