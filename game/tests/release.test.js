// 魚倉に入らない魚はリリース: fish that do not fit in what is left of the hold are let go back to their school
// when they come aboard (not refused at the bite), so the hold never goes over its capacity and no fish is lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, startOperation, stopOperation, isOperating, setMethod, addRoutePoint, haulLongline } from '../src/core/voyage.js';
import { minFishKg, RELEASE_STREAK_STOP } from '../src/core/fishing.js';
import { SPECIES, PROGRESSION } from '../src/core/data.js';
import { CALM, voyageWith, denseSchool, sawaraSchool, totalFish } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';

test('一本釣り: a small hold is filled to the brim and never over; the rest is released and goes back to the school', () => {
  const cap = 3;
  const { v } = voyageWith({ level: 10, reel: 'reel_electric', capacityKg: cap, schools: [denseSchool()] });
  const before = totalFish(v.world);
  advanceVoyage(v, 3);
  assert.ok(startOperation(v).ok);
  let maxKg = 0;
  for (let i = 0; i < 7200 && isOperating(v); i++) {
    advanceVoyage(v, 1);
    maxKg = Math.max(maxKg, v.hold.kg);
    assert.equal(totalFish(v.world) + v.hold.count + (isOperating(v) ? v.op.lines.reduce((a, l) => a + l.hooks.filter((h) => h.fish).length, 0) : 0), before, 'every fish is in the sea, on a hook or in the hold');
  }
  assert.equal(isOperating(v), false);
  const log = v.logs[0];
  assert.equal(log.endReason, 'hold_full');
  assert.ok(maxKg <= cap, `hold ${maxKg}kg <= ${cap}kg`);
  assert.ok(cap - v.hold.kg < minFishKg('aji') || v.op === null, `what is left (${cap - v.hold.kg}) is below the smallest アジ`);
  assert.ok(log.released > 0, `released ${log.released}`);
  assert.equal(log.count, v.hold.count, 'the log counts only the fish kept');
  assert.equal(totalFish(v.world) + v.hold.count, before, 'the released fish went back to the school');
  assert.ok(v.messages.some((m) => /魚倉に入らないので、マアジ\d+尾（約[\d.]+kg）をリリースした（残り[\d.]+kg）/.test(m.text)), 'the release is told');
});

test('落とし込み: ブリ that never fit (9 kg in a 5 kg gap) are released five times and the operation stops; the hold stays as it was', () => {
  const p = createProfile({ worldSeed: 77, now: NOW });
  p.day = 40;
  p.boat.slots.starboard_reel = { uid: 'r1', itemId: 'reel_electric' };
  const dep = markDeparture(p, NOW);
  const bait = { id: 'B', species: 'iwashi', a: { x: 1500, y: 1500 }, counts: { s: 3000, m: 3000, l: 1000 }, sigmaH: 60, sigmaZ: 3, fixedDepth: 15, orbitR: 0, activityOverride: 1 };
  const buri = { id: 'Y', species: 'buri', a: { x: 1500, y: 1500 }, counts: { s: 0, m: 0, l: 40 }, sigmaH: 60, sigmaZ: 5, depthFrac: 0.85, activityOverride: 1.5, orbitR: 0 };
  const v = createVoyage(dep, { scenario: { conditions: { ...CALM, tideAmp: 0.3 }, schools: [bait, buri] }, start: { x: 1500, y: 1500, heading: 0 }, radio: [] });
  v.world.time = 9 * 3600;
  v.capacityKg = 5;
  assert.ok(setMethod(v, 'otoshikomi').ok);
  const before = totalFish(v.world);
  advanceVoyage(v, 3);
  assert.ok(startOperation(v).ok);
  let guard = 0;
  while (isOperating(v) && guard++ < 3 * 3600) advanceVoyage(v, 1);
  assert.equal(isOperating(v), false, 'the operation stopped by itself');
  const log = v.logs[0];
  assert.equal(log.endReason, 'hold_full');
  assert.equal(log.count, 0);
  assert.equal(log.released, RELEASE_STREAK_STOP, 'five releases in a row, then it stops');
  assert.equal(v.hold.kg, 0);
  assert.equal(v.hold.count, 0);
  assert.ok(v.messages.some((m) => /魚倉に入る大きさの魚が掛からないので、操業を止めました（残り5\.0kg）/.test(m.text)));
  assert.ok(v.messages.some((m) => /ブリ1本（約9kg）をリリースした（残り5\.0kg）/.test(m.text)));
  // the bait went down on the hook and was eaten: only the bait's own fish are missing from the sea
  assert.ok(totalFish(v.world) + v.hold.count <= before);
  assert.equal(v.world.schools.find((s) => s.id === 'Y').counts.l, 40, 'every ブリ went back to the school');
});

test('曳縄: a small hold is never exceeded; what does not fit is released', () => {
  const { v } = voyageWith({ troll: true, method: 'troll', trollLevel: 10, schools: [sawaraSchool()], start: { x: 1500, y: 1500, heading: 0 }, capacityKg: 3 });
  const before = totalFish(v.world);
  addRoutePoint(v, { x: 1500, y: 1900 });
  advanceVoyage(v, 2);
  assert.ok(startOperation(v).ok);
  let maxKg = 0;
  for (let i = 0; i < 7200 && isOperating(v); i++) {
    advanceVoyage(v, 1);
    maxKg = Math.max(maxKg, v.hold.kg);
  }
  assert.equal(isOperating(v), false);
  assert.ok(maxKg <= 3, `hold ${maxKg} <= 3`);
  assert.equal(v.logs[0].endReason, 'hold_full');
  assert.ok(v.logs[0].released > 0, `released ${v.logs[0].released}`);
  assert.equal(totalFish(v.world) + v.hold.count, before);
  void stopOperation;
});

test('延縄: a haul into a small hold tells no release line per fish; the closing message carries the count', () => {
  const p = createProfile({ worldSeed: 5, now: NOW });
  p.methods.longline.xp = PROGRESSION.xpTable[0];
  p.boat.slots.stern_troll = { uid: 'L1', itemId: 'longline_ll1' };
  const dep = markDeparture(p, NOW);
  const madai = { id: 'MD', species: 'madai', a: { x: 1150, y: 1900 }, counts: { s: 36, m: 66, l: 18 }, sigmaH: 150, sigmaZ: 2, activityOverride: 1, orbitR: 0 };
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [madai] }, start: { x: 1150, y: 1580, heading: 0 }, method: 'longline' });
  v.world.time = 8 * 3600;
  v.nextTrackT = v.world.time + 10;
  v.capacityKg = 3;
  advanceVoyage(v, 2);
  assert.ok(startOperation(v).ok);
  for (let i = 0; i < 6000 && !(v.line && v.line.state === 'soaking'); i++) advanceVoyage(v, 1);
  advanceVoyage(v, 2700);
  assert.ok(haulLongline(v).ok);
  for (let i = 0; i < 40000 && !(v.line && v.line.state === 'aboard'); i++) advanceVoyage(v, 1);
  assert.ok(v.line.released > 0, `released ${v.line.released}`);
  assert.equal(v.messages.filter((m) => /魚倉に入らないので/.test(m.text)).length, 0, 'no per-fish release line');
  assert.ok(v.messages.some((m) => /揚げ縄終了.*リリース\d+尾/.test(m.text)), 'the closing message counts the releases');
});

test('minFishKg: the smallest size of one species or of several', () => {
  assert.equal(minFishKg('aji'), SPECIES.aji.sizes.s.kg);
  assert.equal(minFishKg(['buri', 'aji']), SPECIES.aji.sizes.s.kg);
});
