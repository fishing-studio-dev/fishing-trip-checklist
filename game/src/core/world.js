// World state: game time, the day's conditions and fish schools.
// One shared state feeds the sounder, the catch and the logs (A05).
import { SPECIES, FEEDING, TIDE_PERIOD, ECHO, BAIT_SHAPES, OFFSHORE, PORT, TRIAL, isTrialDay, FRINGE, MOOD_SHAPE } from './data.js';
import { createRng, rngNext, noise1, hashFloat } from './rng.js';
import { dayPlan, zoneLuck } from './season.js';
import { trialPlan } from './trial.js';
import { depthAt, makeDayConditions, currentAt, flowAt } from './sea.js';
import { dayTimes, daylightAt, twilightAt } from './calendar.js';

export { HABITATS } from './season.js';

const SQRT2PI3 = Math.pow(2 * Math.PI, 1.5);

/** Generate the day's world deterministically from (seed, day). */
export function createWorld(worldSeed, day, startTime, scenario = null) {
  const cond = makeDayConditions(worldSeed, day);
  if (scenario && scenario.conditions) Object.assign(cond, scenario.conditions);
  const rng = createRng((worldSeed * 7919 + day * 104729) >>> 0);
  let schools;
  if (scenario && scenario.schools) {
    schools = scenario.schools.map((s, i) => normalizeSchool({ ...s, id: s.id || `S${i + 1}` }));
  } else {
    const plan = isTrialDay(day) ? trialPlan(worldSeed) : dayPlan(worldSeed, day);
    // the scripted first days teach the basics: they keep their fish; from then on the sea has near and far days
    if (!plan.scripted) applyZoneLuck(plan.schools, plan.trial ? TRIAL.luck : zoneLuck(cond));
    schools = plan.schools.map(normalizeSchool);
  }
  // fish tied to a reef follow this day's tidal stream from face to face (潮表)
  for (const s of schools) if (s.holdTo && !s.tide) { const h = s.holdTo, f = flowAt(h.x, h.y); s.tide = { hw: cond.highWater, amp: cond.tideAmp * f.k, axis: f.axis }; }
  return {
    time: startTime,
    step: 0,
    cond,
    schools,
    rng, // simulation RNG (size draws, bite phases); never used by UI
    nextReservation: 1,
  };
}

/**
 * 沖の旨味と当たり外れ: the far schools are bigger and carry bigger fish; today's luck (zoneLuck) multiplies the near
 * and the far ones. Bait (イワシ) is left as it is. Changes the schools in place.
 */
export function applyZoneLuck(schools, luck) {
  for (const s of schools) {
    if (SPECIES[s.species] && SPECIES[s.species].bait) continue;
    const dist = Math.hypot(s.a.x - PORT.dock.x, s.a.y - PORT.dock.y);
    const w = Math.max(0, Math.min(1, (dist - OFFSHORE.nearR) / (OFFSHORE.farR - OFFSHORE.nearR))); // 0 near .. 1 far
    const k = (luck.near * (1 - w) + luck.far * OFFSHORE.farBase * w) * 1;
    const c = s.counts;
    // far fish run bigger: some of each size count as the next size up
    const shift = OFFSHORE.sizeShift * w;
    const sm = Math.round(c.s * shift);
    const ml = Math.round(c.m * shift);
    const s2 = c.s - sm;
    const m2 = c.m - ml + sm;
    const l2 = c.l + ml;
    s.counts = { s: Math.round(s2 * k), m: Math.round(m2 * k), l: Math.round(l2 * k) };
  }
}

export function normalizeSchool(s) {
  const counts = { s: 0, m: 0, l: 0, ...(s.counts || {}) };
  const b = s.b || s.a;
  return {
    species: 'aji',
    area: '',
    habitat: '',
    moveStart: 7 * 3600,
    moveEnd: 11 * 3600,
    orbitR: 0,
    orbitPeriod: 3600,
    orbitPhase: 0,
    sigmaH: 30,
    sigmaZ: 3,
    offBottomBias: 0,
    depthBias: 0,
    noiseSeed: 1,
    fixedDepth: null, // pelagic test scenarios can pin the depth
    fixedOffBottom: null, // test scenarios can pin the layer
    activityOverride: null,
    ...s,
    b,
    counts,
    initial: { ...counts },
    reef: SPECIES[s.species || 'aji'].habit === 'reef', // 根魚: depth follows the local bottom
    hug: SPECIES[s.species || 'aji'].habit === 'reef' || SPECIES[s.species || 'aji'].habit === 'burrow', // sits at a height above the local bottom
  };
}

export function schoolTotal(school) {
  return school.counts.s + school.counts.m + school.counts.l;
}

/**
 * 潮表（本作設定）: how far a reef-tied school stands off its own place toward
 * the face the stream meets. The tidal stream (sea.js currentAt) runs along
 * one axis: while it runs the school sits on the up-current face; as it slows
 * toward slack the school comes back over the reef, and after the turn it
 * goes to the other face. A weak stream (小潮・長潮) pushes it less far.
 */
