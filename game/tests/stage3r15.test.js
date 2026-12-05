// PLAN_R15 段3: the cheers on the landing screen, 今の目標 in the port, and the label for a place that gave nothing before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acquireBriefing, buildCandidates } from '../src/core/knowledge.js';
import { createProfile } from '../src/core/profile.js';
import { makeDayConditions, forecastOf } from '../src/core/sea.js';
import { receiptCheers, portGoals } from '../src/ui/screens.js';

const NOW = '2026-11-23T00:00:00.000Z';

function fakeLog(day, count) {
  return {
    id: `V${day}-op1`, voyageId: `V${day}`, day, methodId: 'handline', species: 'aji', startT: 6 * 3600, endT: 7 * 3600, durationS: 3600,
    start: { x: 2100, y: 2250 }, end: { x: 2150, y: 2300 }, area: '北の瀬', bottom: { min: 18, max: 22 }, tana: { min: 15, max: 18 },
    catches: { s: 0, m: count, l: 0 }, count, kg: count * 0.25, endReason: 'player',
    conditions: { t: 6 * 3600, tideName: '中潮', current: { x: 0.1, y: 0.1, speed: 0.15 }, wind: { x: 1, y: 1, speed: 2.4 }, waterTemp: 18.3 },
    sounder: { pings: 100, echoRatio: 0.5, maxEcho: 0.8, echoDepth: 16 }, gear: { boat: 'skiff_1', sounder: 'sounder_es1', reel: 'reel_hand', troll: null }, level: 1,
  };
}

function kitaLabels(logs) {
  let p = createProfile({ worldSeed: 77, now: NOW });
  p = acquireBriefing(p, 1);
  p.logs.push(...logs);
  p = acquireBriefing(p, 2);
  const c = buildCandidates({ knowledge: p.knowledge, logs: p.logs, today: 2, forecast: forecastOf(makeDayConditions(p.worldSeed, 2)), profile: p });
  return c.find((x) => x.key === 'handline:北の瀬').labels;
}

test('「前は釣れなかった」: only when every record of the place and method is 0 fish', () => {
  assert.ok(kitaLabels([fakeLog(1, 0)]).includes('前は釣れなかった'));
  assert.ok(!kitaLabels([fakeLog(1, 1)]).includes('前は釣れなかった'));
  assert.ok(!kitaLabels([fakeLog(1, 0), fakeLog(1, 5)]).includes('前は釣れなかった'));
  assert.ok(!kitaLabels([]).includes('前は釣れなかった'));
});

const led = (day, net) => ({ day, net, sales: net, costs: {}, byMethod: {}, bySpecies: {}, best: {} });
const rcp = (day, extra = {}) => ({ day, newRecords: [], xp: {}, orders: [], ...extra });

test('receiptCheers: 自己最高 needs 10,000 G and beating every earlier day; the day-to-day change is shown', () => {
  const p = createProfile({ worldSeed: 1, now: NOW });
  p.ledger = [led(1, 12000), led(2, 8000), led(3, 15000)];
  const c = receiptCheers(p, rcp(3)).map((x) => x.text);
  assert.ok(c.includes('自己最高の水揚げ'));
  assert.ok(c.some((t) => /前の日より \+7,000G/.test(t)));
  p.ledger = [led(1, 12000), led(2, 8000), led(3, 9000)];
  const d = receiptCheers(p, rcp(3));
  assert.ok(!d.some((x) => x.text === '自己最高の水揚げ'));
  assert.ok(d.some((x) => /前の日より \+1,000G/.test(x.text) && x.good));
  p.ledger = [led(1, 12000), led(2, 8000), led(3, 3000)];
  assert.ok(receiptCheers(p, rcp(3)).some((x) => /前の日より −5,000G/.test(x.text) && !x.good));
});

test('receiptCheers: 今季いちばん needs 3 days of the season; 初めての魚・腕前・注文 are listed', () => {
  const p = createProfile({ worldSeed: 1, now: NOW });
  p.ledger = [led(1, 9000), led(2, 7000), led(3, 8000)]; // best of the season but not 10,000 and not above 9,000: today 8,000 is not the best
  assert.ok(!receiptCheers(p, rcp(3)).some((x) => x.text === '今季いちばん'));
  p.ledger = [led(1, 5000), led(2, 7000), led(3, 8000)];
  assert.ok(receiptCheers(p, rcp(3)).some((x) => x.text === '今季いちばん'));
  p.ledger = [led(1, 5000), led(2, 7000)];
  assert.ok(!receiptCheers(p, rcp(2)).some((x) => x.text === '今季いちばん'));
  const c = receiptCheers(p, rcp(2, { newRecords: [{ kind: 'first', species: 'aji' }], xp: { handline: { levelBefore: 2, levelAfter: 3 } }, orders: [{ from: '浜の料理屋', done: true }] })).map((x) => x.text);
  assert.ok(c.includes('初めての魚：マアジ') && c.includes('一本釣り Lv2→Lv3') && c.includes('注文を納めた：浜の料理屋'));
  assert.deepEqual(receiptCheers(createProfile({ worldSeed: 1, now: NOW }), rcp(1)), []);
});

test('portGoals: the order due first, the next thing to buy (the cheapest above the funds) and the 図鑑', () => {
  const p = createProfile({ worldSeed: 1, now: NOW });
  p.funds = 12000;
  p.orders = [
    { id: 'o1', from: '浜の仲買', species: 'aji', kg: 20, filledKg: 0, lastDay: 5, bonus: 0.3, done: false },
    { id: 'o2', from: '浜の料理屋', species: 'isaki', kg: 8, filledKg: 3, lastDay: 3, bonus: 0.3, done: false },
  ];
  const g = portGoals(p, 2);
  assert.equal(g[0].id, 'order');
  assert.match(g[0].text, /浜の料理屋へ イサキ 5kg（あと1日）/);
  const buy = g.find((x) => x.id === 'buy');
  assert.ok(buy && /次の買い物：.+まであと [\d,]+G/.test(buy.text), JSON.stringify(g));
  assert.ok(g.find((x) => x.id === 'zukan'));
  p.orders = [];
  assert.ok(!portGoals(p, 2).some((x) => x.id === 'order'));
});
