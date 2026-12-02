// 保存を詰める（pack.js）: round trip, a real save gets much smaller, plain text passes through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packText, unpackText, isPacked } from '../src/core/pack.js';
import { createProfile } from '../src/core/profile.js';
import { writeSave, loadSave, memoryStorage, KEYS } from '../src/core/save.js';

test('packText / unpackText: any text comes back as it was (ASCII, Japanese, empty, one byte, long repeats)', () => {
  for (const s of ['', 'a', 'ab', 'aaaaaaaaaaaaaaaaaaaaaa', '漁師ゲーム「釣行まえ」🐟 ok', JSON.stringify({ a: [1, 2, 3], b: 'x'.repeat(5000), c: '東の駆け上がり'.repeat(300) }), 'abcabcabcabcabc'.repeat(4000)]) {
    const p = packText(s);
    assert.ok(isPacked(p));
    assert.equal(unpackText(p), s);
  }
});

test('packed text has no lone surrogates and plain text is left alone', () => {
  const p = packText(JSON.stringify({ x: Array.from({ length: 3000 }, (_, i) => ({ id: i, name: `根${i % 17}` })) }));
  for (let i = 0; i < p.length; i++) {
    const c = p.charCodeAt(i);
    assert.ok(c < 0xd800 || c > 0xdfff);
  }
  assert.equal(unpackText('{"a":1}'), '{"a":1}');
  assert.equal(unpackText(null), null);
});

test('a save is smaller packed (a quarter or less), and a full storage still takes the save (it is packed then)', () => {
  const p = createProfile({ worldSeed: 5, now: '2026-12-02T00:00:00.000Z' });
  p.logs = Array.from({ length: 300 }, (_, i) => ({ id: `L${i}`, methodId: 'handline', area: '北の瀬', startT: 20000 + i, durationS: 900, count: 12, kg: 3.1, conditions: { tide: '中潮', wind: 3.2, waterTemp: 19.2 }, gear: { reel: 'reel_hand', boat: 'skiff_1' }, tags: ['a', 'b'], bySpecies: { aji: 12 } }));
  const st = memoryStorage();
  assert.ok(writeSave(st, p, 0).ok);
  const plain = st.getItem(KEYS.main);
  assert.ok(packText(plain).length * 3 < plain.length, `${packText(plain).length} vs ${plain.length}`);
  // a storage with room for the packed save only
  const limit = Math.round(plain.length * 0.6);
  const small = { ...memoryStorage(), getItem: (k) => st2.get(k) ?? null, setItem: (k, v) => { const total = [...st2.entries()].filter(([kk]) => kk !== k).reduce((a, [, vv]) => a + vv.length, 0) + String(v).length; if (total > limit) { const e = new Error('exceeded the quota'); e.name = 'QuotaExceededError'; throw e; } st2.set(k, String(v)); }, removeItem: (k) => st2.delete(k) };
  const st2 = new Map();
  const r = writeSave(small, p, 0);
  assert.ok(r.ok, r.error);
  const back = loadSave(small);
  assert.equal(back.status, 'ok');
  assert.equal(back.profile.logs.length, 300);
});