export function holdOffset(school, t) {
  const h = school.holdTo;
  const td = school.tide;
  if (!h || !td) return { x: 0, y: 0 };
  const sn = Math.sin((2 * Math.PI * (t - td.hw)) / TIDE_PERIOD);
  const speed = td.amp * Math.abs(sn);
  const u = Math.max(0, Math.min(1, (speed - 0.02) / 0.1));
  const k = Math.sign(sn) * u * u * (3 - 2 * u);
  return { x: -Math.sin(td.axis) * k * h.face, y: -Math.cos(td.axis) * k * h.face };
}

/** Horizontal centre of a school at game time t (continuous). */
export function schoolCenter(school, t) {
  const u = Math.max(0, Math.min(1, (t - school.moveStart) / Math.max(1, school.moveEnd - school.moveStart)));
  const k = u * u * (3 - 2 * u);
  const ang = school.orbitPhase + (2 * Math.PI * t) / school.orbitPeriod;
  const off = school.holdTo ? holdOffset(school, t) : { x: 0, y: 0 };
  return {
    x: school.a.x + (school.b.x - school.a.x) * k + Math.cos(ang) * school.orbitR + off.x,
    y: school.a.y + (school.b.y - school.a.y) * k + Math.sin(ang) * school.orbitR * 0.7 + off.y,
  };
}

const smooth = (a, b, v) => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** The sun of the world's day (scenario worlds without one get the day's real sun). */
export function sunOf(world) {
  const c = world.cond;
  if (!c.sun) c.sun = dayTimes(c.day || 1);
  return c.sun;
}

/**
 * The phase of the tidal stream at time t, as weights that add up to 1:
 * slack (潮止まり), starting (動き始め), running (効いている), easing (緩み始め).
 * Read from the closed-form stream, so the tide table and the current meter
 * show the same thing the fish feel. `speed` is the stream in m/s at (x, y)
 * (the place's own strength; without a place, off the port).
 */
export function tidePhase(cond, t, x, y) {
  const phase = (2 * Math.PI * (t - cond.highWater)) / TIDE_PERIOD;
  const sn = Math.sin(phase);
  const a = Math.abs(sn);
  const rising = sn * Math.cos(phase) > 0; // the stream is getting stronger
  const slack = 1 - smooth(0.1, 0.35, a);
  const running = smooth(0.65, 0.9, a);
  const mid = Math.max(0, 1 - slack - running);
  const c = currentAt(cond, t, x, y);
  return { slack, starting: rising ? mid : 0, running, easing: rising ? 0 : mid, a, rising, speed: Math.hypot(c.x, c.y) };
}

/** Height of the school's core above the bottom (m) — game settings per fish. */
export function offBottomAt(school, t, world = null) {
  if (school.fixedOffBottom != null) return school.fixedOffBottom;
  const sp = SPECIES[school.species];
  // 根魚（本作設定）: right on the rocks all day (オオモンハタ a little higher)
  if (school.reef) return Math.max(0.4, (sp.offBottom || 0.7) + 0.15 * noise1(school.noiseSeed, t / 1800) * (sp.offBottom || 0.7));
  // アマダイ: in their burrows on the mud
  if (sp.habit === 'burrow') return 0.3;
  const sun = world ? sunOf(world) : { sunrise: 5.5 * 3600, sunset: 18.5 * 3600 };
  const tw = twilightAt({ rise: sun.sunrise, set: sun.sunset }, t);
  const tp = world ? tidePhase(world.cond, t, school.a.x, school.a.y) : { slack: 0, running: 0 };
  // マダイ（本作設定）: hugs the bottom; in the 乗っ込み mornings it stands up well off it
  const mk = moodShape(school).off; // on the feed they stand up off the bottom, sulking they press down
  if (school.species === 'madai') {
    const up = school.nokkomi ? 9 * tw.dawn : 0;
    return Math.max(0.6, (1.1 + up + school.offBottomBias * 0.3 + 0.3 * noise1(school.noiseSeed, t / 1500)) * mk);
  }
  // イサキ（本作設定）: stands up over the top of the reef, higher in the low light
  if (school.species === 'isaki') return Math.max(2.5, (4.5 + 3.5 * tw.dawn + 2.5 * tw.dusk + 1.2 * tp.slack + school.offBottomBias + 0.8 * noise1(school.noiseSeed, t / 1200)) * mk);
  // マアジ（本作設定）: higher in the low light. In a hard-running stream they press
  // close to the bottom; as it eases and stops they rise as a looser cloud.
  const base = 2.6 + 5.5 * tw.dawn + 2.0 * tw.dusk + school.offBottomBias + 0.6 * noise1(school.noiseSeed, t / 1200);
  return Math.max(1.0, (base * (1 - 0.45 * tp.running) + 1.6 * tp.slack) * mk);
}

