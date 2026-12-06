// 魚の絵（PLAN_R18 段4）: every species is drawn, sizes follow the weight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FISH_LOOK, fishCm, fishUnits, drawFish } from '../src/ui/fish2d.js';
import { SPECIES } from '../src/core/data.js';

test('every species has a look', () => {
  for (const id of Object.keys(SPECIES)) assert.ok(FISH_LOOK[id], `no look for ${id}`);
  for (const id of Object.keys(FISH_LOOK)) assert.ok(SPECIES[id], `no species for ${id}`);
});

test('fishCm grows with the weight; fishUnits stays between 0.07 and 0.6', () => {
  assert.ok(fishCm('buri', 5) > fishCm('buri', 2));
  const aji = fishCm('aji', 0.25);
  assert.ok(aji >= 20 && aji <= 35, `aji ${aji}`);
  const buri = fishCm('buri', 5);
  assert.ok(buri >= 65 && buri <= 95, `buri ${buri}`);
  for (const id of Object.keys(SPECIES)) {
    assert.ok(fishUnits(id, 0.01) >= 0.07, `${id} small`);
    assert.ok(fishUnits(id, 80) <= 0.6, `${id} big`);
  }
});

test('drawFish draws every species without an error', () => {
  const ctx = new Proxy({}, {
    get: (t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : typeof k === 'string' ? (t[k] !== undefined ? t[k] : () => {}) : undefined),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  for (const id of Object.keys(SPECIES)) {
    for (const len of [12, 40, 200]) {
      for (const flap of [-1, 0, 1]) drawFish(ctx, id, len, { flap });
    }
  }
});
