// The searchlight sonar (PLAN_R16 段1): a beam that looks down at a tilt angle (俯角). The picture is a cone, not a map:
// a school shows only where the beam's layer meets it, is smeared sideways by the beam's width, and the seabed comes back
// as a ring with the shadow of a rise behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture, validateProfile } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, sonarCmd, cycleSonarRange } from '../src/core/voyage.js';
import { snapshotVoyage, restoreVoyage } from '../src/core/voyageSnapshot.js';
import { SONAR_BEAMS, SONAR_BINS, sonarToWorld, sonarTurnSeconds, sonarStepSeconds, stepSonar, sonarCommand, sonarCellInSector, sonarPointInfo } from '../src/core/sonar.js';
import { hashString } from '../src/core/rng.js';
import { STRUCTURES, depthAt } from '../src/core/sea.js';
import { CALM, denseSchool, sawaraSchool, simHash } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';
const CELL = (Math.PI * 2) / SONAR_BEAMS;

function cruiser(sonar = true) {
  const p = createProfile({ worldSeed: 5, now: NOW });
  p.boat.model = 'cruiser_2';
  p.boat.slots = { helm_sounder: { uid: 'x1', itemId: 'sounder_es2' }, starboard_reel: { uid: 'x2', itemId: 'reel_hand' }, port_reel: null, stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: sonar ? { uid: 'x3', itemId: 'sonar_cs1' } : null, roof_lights: null };
  assert.deepEqual(validateProfile(p), []);
  return p;
}

function voyage(p, schools, start) {
  const v = createVoyage(markDeparture(p, NOW), { scenario: { conditions: CALM, schools }, start });
  v.world.time = 8 * 3600;
  return v;
}

/** A voyage with the sonar set as given (settings only; the picture is empty). */
function setUp(schools, start, { range = 300, tilt = 5, step = 12 } = {}) {
  const v = voyage(cruiser(), schools, start);
  v.sonar.range = range;
  v.sonar.tilt = tilt;
  v.sonar.stepDeg = step;
  return v;
}

/** One whole turn of the beam at ×1. */
function lap(v) {
  advanceVoyage(v, sonarTurnSeconds(v.sonar) + 0.5);
  return v;
}

const cellSlant = (v, k) => ((k + 0.5) / SONAR_BINS) * v.sonar.range;
const cellAt = (v, b, k) => sonarToWorld(v.boat, (b + 0.5) * CELL, cellSlant(v, k), v.sonar.tilt);

/** The cells that are brighter than the same picture without the school by more than `by`: [{b, k, at, slant}]. */
function echoes(schools, start, set, by = 60) {
  const a = lap(setUp(schools, start, set));
  const e = lap(setUp([], start, set));
  const out = [];
  for (let b = 0; b < SONAR_BEAMS; b++) {
    for (let k = 0; k < SONAR_BINS; k++) {
      if (a.sonar.data[b * SONAR_BINS + k] - e.sonar.data[b * SONAR_BINS + k] > by) out.push({ b, k, at: cellAt(a, b, k), slant: cellSlant(a, k) });
    }
  }
  return { cells: out, v: a };
}

const median = (xs) => xs.slice().sort((p, q) => p - q)[Math.floor(xs.length / 2)];

test('(a) the seabed comes back as a ring at (depth - 1.5) / sin(tilt)', () => {
  for (const [tilt, range, tol] of [[30, 150, 8], [20, 225, 10]]) {
    const v = lap(setUp([], { x: 1500, y: 1500, heading: 0 }, { tilt, range, step: 6 }));
    const want = (depthAt(1500, 1500) - 1.5) / Math.sin((tilt * Math.PI) / 180);
    const strongest = [];
    for (let b = 0; b < SONAR_BEAMS; b++) {
      let best = -1;
      let at = 0;
      for (let k = 0; k < SONAR_BINS; k++) {
        if (cellSlant(v, k) <= 7) continue; // (the transmission's own ring is nearer than this)
        const val = v.sonar.data[b * SONAR_BINS + k];
        if (val > best) {
          best = val;
          at = cellSlant(v, k);
        }
      }
      strongest.push(at);
    }
    const m = median(strongest);
    assert.ok(Math.abs(m - want) <= tol, `tilt ${tilt}: ring at ${m.toFixed(1)} m, wanted ${want.toFixed(1)} m`);
  }
});