/** The shape the school's mood of the day gives it (MOOD_SHAPE); 根魚, アマダイ and the bait keep theirs. */
function moodShape(school) {
  const sp = SPECIES[school.species];
  if (!school.mood || (sp && (sp.bait || sp.habit === 'reef' || sp.habit === 'burrow'))) return MOOD_SHAPE.usual; // (the bait has its own shapes)
  return MOOD_SHAPE[school.mood.id] || MOOD_SHAPE.usual;
}

/** How loose the school is vertically (multiplies sigmaZ): a slack-water アジ cloud spreads. */
function looseness(school, t, world) {
  if (!world || school.fixedOffBottom != null) return 1;
  const mz = moodShape(school).z;
  if (school.species !== 'aji' && school.species !== 'isaki') return mz;
  const tp = tidePhase(world.cond, t);
  return (1 + 0.5 * tp.slack - 0.2 * tp.running) * mz;
}

/** Depth of a pelagic school's core below the surface (m) — game settings. */
export function pelagicDepthAt(school, t, world = null) {
  if (school.fixedDepth != null) return school.fixedDepth;
  const sun = world ? sunOf(world) : { sunrise: 5.5 * 3600, sunset: 18.5 * 3600 };
  const tw = twilightAt({ rise: sun.sunrise, set: sun.sunset }, t, 1.6 * 3600);
  const sp = SPECIES[school.species] || {};
  if (sp.surface) return Math.max(1, 2 + school.depthBias * 0.3 + 0.5 * noise1(school.noiseSeed, t / 900));
  if (school.species === 'yokowa') return Math.max(3, 7 - 3 * tw.dawn + school.depthBias + 1.2 * noise1(school.noiseSeed, t / 1100));
  return Math.max(2.5, 7.5 - 4 * tw.dawn - 1.5 * tw.dusk + school.depthBias + 0.8 * noise1(school.noiseSeed, t / 1500));
}

/**
 * How a bait school stands in the water now (第4期): 'column' rising from the bottom
 * (over a reef while the stream runs), 'pressed' flat on the bottom (a hard stream),
 * 'cloud' mid water, 'band' a thin layer near the surface (open water in the low light),
 * 'scatter' loose and thin (open water at night). Null for fish that are not bait.
 * A pure function of the time and the day's stream; `shapeOverride` pins it in tests.
 */
export function baitShapeAt(school, t, world = null) {
  if (!SPECIES[school.species] || !SPECIES[school.species].bait) return null;
  if (school.shapeOverride) return school.shapeOverride;
  if (school.holdTo) {
    const tp = world ? tidePhase(world.cond, t, school.holdTo.x, school.holdTo.y) : { running: 0, starting: 0, speed: 0 };
    if (tp.running > 0.5 && tp.speed > 0.25) return 'pressed';
    if (tp.running > 0.3 || tp.starting > 0.5) return 'column';
    return 'cloud';
  }
  const sun = world ? sunOf(world) : { sunrise: 5.5 * 3600, sunset: 18.5 * 3600 };
  const s2 = { rise: sun.sunrise, set: sun.sunset };
  const tw = twilightAt(s2, t);
  if (Math.max(tw.dawn, tw.dusk) > 0.3) return 'band';
  if (daylightAt(s2, t) < 0.1) return 'scatter';
  return 'cloud';
}

/** The bait school a predator follows (null when it follows none). */
function baitOf(school, world) {
  if (!school.follows || !world) return null;
  return world.schools.find((q) => q.id === school.follows) || null;
}

/** Full 3D centre: {x, y, z} with z = depth (m, positive down). `world` gives the sun and tide. */
const BOTTOM_AT = new WeakMap(); // school -> the last {x, y, b}: a school that stays put (根魚 on a reef) asks the seabed once
export function schoolPose(school, t, world = null) {
  const p = poseOf(school, t, world);
  const ms = moodShape(school);
  if (ms.h === 1) return p;
  return { ...p, hs: (p.hs || 1) * ms.h }; // a school on the feed spreads wider across; a sulking one is tight
}

