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
      assert.deepEqual([Math.round(s.a.x), Math.round(s.a.y), +s.sigmaH.toFixed(1)], [ax, ay, sg], `day ${d} ${id}`);
      // the fish: split into the school and its 子群れ near the port, with more out at sea — never fewer in all than before
      const sum = plan.schools.filter((q) => q.id === id || q.id.startsWith(`${id}-c`)).reduce((a, q) => a + q.counts.s + q.counts.m + q.counts.l, 0);
      const was = cs + cm + cl;
      assert.ok(sum >= was - 12 && sum <= was * 2.1 + 12, `day ${d} ${id}: ${sum} fish in all, ${was} before`);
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

// ---------------------------------------------------------------------------
// Stage 3: the bait's shape (柱・押し付けられた帯・中層の塊・表層の帯・散ったベイト)
import { createWorld, baitShapeAt, schoolPose } from '../src/core/world.js';
import { pingColumn } from '../src/core/sounder.js';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage } from '../src/core/voyage.js';
import { CALM } from './helpers.js';
import { BAIT_SHAPES } from '../src/core/data.js';

test('ベイトの形: over a reef the stream makes a column or presses it flat, slack water leaves a cloud; in open water the low light gives a band and the night scatters it', () => {
  const w = createWorld(77, 20, 5 * 3600);
  const reef = { species: 'iwashi', holdTo: { id: 'kita' } };
  const open = { species: 'iwashi' };
  const shapes = (school, cond) => {
    const set = new Set();
    for (let t = 4 * 3600; t < 20 * 3600; t += 300) set.add(baitShapeAt(school, t, { ...w, cond }));
    return set;
  };
  const strong = shapes(reef, { ...w.cond, tideAmp: 0.45 });
  assert.ok(strong.has('column') && strong.has('pressed') && strong.has('cloud'), [...strong].join());
  const open_ = shapes(open, w.cond);
  assert.ok(open_.has('band') && open_.has('scatter') && open_.has('cloud'), [...open_].join());
  assert.equal(baitShapeAt({ species: 'aji' }, 7 * 3600, w), null, 'only bait has a shape');
  assert.equal(baitShapeAt({ ...open, shapeOverride: 'column' }, 7 * 3600, w), 'column');
  for (const k of ['column', 'pressed', 'cloud', 'band', 'scatter']) assert.ok(BAIT_SHAPES[k].label);
});

function baitVoyage(shape, schools) {
  const p = createProfile({ worldSeed: 77, now: '2026-11-24T00:00:00.000Z' });
  p.day = 40;
  const dep = markDeparture(p, '2026-11-24T00:00:00.000Z');
  const v = createVoyage(dep, { scenario: { conditions: { ...CALM, tideAmp: 0.3 }, schools: schools(shape) }, start: { x: 1500, y: 1500, heading: 0 }, radio: [] });
  v.world.time = 9 * 3600;
  return v;
}
const bait = (shape) => ({ id: 'B', species: 'iwashi', a: { x: 1500, y: 1500 }, counts: { s: 800, m: 800, l: 200 }, sigmaH: 60, sigmaZ: 3, orbitR: 0, shapeOverride: shape, noiseSeed: 5 });