test('(b) a school 8 m off the bottom shows at a shallow tilt, hides in the seabed band at a steep one; the sounder sees nothing', () => {
  const school = denseSchool({ a: { x: 1650, y: 1660 }, fixedOffBottom: 8 });
  const start = { x: 1500, y: 1500, heading: 0.4 };
  const shallow = echoes([school], start, { tilt: 5 });
  assert.ok(shallow.cells.length >= 40, `${shallow.cells.length} cells at 5°`);
  const cx = shallow.cells.reduce((a, c) => a + c.at.x, 0) / shallow.cells.length;
  const cy = shallow.cells.reduce((a, c) => a + c.at.y, 0) / shallow.cells.length;
  assert.ok(Math.hypot(cx - 1650, cy - 1660) < 40, `centre ${Math.round(cx)},${Math.round(cy)}`);
  assert.ok(shallow.v.obs.cols.every((c) => c.maxFish < 0.3)); // (the thin fish spread around the school may show as dim dots, never as an echo of the school)
  const steep = echoes([school], start, { tilt: 40 });
  assert.equal(steep.cells.length, 0, `${steep.cells.length} cells at 40°`);
});

test('(c) a school at 5 m depth shows at a tilt of 2° and is out of the beam at 12°', () => {
  const school = sawaraSchool({ a: { x: 1650, y: 1660 }, counts: { s: 300, m: 600, l: 100 }, sigmaH: 30 });
  const start = { x: 1500, y: 1500, heading: 0.4 };
  const flat = echoes([school], start, { tilt: 2 });
  assert.ok(flat.cells.length >= 100, `${flat.cells.length} cells at 2°`);
  assert.equal(echoes([school], start, { tilt: 12 }).cells.length, 0);
});

test('(d) a school is smeared sideways: wider across than the beam steps, longer in bearing than deep in range', () => {
  const heading = 0;
  const a = { x: 1500 + Math.sin(0.3) * 250, y: 1500 + Math.cos(0.3) * 250 };
  const { cells } = echoes([denseSchool({ a, sigmaH: 8, fixedOffBottom: 8 })], { x: 1500, y: 1500, heading }, { tilt: 7, step: 6 }, 40);
  const bearings = new Set(cells.map((c) => c.b));
  assert.ok(bearings.size >= 2, `${bearings.size} bearing cells`);
  const slants = cells.map((c) => c.slant);
  const depth = Math.max(...slants) - Math.min(...slants);
  const across = bearings.size * ((6 * Math.PI) / 180) * 250;
  assert.ok(across > depth, `across ${across.toFixed(0)} m, in range ${depth.toFixed(0)} m`);
});

test('(e) a 漁礁 stands in the ring as a bright bump, and throws a shadow behind it', () => {
  const g = STRUCTURES.find((x) => x.id === 'g2');
  const v = lap(setUp([], { x: g.x - 120, y: g.y - 60, heading: 0 }, { tilt: 12, range: 225, step: 6 }));
  const reef = Math.hypot(120, 60) / Math.cos((12 * Math.PI) / 180); // slant distance to the reef's middle
  const bReef = Math.floor((Math.atan2(120, 60) / (Math.PI * 2)) * SONAR_BEAMS);
  const over = (b, from, to, f) => {
    const vals = [];
    for (let k = 0; k < SONAR_BINS; k++) {
      const s = cellSlant(v, k);
      if (s >= reef + from && s <= reef + to) vals.push(v.sonar.data[b * SONAR_BINS + k]);
    }
    return f(...vals);
  };
  assert.ok(over(bReef, -18, 6, Math.max) >= 230, `reef ${over(bReef, -18, 6, Math.max)}`);
  assert.ok(over(bReef + 5, -18, 6, Math.max) <= 200, `beside ${over(bReef + 5, -18, 6, Math.max)}`);
  let dark = 0;
  for (let k = 0; k < SONAR_BINS; k++) {
    const s = cellSlant(v, k);
    if (s >= reef + 6 && s <= reef + 40 && v.sonar.data[bReef * SONAR_BINS + k] === 0) dark++;
  }
  assert.ok(dark >= 5, `${dark} dark cells behind the reef`);
  assert.ok(over(bReef + 5, 6, 40, Math.min) >= 100, `beside, behind: ${over(bReef + 5, 6, 40, Math.min)}`);
});

