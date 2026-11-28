// Fourth round: the doubled sea (24 km x 36 km), 七つ曽根, the far grounds and
// their seasonal tendencies. Stage 1 tests; later stages append their own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { depthAt, baseDepthAt, isLand, areaNameAt, nanatsuXY, FEATURES, STRUCTURES, structureAt } from '../src/core/sea.js';
import { AREA, SPECIES } from '../src/core/data.js';
import { dayPlan, groundSeason, BLUE_GROUNDS, HABITATS, ROCK_GROUNDS } from '../src/core/season.js';
import { calendarOf } from '../src/core/calendar.js';
import { advanceVoyage, startOperation, stopOperation, isOperating, setMethod, setTanaPref } from '../src/core/voyage.js';
import { denseSchool, voyageWith } from './helpers.js';

const SEED = 77;

test('the sea is 24 km x 36 km, and the first sea keeps its depths', () => {
  assert.deepEqual(AREA, { X0: -10500, W: 24000, H: 36000 });
  assert.ok(Math.abs(baseDepthAt(1500, 2000) - 46.85) < 0.5, `${baseDepthAt(1500, 2000)}`);
  const far = baseDepthAt(1500, 35500);
  assert.ok(far > 120 && far < 145, `far edge ${far}`);
});

test('七つ曽根: a long ridge after 七里ヶ曽根, top in the low 40s m, about 100+ m round it', () => {
  let best = 999;
  for (let u = -4500; u <= 4500; u += 20) {
    for (let v = -800; v <= 800; v += 20) {
      const p = nanatsuXY(u, v);
      best = Math.min(best, depthAt(p.x, p.y));
    }
  }
  assert.ok(best >= 40 && best <= 48, `shallowest ${best}`);
  const side = nanatsuXY(0, 3000);
  const dSide = baseDepthAt(side.x, side.y);
  assert.ok(dSide > 105 && dSide < 145, `beside the ridge ${dSide}`);
  // the ridge is long: still shallow 4 km along the axis, deep 7 km along it
  const end = nanatsuXY(4200, 0);
  const beyond = nanatsuXY(7000, 0);
  assert.ok(baseDepthAt(end.x, end.y) < dSide - 20, 'the ridge runs on to its ends');
  assert.ok(baseDepthAt(beyond.x, beyond.y) > baseDepthAt(end.x, end.y) + 20, 'and ends');
});

test('far grounds: 北の端の瀬 top 40s m, 北東の深場 about 190 m, 沖の大島 is land', () => {
  let m = 999;
  for (let x = 7800; x <= 8200; x += 10) for (let y = 33300; y <= 33700; y += 10) m = Math.min(m, depthAt(x, y));
  assert.ok(m >= 40 && m <= 55, `北の端の瀬 ${m}`);
  const fuka = baseDepthAt(9000, 26000);
  assert.ok(fuka >= 160 && fuka <= 205, `北東の深場 ${fuka}`);
  assert.ok(isLand(FEATURES.ooshima.x, FEATURES.ooshima.y));
  assert.ok(!isLand(FEATURES.ooshima.x + FEATURES.ooshima.r * 1.6, FEATURES.ooshima.y));
});

test('the new small structures are on the sea, on rock or blocks, and the first ones are unchanged', () => {
  const first = ['k1', 'k2', 'k3', 'k4', 'n1', 'n2', 'n3', 'g1', 'g2', 'g3', 'g4'];
  assert.deepEqual(STRUCTURES.slice(0, 11).map((s) => s.id), first);
  const added = STRUCTURES.filter((s) => s.id.startsWith('s4-'));
  assert.ok(added.length >= 50, `${added.length} added`);
  for (const st of added) {
    assert.ok(!isLand(st.x, st.y), st.id);
    assert.equal(structureAt(st.x, st.y), st, st.id);
  }
  const count = (kind) => added.filter((s) => s.kind === kind).length;
  assert.equal(added.filter((s) => /^s4-e\d/.test(s.id)).length, 12);
  assert.equal(added.filter((s) => /^s4-c\d/.test(s.id)).length, 8);
  assert.ok(count('ne') >= 12 && count('koboreze') >= 18 && count('gyosho') === 20);
});

