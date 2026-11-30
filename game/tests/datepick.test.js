// 日付を選ぶ（試遊）: profileAtDay — the next morning becomes any chosen day; the player's own things stay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture, profileAtDay, validateProfile } from '../src/core/profile.js';
import { acquireBriefing } from '../src/core/knowledge.js';
import { calendarOf } from '../src/core/calendar.js';
import { makeDayConditions } from '../src/core/sea.js';
import { dayPlan } from '../src/core/season.js';

const NOW = '2026-11-30T00:00:00.000Z';
const base = () => {
  const p = createProfile({ worldSeed: 77, now: NOW });
  p.funds = 123456;
  p.day = 12;
  p.marks = [{ id: 'M1', x: 2000, y: 2250, name: '根', memo: '', day: 3, t: 9000, kind: 'rock', depth: 30 }];
  p.markSeq = 1;
  p.orders = [{ id: 'o1', done: false, lastDay: 14 }];
  p.knowledge = { reports: [{ id: 'r', acqDay: 12 }], briefedDay: 13 };
  return p;
};

test('日付を選ぶ：次の朝が選んだ日になり、過去にも未来にも切り替えられる。資金・印などは同じ', () => {
  const p = base();
  for (const day of [1, 5, 31, 46, 61, 200]) {
    const q = profileAtDay(p, day);
    assert.equal(q.day + 1, day, `next morning is day ${day}`);
    assert.equal(q.funds, 123456);
    assert.equal(q.marks.length, 1);
    assert.deepEqual(validateProfile(q), []);
  }
  assert.equal(calendarOf(profileAtDay(p, 20).day + 1).season, 'summer');
  assert.equal(calendarOf(profileAtDay(p, 35).day + 1).season, 'autumn');
  assert.equal(calendarOf(profileAtDay(p, 50).day + 1).season, 'winter');
});

test('日付を選ぶ：仲間の話は選んだ朝から聞き直し、注文は空、振り返りは出さない。元は書き換えない', () => {
  const p = base();
  const before = JSON.stringify(p);
  const q = profileAtDay(p, 70);
  assert.equal(JSON.stringify(p), before, 'input not mutated');
  assert.deepEqual(q.knowledge, { reports: [], briefedDay: 0 });
  assert.deepEqual(q.orders, []);
  assert.equal(q.years.reviewed, 1); // year 2: the year-1 review is not shown
  const heard = acquireBriefing(q, 70);
  assert.ok(heard.knowledge.reports.length > 0 && heard.knowledge.briefedDay === 70, 'the morning talk is heard for the chosen day');
});

test('日付を選ぶ：範囲外は丸める。航海中は切り替えられない', () => {
  const p = base();
  assert.equal(profileAtDay(p, 0).day, 0);
  assert.equal(profileAtDay(p, -5).day, 0);
  assert.ok(profileAtDay(p, 99999).day + 1 <= 3000);
  assert.throws(() => profileAtDay(markDeparture(p, NOW), 5), /航海中/);
});

test('日付を選ぶ：選んだ日の海は、その日の暦の海（季節で水温と旬の魚が変わる）', () => {
  const spring = makeDayConditions(77, 7);
  const summer = makeDayConditions(77, 7 + 20);
  const winter = makeDayConditions(77, 7 + 45);
  assert.ok(summer.waterTemp > spring.waterTemp && winter.waterTemp < spring.waterTemp, `${spring.waterTemp} ${summer.waterTemp} ${winter.waterTemp}`);
  assert.ok(dayPlan(77, 37).schools.length > 0);
});