function poseOf(school, t, world) {
  const c = schoolCenter(school, t);
  let memo = BOTTOM_AT.get(school);
  if (!memo) BOTTOM_AT.set(school, (memo = { qx: NaN, qy: NaN, b: 0 }));
  // (the seabed is read at the centre snapped to a 1.5 m grid: a slow school asks only when it crosses a cell, and the answer
  // depends on the place alone — never on how often or when the poses were asked for)
  const qx = Math.round(c.x / 1.5);
  const qy = Math.round(c.y / 1.5);
  if (memo.qx !== qx || memo.qy !== qy) {
    memo.qx = qx;
    memo.qy = qy;
    memo.b = depthAt(qx * 1.5, qy * 1.5);
  }
  const bottom = memo.b;
  const habit = SPECIES[school.species].habit;
  if (habit === 'pelagic') {
    // bait over a shallow reef face keeps to the upper part of the water (the 青物 are under it)
    const z = Math.min(pelagicDepthAt(school, t, world), Math.max(2, school.holdTo ? bottom * 0.6 : bottom - 3));
    const shape = baitShapeAt(school, t, world);
    if (!shape || shape === 'cloud') return { x: c.x, y: c.y, z, bottom, shape };
    if (shape === 'column') {
      // a column standing on the bottom, up to about half the water (at least 6 m)
      const zBot = Math.max(2, bottom - 1);
      const zTop = Math.max(2, zBot - Math.max(6, 0.55 * bottom));
      return { x: c.x, y: c.y, z: (zTop + zBot) / 2, bottom, shape, zTop, zBot, hs: 0.5 };
    }
    if (shape === 'pressed') return { x: c.x, y: c.y, z: Math.max(2, bottom - 2), bottom, shape, sz: 1.5 };
    if (shape === 'band') return { x: c.x, y: c.y, z, bottom, shape, sz: school.sigmaZ * 0.6, hs: 1.8 };
    return { x: c.x, y: c.y, z, bottom, shape, sz: school.sigmaZ * 2, hs: 2, dm: 0.5 }; // scatter
  }
  if (habit === 'squid') {
    // イカ（本作設定）: near the bottom by day, rising from about sunset to a third of the depth at night
    const set = world ? sunOf(world).sunset : 18.5 * 3600;
    const u = Math.max(0, Math.min(1, (t - (set - 1800)) / 9000));
    const rise = u * u * (3 - 2 * u);
    const z = (bottom - 4) * (1 - rise) + bottom * (0.35 + 0.05 * noise1(school.noiseSeed, t / 1500)) * rise;
    return { x: c.x, y: c.y, z: Math.max(3, Math.min(bottom - 2, z)), bottom };
  }
  if (habit === 'roam') {
    // 青物（本作設定）: under the bait school they follow, or in mid water around a reef
    let z;
    const bait = baitOf(school, world);
    const bs = bait ? baitShapeAt(bait, t, world) : null;
    if (bs === 'column' || bs === 'pressed') z = bottom - 5; // waiting at the foot of the bait
    else if (school.baitDepth) z = pelagicDepthAt({ fixedDepth: null, species: 'iwashi', ...school.baitDepth }, t, world) + (school.below || 4);
    else z = bottom * Math.max(0.15, Math.min(0.92, ((school.depthFrac || 0.6) + 0.08 * noise1(school.noiseSeed, t / 1200)) * moodShape(school).frac));
    return { x: c.x, y: c.y, z: Math.max(3, Math.min(bottom - 2, z)), bottom };
  }
  if (habit === 'midwater') {
    // マサバ（本作設定）: a band in mid water, coming up in the low light
    const sun = world ? sunOf(world) : { sunrise: 5.5 * 3600, sunset: 18.5 * 3600 };
    const tw = twilightAt({ rise: sun.sunrise, set: sun.sunset }, t);
    const frac = Math.max(0.15, Math.min(0.92, ((school.depthFrac || 0.5) - 0.2 * Math.max(tw.dawn, tw.dusk) + 0.05 * noise1(school.noiseSeed, t / 900)) * moodShape(school).frac));
    return { x: c.x, y: c.y, z: Math.max(4, Math.min(bottom - 4, bottom * frac)), bottom };
  }
  const off = offBottomAt(school, t, world);
  const z = Math.max(school.hug ? 1 : 3, bottom - off);
  // 二枚潮 (第4期): in a hard stream the layers of a reef's アジ・イサキ part in two, one above the other
  let split = 0;
  if (school.holdTo && world && (school.species === 'aji' || school.species === 'isaki') && world.cond.tideAmp >= 0.25 && tidePhase(world.cond, t, school.holdTo.x, school.holdTo.y).running > 0.6) split = 2 * school.sigmaZ;
  return { x: c.x, y: c.y, z, bottom, off, zs: looseness(school, t, world), split };
}

const NORMAL_MOOD = { id: 'usual', k: 1 };

/**
 * Feeding activity (本作設定), about 0.05..2: the phase of the tide, the light
 * (まずめ), the water temperature, the day after rough weather and the school's
 * mood of the day — see FEEDING and MOODS in data.js. 1 is an ordinary bite.
 */