/** Longest run (m) of strong echo standing up from the bottom in one sounder column. */
function runFromBottom(v) {
  const col = pingColumn(v.world, v.boat.x, v.boat.y, v.equip.sounder, 1);
  let i = Math.floor(col.bottom / col.binSize) - 1;
  let n = 0;
  while (i > 0 && col.bins[i] > 60) {
    n++;
    i--;
  }
  return n * col.binSize;
}
function runAnywhere(v) {
  const col = pingColumn(v.world, v.boat.x, v.boat.y, v.equip.sounder, 1);
  let best = 0;
  let cur = 0;
  for (let i = 3; i < Math.floor(col.bottom / col.binSize) - 2; i++) {
    cur = col.bins[i] > 60 ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best * col.binSize;
}

test('ベイトの反応: a column stands up from the bottom for 10 m or more; a surface band is thin and off the bottom; pressed bait lies flat on it', () => {
  const col = baitVoyage('column', (s) => [bait(s)]);
  const band = baitVoyage('band', (s) => [bait(s)]);
  const pressed = baitVoyage('pressed', (s) => [bait(s)]);
  assert.ok(runFromBottom(col) >= 10, `column ${runFromBottom(col)} m`);
  assert.equal(runFromBottom(band), 0, 'a band does not reach the bottom');
  assert.ok(runAnywhere(band) <= 8, `band ${runAnywhere(band)} m`);
  assert.ok(runAnywhere(col) >= 2 * runAnywhere(band), 'the column is the taller echo');
  const pr = runFromBottom(pressed);
  assert.ok(pr > 0 && pr <= 7, `pressed ${pr} m`);
  // the pose says the same
  const w = col.world;
  assert.equal(schoolPose(w.schools[0], w.time, w).shape, 'column');
});

test('落とし込み: bait standing as a column off the bottom hooks and brings the 青物 on better than a thin surface band', () => {
  const run = (shape) => {
    const v = baitVoyage(shape, (s) => [
      { ...bait(s), counts: { s: 30000, m: 30000, l: 10000 }, activityOverride: 1 }, // (a thick school with an ordinary appetite: the sabiki takes it at once, so the shapes are what is compared)
      { id: 'Y', species: 'buri', a: { x: 1500, y: 1500 }, counts: { s: 8, m: 12, l: 4 }, sigmaH: 60, sigmaZ: 5, orbitR: 0, follows: 'B', baitDepth: { depthBias: 2, noiseSeed: 3 }, below: 4, noiseSeed: 9, activityOverride: null },
    ]);
    v.world.cond.waterTemp = 19;
    assert.ok(setMethod(v, 'otoshikomi').ok);
    advanceVoyage(v, 3);
    assert.ok(startOperation(v).ok);
    advanceVoyage(v, 7200);
    const st = { ...v.op.stats };
    stopOperation(v, 'player');
    while (isOperating(v)) advanceVoyage(v, 1);
    const c = v.hold.counts.buri;
    return { baits: st.baits, buri: c.s + c.m + c.l };
  };
  const column = run('column');
  const band = run('band');
  assert.ok(column.baits > band.baits, `bait taken: column ${column.baits} vs band ${band.baits}`);
  assert.ok(column.buri >= Math.max(2, band.buri * 1.5), `ブリ: column ${column.buri} vs band ${band.buri}`);
});

// ---------------------------------------------------------------------------
// Stage 4: the water itself and more echo patterns
import { EQUIPMENT } from '../src/core/data.js';
import { ECHO_EXAMPLES } from '../src/ui/echoExamples.js';
import { TIDE_PERIOD } from '../src/core/data.js';

const ES2 = EQUIPMENT.sounder_es2.sounder;
const colAt = (x, y, t, { day = 3, conditions = {}, schools = [] } = {}) => {
  const w = createWorld(1, day, t, { conditions: { tideAmp: 0, windSpeed: 0, waterTemp: 20, ...conditions }, schools });
  return pingColumn(w, x, y, ES2, 4);
};
/** The strongest band (m) of faint echo between 5 m and the bottom, ignoring the bottom itself. */
const bandCentre = (col) => {
  let best = 0;
  let at = null;
  for (let i = 20; i < Math.floor(col.bottom / col.binSize) - 8; i++) {
    let v = 0;
    for (let k = -6; k <= 6; k++) v += col.bins[i + k];
    if (v > best) {
      best = v;
      at = (i + 0.5) * col.binSize;
    }
  }
  return { at, best };
};

test('魚探の例が25種ある（今の9種の2倍以上）', () => {
  assert.ok(ECHO_EXAMPLES.length >= 20, `${ECHO_EXAMPLES.length} examples`);
  assert.equal(new Set(ECHO_EXAMPLES.map((e) => e.id)).size, ECHO_EXAMPLES.length, 'unique ids');
  for (const e of ECHO_EXAMPLES) assert.ok(e.title && e.text && e.at && Array.isArray(e.schools), e.id);
});

test('プランクトンの層（DSL）: deep by day, shallow by night, with no fish at all', () => {
  const day = bandCentre(colAt(1100, 3500, 12 * 3600));
  const night = bandCentre(colAt(1100, 3500, 23 * 3600));
  assert.ok(day.at >= 40 && day.at <= 56, `day ${day.at} m`); // 0.7 x 65 m
  assert.ok(night.at >= 12 && night.at <= 24, `night ${night.at} m`);
  // a faint layer: well under a fish echo, and none in shallow water
  assert.ok(day.best / 13 < 0.35 * 255, 'faint');
  assert.ok(bandCentre(colAt(1100, 500, 12 * 3600)).best / 13 < 0.2 * 255, 'no plankton layer over 15 m');
});

test('二重反射: over shallow water the bottom shows again at twice the depth', () => {
  const col = colAt(1100, 500, 9 * 3600);
  const at = (z) => col.bins[Math.floor(z / col.binSize)];
  const b2 = 2 * col.bottomCenter;
  assert.ok(at(b2) > 40, `second bottom at ${b2} m: ${at(b2)}`);
  assert.ok(at(b2 + 5) < at(b2) * 0.5 && at(b2 - 5) < at(b2) * 0.5, 'a thin line');
  const deep = colAt(1155, 1700, 9 * 3600);
  assert.ok(deep.bins[Math.floor((2 * deep.bottomCenter) / deep.binSize)] === undefined || deep.bins[Math.floor((2 * deep.bottomCenter) / deep.binSize)] < 60, 'none over deep water');
});

test('水温躍層: a thin line at 22 m in summer, none in spring; bubbles reach deeper in rough weather', () => {
  const z22 = (col) => col.bins[Math.floor(22 / col.binSize)];
  const summer = colAt(1100, 3500, 9 * 3600, { day: 20 });
  const spring = colAt(1100, 3500, 9 * 3600, { day: 3 });
  assert.ok(z22(summer) > z22(spring) + 8, `thermocline ${z22(summer)} vs ${z22(spring)}`);
  const clutter = (col) => {
    let n = 0;
    for (let i = Math.floor(3 / col.binSize); i < Math.floor(7 / col.binSize); i++) n += col.bins[i];
    return n;
  };
  let calm = 0;
  let rough = 0;
  for (let k = 0; k < 20; k++) {
    const w1 = createWorld(1, 3, 9 * 3600, { conditions: { tideAmp: 0, windSpeed: 0, waterTemp: 20 }, schools: [] });
    const w2 = createWorld(1, 3, 9 * 3600, { conditions: { tideAmp: 0, windSpeed: 0, waterTemp: 20, weather: { kind: 'rough', rough: true } }, schools: [] });
    calm += clutter(pingColumn(w1, 1000, 900, ES2, k));
    rough += clutter(pingColumn(w2, 1000, 900, ES2, k));
  }
  assert.ok(rough > calm * 1.5, `bubbles ${rough} vs ${calm}`);
});

test('二枚潮: in a hard stream a reef\'s アジ part into two layers; in slack water they do not', () => {
  const school = (extra) => [{ id: 'A', species: 'aji', a: { x: 1100, y: 3500 }, counts: { s: 15, m: 50, l: 15 }, sigmaH: 26, sigmaZ: 1.6, fixedOffBottom: 14, activityOverride: 1, orbitR: 0, holdTo: { id: 'x', x: 1100, y: 3500, face: 0 }, ...extra }];
  const hard = colAt(1100, 3500, 9 * 3600, { conditions: { tideAmp: 0.4, highWater: 9 * 3600 - TIDE_PERIOD / 4 }, schools: school() });
  const slack = colAt(1100, 3500, 9 * 3600, { conditions: { tideAmp: 0.4, highWater: 9 * 3600 }, schools: school() });
  const centreRows = (col) => {
    // the number of separate dense runs between 35 and 60 m, on 1 m averages (the picture is grainy)
    let runs = 0;
    let inRun = false;
    const n = Math.round(1 / col.binSize);
    for (let i = Math.floor(35 / col.binSize); i + n < Math.floor(60 / col.binSize); i += n) {
      let m = 0;
      for (let k = 0; k < n; k++) m += col.bins[i + k];
      const on = m / n > 140;
      if (on && !inRun) runs++;
      inRun = on;
    }
    return runs;
  };
  assert.ok(centreRows(hard) >= 2, `hard stream: ${centreRows(hard)} layers`);
  assert.equal(centreRows(slack), 1, 'slack water: one layer');
});

// ---------------------------------------------------------------------------
// 軽くした処理が、軽くする前と同じ答えを返すこと
import { posesAt, densityAt, schoolDensity } from '../src/core/world.js';

test('速さ：近くだけ描く姿勢（posesAt near）は、全部描いたときと同じ密度を返す。遠い群れは深さなしの札になる', () => {
  let compared = 0;
  let stubs = 0;
  for (const d of [3, 20, 41]) {
    const w = createWorld(77, d, 9 * 3600);
    const spots = [[2000, 2250], [1500, 1700], [650, 1350], [-2600, 7200], [1500, 26000]];
    for (const [x, y] of spots) {
      const full = posesAt(w);
      const near = posesAt(w, w.time, { x, y, r: 120 });
      stubs += near.filter((p) => p.stub).length;
      for (let k = 0; k < 6; k++) {
        const bottom = depthAt(x, y);
        const z = Math.max(1, bottom - 0.5 - k * (bottom / 6));
        const a = densityAt(w, x, y, z, full);
        const b = densityAt(w, x, y, z, near);
        assert.ok(Math.abs(a.total - b.total) <= 1e-12 + 1e-9 * a.total, `${d} ${x},${y} z${z.toFixed(1)}: ${a.total} vs ${b.total}`);
        assert.equal(a.best, b.best);
        compared++;
      }
    }
  }
  assert.ok(compared >= 90 && stubs > 200, `${compared} compared, ${stubs} far schools stubbed`);
});

test('速さ：根魚の密度に深さを渡しても、渡さなくても同じ', () => {
  const w = createWorld(77, 20, 9 * 3600);
  const poses = posesAt(w);
  let n = 0;
  w.schools.forEach((s, i) => {
    if (!s.hug) return;
    const p = poses[i];
    const bottom = depthAt(p.x, p.y);
    for (const z of [bottom - 3, bottom - 1, bottom - 0.4]) {
      assert.equal(schoolDensity(s, p, p.x, p.y, z), schoolDensity(s, p, p.x, p.y, z, bottom));
      n++;
    }
  });
  assert.ok(n > 30, `${n} samples`);
});

test('魚探の最大深度：どの魚探でも、海の底（最深およそ190m）が映る', () => {
  const w = createWorld(77, 20, 9 * 3600);
  for (const id of ['sounder_es1', 'sounder_es2', 'sounder_sv1']) {
    const spec = EQUIPMENT[id].sounder;
    for (const [x, y] of [[9000, 24000], [1500, 30000], [600, 18000]]) {
      const col = pingColumn(w, x, y, spec, 3);
      assert.ok(col.bottom < spec.maxRange, `${id} at ${x},${y}: ${col.bottom.toFixed(0)} m deep, range ${spec.maxRange} m`);
      const i = Math.floor((col.bottomCenter + 0.5) / col.binSize);
      assert.ok(col.bins[i] > 200, `${id}: the bottom shows at ${col.bottomCenter.toFixed(0)} m`);
    }
  }
});