test('(f) a turn takes the real instrument\'s time, and the screen clock sets the speed', () => {
  const v = voyage(cruiser(), [denseSchool()], { x: 1500, y: 1500, heading: 0.4 });
  const secs = (range, step) => sonarTurnSeconds({ range, stepDeg: step, sector: 360 });
  const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, `${got} != ${want}`);
  near(sonarTurnSeconds(v.sonar), 13.5); // 300 m, 12°
  near(secs(300, 6), 27);
  near(secs(300, 24), 6.75);
  near(secs(600, 24), 12.75);
  near(secs(75, 6), 9);
  advanceVoyage(v, 13.5);
  assert.ok(v.sonar.beam <= 2 || v.sonar.beam >= SONAR_BEAMS - 2, `beam ${v.sonar.beam}`);
  // when 15 game seconds pass in one screen second (the operating scale), half a turn takes 13.5 × 15 / 2 game seconds
  const w = voyage(cruiser(), [denseSchool()], { x: 1500, y: 1500, heading: 0.4 });
  w.viewScale = 15;
  advanceVoyage(w, (13.5 * 15) / 2);
  assert.ok(Math.abs(w.sonar.beam - SONAR_BEAMS / 2) <= 2, `half a turn: beam ${w.sonar.beam}`);
});

test('(g) the sonar only looks: the sea, catch and random draws are the same with or without it, at any screen speed', () => {
  const run = (sonar, viewScale = 1) => {
    const v = voyage(cruiser(sonar), [denseSchool({ b: { x: 1900, y: 1600 }, moveStart: 0, moveEnd: 3600, orbitR: 40 })], { x: 1500, y: 1500, heading: 0 });
    v.viewScale = viewScale;
    advanceVoyage(v, 300);
    return simHash(v);
  };
  assert.equal(run(true), run(false));
  assert.equal(run(true, 1), run(true, 15));
  assert.equal(run(true, 6), run(true, 15));
});

test('(h) the controls: a new range clears the picture, tilt and gain keep it and stop at their ends, a coarse step writes whole blocks', () => {
  const v = lap(setUp([denseSchool()], { x: 1500, y: 1500, heading: 0.4 }));
  const total = () => v.sonar.data.reduce((a, b) => a + b, 0);
  const t0 = total();
  assert.ok(t0 > 0);
  sonarCmd(v, 'tiltDown');
  sonarCmd(v, 'gainUp');
  assert.equal(v.sonar.tilt, 6);
  assert.equal(v.sonar.gainStep, 6);
  assert.equal(total(), t0);
  for (let i = 0; i < 100; i++) sonarCmd(v, 'tiltDown');
  assert.equal(v.sonar.tilt, 90);
  for (let i = 0; i < 100; i++) sonarCmd(v, 'tiltUp');
  assert.equal(v.sonar.tilt, 0);
  for (let i = 0; i < 20; i++) sonarCmd(v, 'gainUp');
  assert.equal(v.sonar.gainStep, 10);
  for (let i = 0; i < 20; i++) sonarCmd(v, 'gainDown');
  assert.equal(v.sonar.gainStep, 0);
  assert.equal(total(), t0);
  assert.equal(cycleSonarRange(v), 450);
  assert.equal(total(), 0);
  sonarCmd(v, 'rangeDown');
  assert.equal(v.sonar.range, 300);
  for (let i = 0; i < 10; i++) sonarCmd(v, 'rangeUp');
  assert.equal(v.sonar.range, 600);
  assert.equal(sonarCmd(voyage(cruiser(false), [], { x: 1500, y: 1500, heading: 0 }), 'step'), null);
  // step 24°: four neighbouring cells get the same values
  const w = voyage(cruiser(), [denseSchool()], { x: 1500, y: 1500, heading: 0.4 });
  sonarCmd(w, 'step');
  assert.equal(w.sonar.stepDeg, 24);
  stepSonar(w.sonar, w.world, w.boat, sonarStepSeconds(w.sonar));
  for (let k = 0; k < SONAR_BINS; k++) {
    const first = w.sonar.data[k];
    for (let c = 1; c < 4; c++) assert.equal(w.sonar.data[c * SONAR_BINS + k], first);
  }
  assert.equal(w.sonar.beam, 4);
  assert.equal(w.sonar.data[4 * SONAR_BINS + 40], 0);
});

