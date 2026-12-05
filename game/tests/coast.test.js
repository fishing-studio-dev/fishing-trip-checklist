// 段7: the small boat's coast — seven new grounds along the shore (reefs, sand, mud) inside the line (y <= 3000)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile } from '../src/core/profile.js';
import { acquireBriefing, buildCandidates, GROUNDS } from '../src/core/knowledge.js';
import { createWorld } from '../src/core/world.js';
import { calendarOf } from '../src/core/calendar.js';
import { depthAt, areaNameAt, isLand, makeDayConditions, forecastOf, CHART_LABELS, STRUCTURES } from '../src/core/sea.js';
import { ROCK_GROUNDS } from '../src/core/season.js';

const NOW = '2026-11-23T00:00:00.000Z';
const NEW_AREAS = ['西の漁礁', '黒瀬', '二子瀬', '東の砂場', '東の深み', '烏帽子瀬', '松原沖'];
const SEEDS = [77, 101];
const DAYS = Array.from({ length: 60 }, (_, i) => i + 8); // 8..67
const NEW_STRUCTS = STRUCTURES.filter((s) => /^(wg|fn|mb|cx)\d$/.test(s.id));
const NEW_ROCKS = ROCK_GROUNDS.filter((g) => ['kurose_rock', 'futago_rock', 'eboshi_rock'].includes(g.id));
const ROCKFISH = ['kasago', 'kijihata', 'akahata', 'oomonhata', 'ara', 'kue'];
const BLUE = ['buri', 'hiramasa', 'kanpachi'];

// the days' schools, read once (seed × day)
const worlds = [];
for (const seed of SEEDS) for (const d of DAYS) worlds.push({ seed, d, schools: createWorld(seed, d, 0).schools });

test('(a) 3つの瀬の中心の水深と名前、陸でない', () => {
  const cases = [['黒瀬', -3250, 2450, 15, 23], ['二子瀬', 4650, 2350, 30, 38], ['烏帽子瀬', 6850, 2150, 16, 24]];
  for (const [name, x, y, lo, hi] of cases) {
    const d = depthAt(x, y);
    assert.ok(d >= lo && d <= hi, `${name} ${d.toFixed(1)}m`);
    assert.equal(areaNameAt(x, y), name);
    assert.equal(isLand(x, y), false);
  }
});

test('(b) areaNameAt：新しい4か所の名前と、今まで通りの所', () => {
  assert.equal(areaNameAt(-1500, 1750), '西の漁礁');
  assert.equal(areaNameAt(4600, 950), '東の砂場');
  assert.equal(areaNameAt(5600, 2800), '東の深み');
  assert.equal(areaNameAt(9700, 2350), '松原沖');
  assert.equal(areaNameAt(2000, 2250), '北の瀬');
  assert.equal(areaNameAt(650, 1350), '西の根');
  assert.equal(areaNameAt(2620, 1700), '東の駆け上がり');
  assert.equal(areaNameAt(1350, 1700), '沖の平場');
  assert.equal(areaNameAt(-7500, 3000), '南西の浅瀬');
});

test('(c) 群れのいる日：アジ・根魚・青物・アマダイ・イカ', () => {
  const stats = [];
  for (const seed of SEEDS) {
    const mine = worlds.filter((w) => w.seed === seed);
    // アジ: each new place has a school on at least a fifth of the days
    for (const id of ['nishigyo_aji', 'kurose_aji', 'futago_aji', 'higashisuna_aji', 'eboshi_aji', 'matsubara_aji']) {
      const n = mine.filter((w) => w.schools.some((s) => s.habitat === id)).length;
      stats.push(`${seed} ${id} ${n}/${mine.length}`);
      assert.ok(n >= mine.length * 0.2, `${seed} ${id}: ${n}/${mine.length} days`);
    }
    // 根魚: in summer every day, within 80 m of each new rock and structure
    const places = [...NEW_STRUCTS, ...NEW_ROCKS];
    for (const w of mine.filter((x) => calendarOf(x.d).season === 'summer')) {
      for (const p of places) {
        const near = w.schools.some((s) => ROCKFISH.includes(s.species) && Math.hypot(s.a.x - p.x, s.a.y - p.y) <= 80);
        assert.ok(near, `${seed} day ${w.d}: 根魚 at ${p.id}`);
      }
    }
    // 青物: at least one day at each of the three new places
    for (const id of ['kurose_b', 'futago_b', 'eboshi_b']) {
      const n = mine.filter((w) => w.schools.some((s) => s.habitat === id && BLUE.includes(s.species))).length;
      stats.push(`${seed} ${id} ${n}/${mine.length}`);
      assert.ok(n >= 1, `${seed} ${id}: ${n} days`);
    }
    // アマダイ: every day
    for (const id of ['higashi_suna', 'higashi_fukami', 'matsubara_suna']) {
      assert.ok(mine.every((w) => w.schools.some((s) => s.habitat === id && /amadai/.test(s.species))), `${seed} ${id} every day`);
    }
    // イカ: at least one day at each of the two places
    for (const id of ['higashi_fukami', 'matsubara_oki']) {
      const n = mine.filter((w) => w.schools.some((s) => s.habitat === id && (s.species === 'kensaki' || s.species === 'yari'))).length;
      stats.push(`${seed} squid ${id} ${n}/${mine.length}`);
      assert.ok(n >= 1, `${seed} squid ${id}: ${n} days`);
    }
  }
  if (process.env.COAST_STATS) console.log(stats.join('\n'));
});