export function activityAt(world, school, t) {
  if (school.activityOverride != null) return school.activityOverride;
  const F = FEEDING[school.species] || FEEDING.aji;
  const cond = world.cond;
  const mood = school.mood || NORMAL_MOOD;
  const tp = tidePhase(cond, t, school.holdTo ? school.holdTo.x : school.a.x, school.holdTo ? school.holdTo.y : school.a.y);
  let T = F.tide;
  if (mood.id === 'contrary') T = [T[2], T[3], T[0], T[1]];
  else if (mood.id === 'hot') {
    const m = (T[0] + T[1] + T[2] + T[3]) / 4;
    T = [m, m, m, m];
  }
  let tide = tp.slack * T[0] + tp.starting * T[1] + tp.running * T[2] + tp.easing * T[3];
  // fish that want a moving stream are duller on the small tides (小潮・長潮)
  if (T[2] > T[0]) tide *= 0.75 + 0.25 * Math.min(1, (cond.tideAmp || 0.2) / 0.22);
  const fast = 1 + (F.fast - 1) * smooth(0.28, 0.38, tp.speed);
  const sun = sunOf(world);
  const s2 = { rise: sun.sunrise, set: sun.sunset };
  const light = daylightAt(s2, t);
  const tw = twilightAt(s2, t);
  const lit = F.night + (F.day - F.night) * light + F.dawn * tw.dawn + F.dusk * tw.dusk;
  const wt = cond.waterTemp != null ? cond.waterTemp : 19;
  const out = wt < F.temp[0] ? F.temp[0] - wt : wt > F.temp[1] ? wt - F.temp[1] : 0;
  const temp = Math.max(0.45, 1 - 0.12 * out);
  const habit = SPECIES[school.species].habit;
  const stirred = cond.afterRough && (habit === 'bottom' || habit === 'reef' || habit === 'burrow') ? 0.8 : 1;
  const wobble = 1 + 0.15 * noise1(school.noiseSeed + 99, t / 900);
  // 青物 under bait: how the bait stands matters (a column rising from the bottom brings them on; a thin band does not)
  const baitK = school.follows ? BAIT_SHAPES[baitShapeAt(baitOf(school, world) || {}, t, world)] : null;
  return Math.max(0.04, Math.min(2, 0.95 * tide * fast * lit * temp * stirred * mood.k * wobble * (baitK ? baitK.predator : 1)));
}

/** Density (fish / m^3) of one school at (x, y, z) given its pose p (0 beyond 3 sigma). */
export function schoolDensity(s, p, x, y, z, bottom = -1) {
  const n = schoolTotal(s);
  if (n <= 0) return 0;
  const dx = x - p.x;
  const dy = y - p.y;
  const sh = s.sigmaH * (p.hs || 1);
  const dh2 = (dx * dx + dy * dy) / (sh * sh);
  if (dh2 > 9) return 0;
  if (p.zTop != null) {
    // a column of bait: even from the foot up to its top, with a soft 1.5 m edge
    const edge = 1.5;
    const dz = z < p.zTop ? (p.zTop - z) / edge : z > p.zBot ? (z - p.zBot) / edge : 0;
    if (dz * dz > 9) return 0;
    const height = p.zBot - p.zTop + 2 * edge * 1.2533;
    return (n / (2 * Math.PI * sh * sh * height)) * Math.exp(-0.5 * (dh2 + dz * dz));
  }
  const sz = p.sz || s.sigmaZ * (p.zs || 1);
  const pz = s.hug ? Math.max(1, (bottom >= 0 ? bottom : depthAt(x, y)) - p.off) : p.z; // (`bottom`: the caller already knows the depth here)
  if (p.split) {
    // two layers a little above and below the centre, half the fish in each
    const d1 = (z - (pz - p.split)) / sz;
    const d2 = (z - (pz + p.split)) / sz;
    if (d1 * d1 > 9 && d2 * d2 > 9) return 0;
    const g = Math.exp(-0.5 * dh2) * (Math.exp(-0.5 * d1 * d1) + Math.exp(-0.5 * d2 * d2));
    return (0.5 * n / (SQRT2PI3 * sh * sh * sz)) * g;
  }
  const dz = (z - pz) / sz;
  if (dz * dz > 9) return 0;
  return ((p.dm || 1) * n / (SQRT2PI3 * sh * sh * sz)) * Math.exp(-0.5 * (dh2 + dz * dz));
}

/** The geometry of a school's 散り魚 (σF, m; 0 for 根魚, アマダイ, lit squid and the 子群れ, whose fish are the school's own): from its place and its size alone, not its counts. */
export function fringeSpread(s) {
  const sp = SPECIES[s.species];
  if (s.light || s.satellite || !sp || sp.habit === 'reef' || sp.habit === 'burrow') return 0;
  const wFar = Math.max(0, Math.min(1, (Math.hypot(s.a.x - PORT.dock.x, s.a.y - PORT.dock.y) - OFFSHORE.nearR) / (OFFSHORE.farR - OFFSHORE.nearR)));
  return Math.min(FRINGE.maxR, Math.max(FRINGE.minR, FRINGE.k * s.sigmaH)) * (1 + (FRINGE.farK - 1) * wFar);
}

/**
 * 散り魚: the horizontal spread (σF, m) of the fish spread wide and thin around a school; 0 for a school that has none (根魚,
 * アマダイ, lit squid, a school under FRINGE.minTotal). The geometry is worked out once per school (see reachOf).
 */
export function fringeSigma(s) {
  return schoolTotal(s) >= FRINGE.minTotal ? reachOf(s).fs : 0;
}