test('names: every new ground is named at its centre', () => {
  for (const [name, x, y] of [
    ['七つ曽根', 2000, 27000],
    ['沖の大島', -5000, 27700],
    ['北の端の瀬', 8000, 33500],
    ['北東の深場', 9000, 24000],
    ['南西の浅瀬', -7500, 3000],
    ['東の漁礁群', 9000, 5000],
    ['中央の漁礁群', 0, 11000],
  ]) assert.equal(areaNameAt(x, y), name, name);
});

test('the sea that existed before is unchanged: every earlier school of the baseline days is the same', () => {
  const base = JSON.parse(readFileSync(new URL('./fixtures/round4-baseline.json', import.meta.url), 'utf8'));
  let checked = 0;
  for (const [d, schools] of Object.entries(base)) {
    const plan = dayPlan(SEED, Number(d));
    const now = new Map(plan.schools.map((s) => [s.id, s]));
    for (const [id, [cs, cm, cl, ax, ay, sg]] of Object.entries(schools)) {
      const s = now.get(id);
      assert.ok(s, `day ${d}: ${id} is still there`);
      assert.deepEqual([s.counts.s, s.counts.m, s.counts.l, Math.round(s.a.x), Math.round(s.a.y), +s.sigmaH.toFixed(1)], [cs, cm, cl, ax, ay, sg], `day ${d} ${id}`);
      checked++;
    }
  }
  assert.ok(checked > 500, `${checked} schools compared`);
});

test('tendency by season: the far grounds carry the seasons they were given, and about one day in five is off', () => {
  // 七つ曽根 (blue fish ground): autumn and winter bring 青物, summer is the thinnest
  const g = BLUE_GROUNDS.find((x) => x.id === 'nana_b1');
  let off = 0;
  let total = 0;
  for (let d = 1; d <= 60; d++) {
    const k = groundSeason(SEED, d, g);
    const base = g.seasons[calendarOf(d).season];
    total++;
    if (k !== base) off++;
  }
  assert.ok(off >= 6 && off <= 18, `${off} of ${total} days differ from the tendency`);
  // grounds without a tendency are never touched
  assert.equal(groundSeason(SEED, 10, HABITATS.find((h) => h.id === 'kita_e')), 1);
  // over a game year, the far 青物 ground has fish on more days in winter than in summer
  const days = (season) => {
    let n = 0;
    for (let d = 1; d <= 120; d++) {
      if (calendarOf(d).season !== season) continue;
      if (dayPlan(SEED, d).schools.some((s) => s.habitat === 'nana_b1' || s.habitat === 'nana_b2')) n++;
    }
    return n;
  };
  assert.ok(days('winter') + days('autumn') > days('summer'), `autumn+winter ${days('autumn') + days('winter')} vs summer ${days('summer')}`);
});

test('the far grounds hold fish by their character: 七つ曽根 has big アジ schools, 根魚 and クエ; 北東の深場 has squid and アマダイ', () => {
  const seen = new Set();
  for (let d = 1; d <= 60; d++) {
    for (const s of dayPlan(SEED, d).schools) {
      if (s.area === '七つ曽根' || /nana|ooshima|hokutan|hokuto/.test(s.habitat || '')) seen.add(`${s.habitat}:${s.species}`);
    }
  }
  const has = (re) => [...seen].some((x) => re.test(x));
  assert.ok(has(/nana_n:aji|nana_s:aji/), 'アジ on 七つ曽根');
  assert.ok(has(/nana_rock:kue/), 'クエ on 七つ曽根');
  assert.ok(has(/nana_b\d:(buri|hiramasa|kanpachi)/), '青物 on 七つ曽根');
  assert.ok(has(/hokuto:(kensaki|yari)/), 'イカ in 北東の深場');
  assert.ok(has(/hokuto_mud:akaamadai/), 'アカアマダイ in 北東の深場');
  assert.ok(ROCK_GROUNDS.some((r) => r.id === 'nansei_rock'));
});

// ---------------------------------------------------------------------------
// Stage 2: 棚の設定 (底から／上から／反応)
/** Bait in the upper layer and アジ near the bottom, both pinned (so only the tana decides what is caught). */
function layers() {
  const bottom = depthAt(1500, 1500);
  return {
    bottom,
    schools: [
      { id: 'BAIT', species: 'iwashi', a: { x: 1500, y: 1500 }, counts: { s: 2000, m: 6000, l: 1000 }, sigmaH: 60, sigmaZ: 2, fixedDepth: 10, activityOverride: 1, orbitR: 0 },
      denseSchool({ id: 'AJI', fixedOffBottom: 3, counts: { s: 100, m: 300, l: 100 }, sigmaZ: 1.5 }),
    ],
  };
}