test('(d) 新しい場所の群れの中心は y 3000 以下（小型和船で届く）', () => {
  const ids = new Set(['nishigyo_aji', 'kurose_aji', 'futago_aji', 'higashisuna_aji', 'eboshi_aji', 'matsubara_aji', 'nishigyo_madai', 'higashisuna_madai', 'matsubara_madai',
    'kurose_b', 'futago_b', 'eboshi_b', 'kurose_top', 'futago_top', 'eboshi_top', 'nishigyo_isaki', 'higashi_suna', 'higashi_fukami', 'matsubara_suna', 'matsubara_oki',
    'kurose_rock', 'futago_rock', 'eboshi_rock']);
  let seen = 0;
  for (const w of worlds) {
    for (const s of w.schools) {
      if (!ids.has(s.habitat) || /-c\d+$/.test(s.id)) continue; // (the satellites of a school spread around it)
      seen++;
      assert.ok(s.a.y <= 3000, `${s.id} y ${s.a.y}`);
    }
  }
  assert.ok(seen > 1000, `${seen} schools looked at`);
});

test('(e) GROUNDS と海図の名前・小型和船の候補', () => {
  const want = {
    handline: ['西の漁礁', '二子瀬', '黒瀬', '烏帽子瀬', '松原沖'],
    longline: ['東の砂場', '東の深み', '西の漁礁', '松原沖'],
    negyo: ['黒瀬', '二子瀬', '烏帽子瀬', '西の漁礁', '松原沖'],
    oyogase: ['二子瀬', '黒瀬', '烏帽子瀬'],
    jigging: ['二子瀬', '黒瀬', '烏帽子瀬'],
    otoshikomi: ['二子瀬', '黒瀬', '烏帽子瀬'],
    ika: ['東の深み', '松原沖'],
  };
  for (const [m, names] of Object.entries(want)) for (const n of names) assert.ok(GROUNDS[m].includes(n), `${m} ${n}`);
  for (const n of NEW_AREAS) {
    const l = CHART_LABELS.find((x) => x.name === n);
    assert.ok(l && l.y <= 3000, n);
  }
  // a heard report about 二子瀬 handline makes a candidate a small boat with a hand reel can start
  let p = acquireBriefing(createProfile({ worldSeed: 77, now: NOW }), 5);
  const base = p.knowledge.reports.find((r) => r.kind === 'catch' && r.methodId === 'handline' && r.acqDay != null);
  assert.ok(base, 'a handline catch report to copy');
  const heard = { ...base, originId: 'coast-test', area: '二子瀬', spot: { x: 4650, y: 2350 }, obsDay: 4, acqDay: 5, speaker: 'gen' };
  p = { ...p, knowledge: { ...p.knowledge, reports: [...p.knowledge.reports, heard] } };
  const c = buildCandidates({ knowledge: p.knowledge, logs: p.logs, today: 5, forecast: forecastOf(makeDayConditions(p.worldSeed, 5)), profile: p });
  const futago = c.find((x) => x.key === 'handline:二子瀬');
  assert.ok(futago, `二子瀬 is a candidate: ${c.map((x) => x.key).join(',')}`);
  assert.equal(futago.feasible.ok, true);
});
