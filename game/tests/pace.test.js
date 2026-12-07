// PLAN_R19 段1: a day at the default speed is about 20 minutes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIME } from '../src/core/data.js';

const S = TIME.SCALE;
const m = TIME.USER_MULT[TIME.DEFAULT_MULT_IDX];
const min = (sailH, opH, key) => (sailH * 3600 / (S.sail * m) + opH * 3600 / (S[key] * m)) / 60;

test('every situation has a positive scale', () => {
  for (const k of ['sail', 'operate', 'troll', 'auto']) assert.ok(S[k] > 0, k);
});

test('a drifting day (sail 3h, drift 6h) takes 17-23 minutes at the default speed', () => {
  const t = min(3, 6, 'operate');
  assert.ok(t >= 17 && t <= 23, String(t));
});

test('a trolling day (sail 2h, troll 7h) takes 15-23 minutes', () => {
  const t = min(2, 7, 'troll');
  assert.ok(t >= 15 && t <= 23, String(t));
});

test('an autopilot day (auto 4h, drift 5h) takes 11-23 minutes', () => {
  const t = (4 * 3600 / (S.auto * m) + 5 * 3600 / (S.operate * m)) / 60;
  assert.ok(t >= 11 && t <= 23, String(t));
});

test('trolling is not sped up (C325)', () => {
  assert.ok(S.troll <= 15);
});