test('棚: with bait above, the auto tana follows the bait layer; fixing the アジ layer on the sounder catches more アジ', () => {
  const run = (pref) => {
    const { schools } = layers();
    const { v } = voyageWith({ schools, reel: 'reel_hand' });
    if (pref) setTanaPref(v, 'handline', pref);
    advanceVoyage(v, 20); // the sounder fills with the two layers
    assert.ok(startOperation(v).ok);
    const tanas = [];
    for (let i = 0; i < 120; i++) {
      advanceVoyage(v, 10);
      const l = v.op && v.op.lines[0];
      if (l && l.tana != null && (l.phase === 'fish' || l.phase === 'drop')) tanas.push(l.tana);
    }
    stopOperation(v, 'player');
    while (isOperating(v)) advanceVoyage(v, 1);
    return { tanas, fish: v.hold.count };
  };
  const auto = run(null);
  const { bottom } = layers();
  const aji = bottom - 3;
  const fixed = run({ mode: 'echo', value: aji });
  assert.ok(auto.tanas.length > 3 && fixed.tanas.length > 3, 'both fished');
  assert.ok(auto.tanas.some((t) => t < bottom - 10), `auto sits in the bait layer ${auto.tanas.map((t) => t.toFixed(0))}`);
  assert.ok(fixed.tanas.every((t) => t > aji - 4 && t <= bottom - 0.4), `fixed stays at the アジ layer ${fixed.tanas.map((t) => t.toFixed(0))}`);
  assert.ok(fixed.fish > auto.fish, `アジ: fixed ${fixed.fish} vs auto ${auto.fish}`);
});

test('棚: 底から N m keeps the sinker N m above the bottom and follows the bottom; 上から N m keeps a depth', () => {
  const { schools } = layers();
  const { v } = voyageWith({ schools });
  setTanaPref(v, 'handline', { mode: 'bottom', value: 3 });
  advanceVoyage(v, 10);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 120);
  const line = v.op.lines[0];
  const b = depthAt(v.boat.x, v.boat.y);
  assert.ok(Math.abs(line.tana - (b - 3)) < 0.6, `bottom mode: tana ${line.tana} vs ${b - 3}`);
  // change while running: 上から 12 m
  setTanaPref(v, 'handline', { mode: 'top', value: 12 });
  advanceVoyage(v, 120);
  assert.ok(Math.abs(v.op.lines[0].tana - 12) < 0.6, `top mode: tana ${v.op.lines[0].tana}`);
  stopOperation(v, 'player');
  while (isOperating(v)) advanceVoyage(v, 1);
});

test('棚: 泳がせ aimed at the bottom does not stick in the bait layer', () => {
  const bottom = depthAt(1500, 1500);
  const { v } = voyageWith({ schools: [layers().schools[0]], method: 'oyogase' });
  v.hold.counts.aji.s = 5;
  v.hold.count = 5;
  v.hold.kg = 5 * SPECIES.aji.sizes.s.kg;
  assert.ok(setMethod(v, 'oyogase').ok);
  setTanaPref(v, 'oyogase', { mode: 'bottom', value: 3 });
  advanceVoyage(v, 20);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 240);
  const line = v.op.lines[0];
  assert.ok(Math.abs(line.tana - (bottom - 3)) < 0.8, `the bait is held ${bottom - line.tana} m off the bottom (${line.tana})`);
});

test('棚: with no preference the behaviour is as before, and the preference survives a snapshot', async () => {
  const { snapshotVoyage, restoreVoyage } = await import('../src/core/voyageSnapshot.js');
  const { schools } = layers();
  const { p, v } = voyageWith({ schools });
  assert.deepEqual(v.tanaPref, {});
  const a = setTanaPref(v, 'handline', { mode: 'top', value: 999 });
  assert.equal(a.value, 120, 'value is kept in range');
  const snap = snapshotVoyage(v);
  const back = restoreVoyage(JSON.stringify(snap), { id: v.id, day: v.day });
  assert.ok(back.ok, back.reason);
  assert.deepEqual(back.voyage.tanaPref, v.tanaPref);
  void p;
});