/** The cheap part of fringeDensity (no seabed asked): is the point within 3σF across and 3σz·zK up and down of the school's centre? */
function fringeInReach(s, p, x, y, z, fs) {
  const dx = x - p.x;
  const dy = y - p.y;
  if (dx * dx + dy * dy > 9 * fs * fs) return false;
  const sz = (p.sz || s.sigmaZ * (p.zs || 1)) * FRINGE.zK;
  return Math.abs(z - p.z) <= 3 * sz;
}

/**
 * 散り魚の密度 (fish / m^3): a wide, flat Gaussian around the school's centre (horizontal σF, vertical σz·zK about the
 * school's depth), cut at 3 sigma and at the sea floor and the surface. Holds FRINGE.share of the school's fish. `fs` is
 * fringeSigma(s) (the caller has it already).
 */
export function fringeDensity(s, p, x, y, z, fs, bottom = -1) {
  const dx = x - p.x;
  const dy = y - p.y;
  const dh2 = (dx * dx + dy * dy) / (fs * fs);
  if (dh2 > 9) return 0;
  const sz = (p.sz || s.sigmaZ * (p.zs || 1)) * FRINGE.zK;
  const dz = (z - p.z) / sz;
  if (dz * dz > 9) return 0;
  const floor = bottom >= 0 ? bottom : p.bottom;
  if (z < 0.5 || z > floor - 0.3) return 0;
  return ((FRINGE.share * schoolTotal(s)) / (SQRT2PI3 * fs * fs * sz)) * Math.exp(-0.5 * (dh2 + dz * dz));
}

/**
 * Fish density (fish / m^3) at (x, y, depth z), optionally for one species
 * (or a list of species). Truncated at 3 sigma so that empty water is exactly
 * empty (A04). `poses` may be precomputed for time t. 根魚 sit at a height
 * above the local bottom, wherever on the structure that is.
 */
export function densityAt(world, x, y, z, poses, species = null) {
  let total = 0;
  let best = null;
  let bestRho = 0;
  const many = Array.isArray(species);
  let bottom = -1; // the depth here, asked once for all the reef schools
  const live = poses && poses.live; // (posesAt with `near` lists the schools it posed in full)
  const nLoop = live ? live.length : world.schools.length;
  for (let li = 0; li < nLoop; li++) {
    const i = live ? live[li] : li;
    if (poses && poses[i].stub) continue; // out of reach (see posesAt)
    const s = world.schools[i];
    if (species && (many ? !species.includes(s.species) : s.species !== species)) continue;
    // the instruments (no species asked) never see アマダイ in their burrows
    if (!species && SPECIES[s.species].habit === 'burrow') continue;
    const rc = reachOf(s);
    const lim = rc.R + 6 * s.sigmaH;
    const ex = x - rc.mx;
    const ey = y - rc.my;
    if (ex * ex + ey * ey > lim * lim) continue;
    const p = poses ? poses[i] : schoolPose(s, world.time, world);
    if (s.hug && bottom < 0) bottom = depthAt(x, y);
    let rho = schoolDensity(s, p, x, y, z, bottom);
    // (the fish spread around the school count too: far from the school this is all there is, so the school that holds them is `best`)
    if (rc.fs > 0 && !p.stub && fringeInReach(s, p, x, y, z, rc.fs)) {
      if (bottom < 0) bottom = depthAt(x, y);
      rho += fringeDensity(s, p, x, y, z, fringeSigma(s), bottom);
    }
    if (rho <= 0) continue;
    total += rho;
    if (rho > bestRho) {
      bestRho = rho;
      best = i;
    }
  }
  return { total, best };
}

/**
 * What the sound comes back from at (x, y, z): density weighted by how
 * strongly each fish echoes (ECHO.ts) — for the sonar and the side view.
 */
export function echoDensityAt(world, x, y, z, poses) {
  let total = 0;
  for (let i = 0; i < world.schools.length; i++) {
    if (poses && poses[i].stub) continue; // a school the caller already knows is out of reach
    const s = world.schools[i];
    const e = ECHO[s.species];
    if (e && e.kind === 'none') continue;
    // far from this point: no density (a school never leaves its disc, and its spread is at most 2 x 3 sigma)
    const rc = reachOf(s);
    const lim = rc.R + 6 * s.sigmaH;
    const ex = x - rc.mx;
    const ey = y - rc.my;
    if (ex * ex + ey * ey > lim * lim) continue;
    const rho = schoolDensity(s, poses ? poses[i] : schoolPose(s, world.time, world), x, y, z);
    if (rho > 0) total += rho * (e ? e.ts : 1);
  }
  return total;
}

/**
 * The schools that can show on a sounder along a line from (x0, y0) to (x1, y1) (a sonar beam, a side-view strip): those
 * posed in full (see posesAt) whose spread reaches the line. Each is {s, p, ts}: the school, its pose and how loudly it echoes.
 * A school's density is zero beyond 3 sigma (at most 2 x for a loose one), so the others cannot show anywhere on the line.
 */
