// PLAN_R20 段2: 当たり日, the two new grounds (辰の瀬, 沖の大型魚礁) and the port's rumour (C412)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile } from '../src/core/profile.js';
import { acquireBriefing, buildCandidates, GROUNDS } from '../src/core/knowledge.js';
import { briefingReports } from '../src/core/reports.js';
import { calendarOf } from '../src/core/calendar.js';
import { depthAt, areaNameAt, isLand, makeDayConditions, forecastOf, CHART_LABELS, STRUCTURES } from '../src/core/sea.js';
import { dayPlan, hitOf, hitGrounds, HABITATS, MADAI_GROUNDS } from '../src/core/season.js';
import { schoolTotal } from '../src/core/world.js';
import { SEASON_SCRIPT } from '../src/core/data.js';

const NOW = '2026-11-23T00:00:00.000Z';
const SEEDS = [77, 101, 202];
const days = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const main = (seed, d) => dayPlan(seed, d).schools.filter((s) => !s.satellite);
const find = (id) => hitGrounds().find((x) => x.g.id === id).g;

test('(1) 地形と名前', () => {
  const d = depthAt(6200, 5000);
  assert.ok(d >= 22 && d <= 32, `辰の瀬 ${d.toFixed(1)}m`);
  assert.ok(depthAt(6200 + 900, 5000) >= 60);
  assert.equal(areaNameAt(6200, 5000), '辰の瀬');
  assert.equal(areaNameAt(-400, 5200), '沖の大型魚礁');
  for (const s of STRUCTURES.filter((x) => /^(og[1-8]|tn[12]|tk[12])$/.test(x.id))) {
    assert.equal(isLand(s.x, s.y), false, s.id);
    assert.ok(s.y <= 9300, s.id);
  }
});

test('(2) hitOf: pure, 1 outside the season and for grounds without hit, about 3 blocks in 10 in season', () => {
  const g = find('kurose_aji');
  assert.equal(hitOf(77, 40, g), hitOf(77, 40, g));
  assert.equal(hitOf(77, 40, { id: 'x' }), 1);
  assert.equal(hitOf(77, 40, null), 1);
  let inSeason = 0;
  let hits = 0;
  for (const seed of SEEDS) {
    for (const d of days(1, 240)) {
      const v = hitOf(seed, d, g);
      if (!g.hit.includes(calendarOf(d).season)) assert.equal(v, 1);
      else { inSeason++; if (v > 1) hits++; }
    }
  }
  assert.ok(inSeason > 0);
  // pooled over the three seeds: a single seed has only ~40 blocks in season, too few for a tight band
  const r = hits / inSeason;
  assert.ok(r >= 0.2 && r <= 0.4, `${r.toFixed(2)}`);
});

test('(3) 当たりの日はかならず群れがいて、尾数が多い', () => {
  const ids = ['tatsu_aji', 'kurose_aji', 'futago_aji', 'okigyo_madai'];
  for (const id of ids) {
    const g = find(id);
    const hitN = [];
    const offN = [];
    for (const seed of [77, 101]) {
      for (const d of days(1, 240)) {
        if (SEASON_SCRIPT[d]) continue;
        const ss = main(seed, d).filter((s) => s.habitat === id);
        if (hitOf(seed, d, g) > 1) {
          assert.ok(ss.length > 0, `${seed} d${d} ${id}: no school on a 当たり`);
          hitN.push(ss.reduce((a, s) => a + schoolTotal(s), 0));
        } else if (ss.length) offN.push(ss.reduce((a, s) => a + schoolTotal(s), 0));
      }
    }
    assert.ok(hitN.length > 0 && offN.length > 0, id);
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(avg(hitN) >= 1.8 * avg(offN), `${id}: ${avg(hitN).toFixed(0)} vs ${avg(offN).toFixed(0)}`);
  }
});

test('(4) 新しい場所の群れが出て、y 9300 以下', () => {
  const ids = ['tatsu_aji', 'okigyo_aji', 'okigyo_madai', 'tatsu_b', 'tatsu_top', 'okigyo_isaki', 'tatsu_rock', 'okigyo_rock'];
  const seen = Object.fromEntries(ids.map((i) => [i, 0]));
  for (const seed of [77, 101]) {
    for (const d of days(8, 67)) {
      for (const s of main(seed, d)) {
        if (!ids.includes(s.habitat)) continue;
        seen[s.habitat]++;
        assert.ok(s.a.y <= 9300 && s.b.y <= 9300, `${s.id} y ${s.a.y}`);
      }
    }
  }
  for (const i of ids) assert.ok(seen[i] >= 1, `${i}: ${seen[i]}`);
});

test('(5) 港の噂：前の日の当たりを、翌朝に源さんが話す', () => {
  const found = [];
  for (const d of days(2, 120)) {
    for (const r of briefingReports(77, d).filter((x) => x.originId.includes('-hit-') && !x.relayedFrom)) {
      found.push({ d, r });
      const gid = r.originId.split('-hit-').pop();
      const hg = hitGrounds().find((x) => x.g.id === gid);
      assert.ok(hg, gid);
      assert.equal(r.obsDay, d - 1);
      assert.ok(hitOf(77, d - 1, hg.g) > 1);
      assert.equal(r.speaker, 'gen');
      assert.equal(r.kind, 'catch');
      assert.ok(r.count >= 1);
    }
  }
  assert.ok(found.length >= 10, `${found.length} rumours`);
});

test('(6) 噂のある朝は、その場所の一本釣りが候補に出る', () => {
  // the candidate list keeps only the best few, so a rumour does not always make it; it does on most mornings
  let tot = 0;
  let ok = 0;
  for (const d of days(2, 120)) {
    const rep = briefingReports(77, d).find((x) => x.originId.includes('-hit-') && x.methodId === 'handline' && !x.relayedFrom);
    if (!rep) continue;
    const p = acquireBriefing(createProfile({ worldSeed: 77, now: NOW }), d);
    const c = buildCandidates({ knowledge: p.knowledge, logs: p.logs, today: d, forecast: forecastOf(makeDayConditions(77, d)), profile: p });
    tot++;
    if (c.some((x) => x.key === `handline:${rep.area}`)) ok++;
  }
  assert.ok(tot >= 5, `${tot} handline rumours`);
  assert.ok(ok >= tot * 0.7, `${ok}/${tot}`);
});

test('(7) GROUNDS と海図の名前', () => {
  const want = { handline: ['辰の瀬', '沖の大型魚礁'], longline: ['沖の大型魚礁'], negyo: ['辰の瀬', '沖の大型魚礁'], oyogase: ['辰の瀬'], jigging: ['辰の瀬'], otoshikomi: ['辰の瀬'] };
  for (const [m, names] of Object.entries(want)) for (const n of names) assert.ok(GROUNDS[m].includes(n), `${m} ${n}`);
  for (const n of ['辰の瀬', '沖の大型魚礁']) assert.ok(CHART_LABELS.find((l) => l.name === n), n);
  assert.ok(HABITATS.find((h) => h.id === 'tatsu_aji') && MADAI_GROUNDS.find((g) => g.id === 'okigyo_madai'));
});
