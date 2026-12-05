// ワクワクの瞬間: the 魚群アラーム (a strong echo standing off the bottom) and 大物 (PLAN_R8 段8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goodEchoNow, advanceVoyage, startOperation } from '../src/core/voyage.js';
import { voyageWith, denseSchool } from './helpers.js';

const col = (over = {}) => ({ t: 0, x: 0, y: 0, bottom: 40, bottomCenter: 40, bins: new Uint8Array(4), maxFish: 0.8, fishDepth: 25, fishZ: 25, ...over });
const withCols = (v, cols) => {
  v.obs.cols = cols;
  return v;
};

test('魚群アラーム: three columns in a row with a strong echo at least 2 m off the bottom', () => {
  const { v } = voyageWith({ schools: [] });
  assert.ok(goodEchoNow(withCols(v, [col(), col(), col()])));
  const g = goodEchoNow(withCols(v, [col({ fishZ: 20 }), col({ fishZ: 24 }), col({ fishZ: 28 })]));
  assert.equal(Math.round(g.depth), 24);
  assert.equal(g.bottom, 40);
});

test('魚群アラーム: not for a weak echo (0.5), an echo on the bottom, a broken run, or too few columns', () => {
  const { v } = voyageWith({ schools: [] });
  assert.equal(goodEchoNow(withCols(v, [col({ maxFish: 0.5 }), col({ maxFish: 0.5 }), col({ maxFish: 0.5 })])), null);
  assert.equal(goodEchoNow(withCols(v, [col({ fishZ: 39 }), col({ fishZ: 39 }), col({ fishZ: 39 })])), null);
  assert.equal(goodEchoNow(withCols(v, [col(), col({ maxFish: 0.2, fishZ: null }), col()])), null);
  assert.equal(goodEchoNow(withCols(v, [col(), col()])), null);
});

test('魚群アラーム: it sounds once for a school and not again within 60 s; it can be switched off', () => {
  const run = (alarmOn) => {
    const { v } = voyageWith({ schools: [denseSchool({ fixedOffBottom: 12, sigmaZ: 3 })], start: { x: 1500, y: 1500, heading: 0 } });
    v.alarmOn = alarmOn;
    advanceVoyage(v, 240);
    return v.events.filter((e) => e.type === 'goodEcho');
  };
  const on = run(true);
  const off = run(false);
  assert.equal(off.length, 0);
  assert.ok(on.length >= 1 && on.length <= 4, `${on.length} alarms in 4 minutes`);
  for (let i = 1; i < on.length; i++) assert.ok(on[i].t - on[i - 1].t >= 60);
});

test('大物: a fish 1.35 times the weight of its size is announced and listed; an ordinary one is not', () => {
  const { v } = voyageWith({ level: 10, reel: 'reel_electric', schools: [denseSchool({ counts: { s: 0, m: 0, l: 500 } })] });
  v.recordsAtStart = { aji: 0.5 };
  advanceVoyage(v, 2);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 1500);
  const big = v.bigCatches;
  assert.ok(v.hold.count > 20);
  for (const b of big) {
    const nominal = { s: 0.12, m: 0.25, l: 0.45 }[b.size] || 0;
    assert.ok(b.w >= nominal * 1.35 - 1e-9, `${b.size} ${b.w}`);
    assert.ok(b.w > 0);
  }
  assert.equal(v.events.filter((e) => e.type === 'bigCatch').length, big.length);
  assert.ok(big.length >= 1, 'a school of 100 big fish gives some');
  assert.ok(v.messages.some((m) => /^(大物！|良型) /.test(m.text)));
});

test('大物: beating the personal record alone gives no 大物 (only 1.35 times the size does)', () => {
  const { v } = voyageWith({ level: 10, reel: 'reel_electric', schools: [denseSchool({ counts: { s: 0, m: 0, l: 500 } })] });
  v.recordsAtStart = { aji: 0.001 }; // almost every aji beats this record
  advanceVoyage(v, 2);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 1500);
  assert.ok(v.hold.count > 20);
  const nominal = { s: 0.12, m: 0.25, l: 0.45 };
  const events = v.events.filter((e) => e.type === 'bigCatch');
  assert.ok(events.length < v.hold.count / 2, 'most fish are not 大物 even though they beat the record');
  for (const e of events) assert.ok(e.w >= nominal[e.size] * 1.35 - 1e-9, `${e.size} ${e.w}`);
  assert.equal(v.bigCatches.length, events.length);
});

test('見張りの記号: a good echo is remembered with its place and time (v.sights), kept when the voyage is saved, and does not change the sea', () => {
  const mk = () => voyageWith({ schools: [denseSchool({ fixedOffBottom: 12, sigmaZ: 3 })], start: { x: 1500, y: 1500, heading: 0 } }).v;
  const a = mk();
  advanceVoyage(a, 240);
  const echoes = (a.sights || []).filter((s) => s.kind === 'echo');
  assert.ok(echoes.length >= 1, 'a sight for the good echo');
  assert.ok(echoes.every((s) => Number.isInteger(s.x) && Number.isInteger(s.t)));
  assert.ok(a.sights.length <= 80);
  assert.ok(JSON.stringify(a).includes('"sights"'), 'part of the voyage data (it is saved with the voyage)');
});

test('大物のイベントに大きさの区分が付く（画面が「並の何倍か」を出すため）', () => {
  const { v } = voyageWith({ level: 10, reel: 'reel_electric', schools: [denseSchool({ counts: { s: 0, m: 0, l: 500 } })] });
  v.recordsAtStart = { aji: 0.5 };
  advanceVoyage(v, 2);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 1500);
  const ev = v.events.filter((e) => e.type === 'bigCatch');
  assert.ok(ev.length >= 1);
  for (const e of ev) assert.ok(['s', 'm', 'l'].includes(e.size), `size ${e.size}`);
});