export function echoCandidatesAlong(world, poses, x0, y0, x1, y1) {
  const out = [];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1;
  const live = poses.live;
  const nLoop = live ? live.length : world.schools.length;
  for (let li = 0; li < nLoop; li++) {
    const i = live ? live[li] : li;
    const p = poses[i];
    if (p.stub) continue;
    const s = world.schools[i];
    const e = ECHO[s.species];
    if (e && e.kind === 'none') continue;
    const u = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / len2));
    const cx = x0 + u * dx - p.x;
    const cy = y0 + u * dy - p.y;
    const lim = 6 * s.sigmaH + 1;
    if (cx * cx + cy * cy > lim * lim) continue;
    out.push({ s, p, ts: e ? e.ts : 1 });
  }
  return out;
}

/**
 * The schools that can show in a sonar beam: a wedge from (x0, y0) along the unit vector (sx, sy), `len` metres long, that
 * widens by `spread` metres a metre (the tangent of half the beam's width). Like echoCandidatesAlong, with the wedge's
 * width added. The list also carries how far along the beam its schools can reach: `lo`..`hi` (metres from the start).
 */
export function echoCandidatesInWedge(world, poses, x0, y0, sx, sy, len, spread) {
  const out = [];
  out.lo = Infinity;
  out.hi = -Infinity;
  const live = poses.live;
  const nLoop = live ? live.length : world.schools.length;
  for (let li = 0; li < nLoop; li++) {
    const i = live ? live[li] : li;
    const p = poses[i];
    if (p.stub) continue;
    const s = world.schools[i];
    const e = ECHO[s.species];
    if (e && e.kind === 'none') continue;
    const proj = (p.x - x0) * sx + (p.y - y0) * sy;
    const u = Math.max(0, Math.min(len, proj));
    const cx = x0 + u * sx - p.x;
    const cy = y0 + u * sy - p.y;
    const reach = 6 * s.sigmaH + 1;
    const lim = reach + spread * u;
    if (cx * cx + cy * cy > lim * lim) continue;
    out.push({ s, p, ts: e ? e.ts : 1 });
    if (proj - reach < out.lo) out.lo = proj - reach;
    if (proj + reach > out.hi) out.hi = proj + reach;
  }
  return out;
}

/** The sum of echoes at (x, y, z) from the schools of echoCandidatesAlong (what echoDensityAt gives for them). */
export function echoDensityFrom(cands, x, y, z, bottom = -1) {
  let total = 0;
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    const rho = schoolDensity(c.s, c.p, x, y, z, bottom); // (bottom: the caller knows the depth here; the fish that hug it need it)
    if (rho > 0) total += rho * c.ts;
  }
  return total;
}

/**
 * The poses of every school. With `near` ({x, y, r}) only the schools that can reach within r metres of that
 * point are posed in full; the others get a stub that still has its true x, y (so a horizontal cull keeps
 * working) but no depth. For callers that look at one spot — the sounder, the hooks — which is most of them.
 */
export function posesAt(world, t = world.time, near = null) {
  if (!near) return world.schools.map((s) => schoolPose(s, t, world));
  // a school never leaves the disc around the middle of its day's path (its drift, its circling and its swing between the faces),
  // so the far ones are told apart without working out where they are now: a 1 km grid says which schools can be near at all
  const idx = schoolIndex(world);
  const out = idx.stubs.slice();
  out.live = []; // the indices of the schools posed in full: the callers walk these, not every school of the sea
  const stamp = ++idx.stamp;
  const check = (i) => {
    if (idx.mark[i] === stamp) return;
    idx.mark[i] = stamp;
    const s = world.schools[i];
    const rc = reachOf(s);
    const lim = near.r + 6 * s.sigmaH + 60 + rc.R;
    const dx = rc.mx - near.x;
    const dy = rc.my - near.y;
    if (dx * dx + dy * dy > lim * lim) out[i] = rc.stub;
    else {
      out[i] = cachedPose(world, s, t, i, rc);
      out.live.push(i);
    }
  };
  const rr = near.r + GRID_PAD;
  const x0 = Math.floor((near.x - rr) / GRID_CELL);
  const x1 = Math.floor((near.x + rr) / GRID_CELL);
  const y0 = Math.floor((near.y - rr) / GRID_CELL);
  const y1 = Math.floor((near.y + rr) / GRID_CELL);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iy = y0; iy <= y1; iy++) {
      const cell = idx.grid.get(ix * 100000 + iy);
      if (cell) for (let k = 0; k < cell.length; k++) check(cell[k]);
    }
  }
  for (let k = 0; k < idx.dynamic.length; k++) check(idx.dynamic[k]);
  return out;
}