test('(i) a narrowed sector: the beam goes to and fro inside it, the rest of the picture is dark', () => {
  const v = lap(setUp([denseSchool()], { x: 1500, y: 1500, heading: 0.4 }));
  sonarCmd(v, 'sector');
  sonarCmd(v, 'sector');
  assert.equal(v.sonar.sector, 96);
  sonarCmd(v, 'trainRight');
  assert.equal(v.sonar.train, 2);
  const seen = [];
  for (let i = 0; i < 20; i++) {
    seen.push(v.sonar.beam);
    stepSonar(v.sonar, v.world, v.boat, sonarStepSeconds(v.sonar));
  }
  assert.deepEqual(seen.slice(0, 10), [54, 56, 58, 0, 2, 4, 6, 8, 6, 4]);
  const inside = new Set([54, 56, 58, 0, 2, 4, 6, 8]);
  assert.ok(seen.every((b) => inside.has(b)), seen.join(' '));
  for (let b = 0; b < SONAR_BEAMS; b++) {
    const lit = v.sonar.data.slice(b * SONAR_BINS, (b + 1) * SONAR_BINS).some((x) => x > 0);
    if (!sonarCellInSector(v.sonar, b)) assert.equal(lit, false, `cell ${b} outside the sector is dark`);
  }
  assert.ok(sonarCellInSector(v.sonar, 0));
  assert.ok(!sonarCellInSector(v.sonar, 30));
});

test('(j) a saved voyage keeps the sonar settings and starts with an empty picture; the earlier shape is read too', () => {
  const v = lap(setUp([denseSchool()], { x: 1500, y: 1500, heading: 0.4 }));
  sonarCmd(v, 'rangeUp');
  sonarCmd(v, 'tiltDown');
  sonarCmd(v, 'tiltDown');
  sonarCmd(v, 'gainUp');
  sonarCmd(v, 'step');
  sonarCmd(v, 'sector');
  sonarCmd(v, 'trainRight');
  const dep = markDeparture(cruiser(), NOW);
  v.id = dep.activeVoyage.id;
  v.day = dep.activeVoyage.day;
  const snap = JSON.parse(JSON.stringify(snapshotVoyage(v, NOW)));
  assert.equal(snap.data.sonar.data.length, 0); // the picture is not written
  const r = restoreVoyage(snap, dep.activeVoyage);
  assert.ok(r.ok, r.reason);
  const a = r.voyage.sonar;
  for (const key of ['range', 'tilt', 'stepDeg', 'gainStep', 'sector', 'train']) assert.equal(a[key], v.sonar[key], key);
  assert.equal(a.data.length, SONAR_BEAMS * SONAR_BINS);
  assert.ok(a.data.every((x) => x === 0));
  // a save from before (150 / 300 / 600 m, a turn time, 2880 cells)
  const old = JSON.parse(JSON.stringify(snap));
  old.data.sonar = { range: 300, ranges: [150, 300, 600], beam: 5, acc: 0.2, turnS: 12, data: new Array(2880).fill(9), gain: 900, heading: 0 };
  old.checksum = hashString(JSON.stringify(old.data)); // (the checksum is of the data text)
  const r2 = restoreVoyage(old, dep.activeVoyage);
  assert.ok(r2.ok, r2.reason);
  const b = r2.voyage.sonar;
  assert.equal(b.range, 300);
  assert.equal(b.tilt, 5);
  assert.equal(b.stepDeg, 12);
  assert.equal(b.sector, 360);
  assert.deepEqual(b.ranges, [75, 150, 225, 300, 450, 600]);
  assert.equal(b.data.length, SONAR_BEAMS * SONAR_BINS);
  assert.ok(b.data.every((x) => x === 0));
});

test('what a point of the picture means, and where a tap lands', () => {
  const s = { tilt: 30 };
  const info = sonarPointInfo(s, 200);
  assert.equal(info.slant, 200);
  assert.ok(Math.abs(info.ground - 173.2) < 0.1);
  assert.ok(Math.abs(info.depth - 101.5) < 0.1);
  const p = sonarToWorld({ x: 0, y: 0, heading: 0 }, 0, 200, 30);
  assert.ok(Math.abs(p.y - 173.2) < 0.1 && Math.abs(p.x) < 1e-9);
  const raw = sonarCommand({ ranges: [75, 150], range: 75, data: [1], tilt: 5, stepDeg: 12, steps: [6, 12], sector: 360, train: 0, pos: 0, dir: 1, beam: 0, acc: 0 }, 'rangeNext');
  assert.equal(raw.range, 150);
});