// The grid of the schools' reach discs: 1 km cells; a school is in every cell its disc (widened by 6 sigma + 60 m) touches, so
// a query of radius r only needs the cells within r + GRID_PAD. The lit squid (集魚灯) follow the boat: they are always checked.
const GRID_CELL = 1000;
const GRID_PAD = 0;
const SCHOOL_INDEX = new WeakMap();
function schoolIndex(world) {
  let idx = SCHOOL_INDEX.get(world);
  const n = world.schools.length;
  if (idx && idx.n === n) return idx;
  idx = { n, grid: new Map(), stubs: new Array(n), dynamic: [], mark: new Float64Array(n), stamp: 0 };
  for (let i = 0; i < n; i++) {
    const s = world.schools[i];
    const rc = reachOf(s);
    idx.stubs[i] = rc.stub;
    if (s.light) {
      idx.dynamic.push(i);
      continue;
    }
    const rad = rc.R + 6 * s.sigmaH + 60;
    const x0 = Math.floor((rc.mx - rad) / GRID_CELL);
    const x1 = Math.floor((rc.mx + rad) / GRID_CELL);
    const y0 = Math.floor((rc.my - rad) / GRID_CELL);
    const y1 = Math.floor((rc.my + rad) / GRID_CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iy = y0; iy <= y1; iy++) {
        const key = ix * 100000 + iy;
        const cell = idx.grid.get(key);
        if (cell) cell.push(i);
        else idx.grid.set(key, [i]);
      }
    }
  }
  SCHOOL_INDEX.set(world, idx);
  return idx;
}

// A school's pose is a pure function of (school, time): the sounder, the side view, the sonar and the hooks all ask for the
// same schools at the same step, so a pose is worked out once per step and handed out again.
const POSE_CACHE = new WeakMap();
// (A school that was moved within the step — the lit squid follow the boat — has a new reach disc: its cached pose is dropped.)
function cachedPose(world, s, t, i, rc) {
  let c = POSE_CACHE.get(world);
  if (!c || c.t !== t || c.poses.length !== world.schools.length) {
    c = { t, poses: new Array(world.schools.length).fill(null), rcs: new Array(world.schools.length).fill(null) };
    POSE_CACHE.set(world, c);
  }
  if (c.poses[i] && c.rcs[i] === rc) return c.poses[i];
  c.rcs[i] = rc;
  return (c.poses[i] = schoolPose(s, t, world));
}

// The disc a school stays in: the middle of its path (a to b), widened by half the path, its circling and its face swing.
const REACH = new WeakMap();
function reachOf(s) {
  const f = s.holdTo ? s.holdTo.face : 0;
  const o = s.orbitR || 0;
  let r = REACH.get(s);
  if (!r || r.ax !== s.a.x || r.ay !== s.a.y || r.bx !== s.b.x || r.by !== s.b.y || r.o !== o || r.f !== f) {
    r = { ax: s.a.x, ay: s.a.y, bx: s.b.x, by: s.b.y, o, f, mx: (s.a.x + s.b.x) / 2, my: (s.a.y + s.b.y) / 2, R: Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) / 2 + o + f + 1, fs: 0 };
    // the spread fish reach 3 σF out; callers add 6 σH to R, so R carries only what 3 σF has more than that
    r.fs = fringeSpread(s);
    if (r.fs > 0) r.R += Math.max(0, 3 * r.fs - 6 * s.sigmaH);
    r.stub = Object.freeze({ x: r.mx, y: r.my, z: 0, bottom: 0, stub: true }); // shared: nobody writes to a pose
    REACH.set(s, r);
  }
  return r;
}

/** Remove one fish from a school (reservation). Picks size by remaining counts. */
export function takeFish(world, schoolIndex) {
  const s = world.schools[schoolIndex];
  const n = schoolTotal(s);
  if (n <= 0) return null;
  let r = rngNext(world.rng) * n;
  let size = 'l';
  for (const k of SPECIES[s.species].sizeOrder) {
    r -= s.counts[k];
    if (r < 0) {
      size = k;
      break;
    }
  }
  if (s.counts[size] <= 0) size = SPECIES[s.species].sizeOrder.find((k) => s.counts[k] > 0);
  s.counts[size] -= 1;
  // the fish's own weight (大物記録): around its size's weight, now and then a big one among the large.
  // From a hash of the reservation number — no random draw, so the sea and the catch are unchanged.
  const kg = SPECIES[s.species].sizes[size].kg;
  const seed = world.cond.seed || 0;
  const rid = world.nextReservation;
  let w = kg * (0.82 + 0.36 * hashFloat(seed, world.cond.day || 0, rid, 9001));
  if (size === 'l' && hashFloat(seed, world.cond.day || 0, rid, 9002) < 0.06) w = kg * (1.35 + 0.5 * hashFloat(seed, world.cond.day || 0, rid, 9003));
  return { schoolId: s.id, species: s.species, size, kg, w: Math.round(w * 100) / 100, rid: world.nextReservation++ };
}

/** Give a reserved fish back (e.g. if a hooked fish is released). */
export function returnFish(world, fish) {
  const s = world.schools.find((x) => x.id === fish.schoolId);
  if (s) s.counts[fish.size] += 1;
}
