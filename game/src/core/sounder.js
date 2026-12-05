// Down-looking echo sounder (魚探). Each ping samples the shared world state in
// the beam footprint under the boat. Pings are taken by the simulation on a
// fixed schedule whether or not the sounder panel is visible (A06).
import { depthAt } from './sea.js';
import { bottomTypeAt } from './bottom.js';
import { schoolDensity, posesAt, schoolTotal, sunOf, fringeSigma } from './world.js';
import { daylightAt, calendarOf } from './calendar.js';
import { hashFloat, noise1 } from './rng.js';
import { ECHO, ECHO_WATER, FRINGE, BOTTOM_ECHO } from './data.js';

export const HISTORY_COLS = 360; // 180 game seconds at 2 pings/s
export const LOW_COLS = 180; // the low frequency's columns kept for the screen: one a second, the same 180 s

export function createObservation() {
  return {
    cols: [], // newest last
    pingCount: 0,
    lastBottom: null,
    marks: [], // chart marks: {id, x, y, t, kind:'auto'|'manual', depth}
    lastAutoMarkT: -1e9,
    markSeq: 1,
  };
}

const isPredator = (sp) => sp === 'masaba' || (ECHO[sp] && ECHO[sp].fast);

/** A standard normal number from two hashed uniforms (deterministic). */
function gauss(seed, k, j) {
  const u = Math.max(1e-9, hashFloat(seed, k, j, 71));
  const v = hashFloat(seed, k, j, 72);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const MAX_SINGLES = 120;

/**
 * Where the big fish of a 'single' school are at time t: each fish has its own
 * place in the school (hashed, stable) and wanders slowly around it — fast
 * swimmers (青物) quicker. Only as many as are still in the school.
 */
export function singlesOf(school, pose, t) {
  const n = Math.min(MAX_SINGLES, Math.round(schoolTotal(school)));
  const e = ECHO[school.species];
  const tau = e && e.fast ? 90 : 400;
  const out = [];
  for (let k = 0; k < n; k++) {
    const sd = school.noiseSeed + k * 7919;
    const x = pose.x + school.sigmaH * (gauss(school.noiseSeed, k, 1) + 0.5 * noise1(sd, t / tau));
    const y = pose.y + school.sigmaH * (gauss(school.noiseSeed, k, 2) + 0.5 * noise1(sd + 3, t / tau));
    const dz = school.sigmaZ * (pose.zs || 1) * (gauss(school.noiseSeed, k, 3) * 0.8 + 0.3 * noise1(sd + 5, t / tau));
    const z = school.hug ? depthAt(x, y) - pose.off - Math.abs(dz) * 0.5 : pose.z + dz;
    out.push({ x, y, z: Math.max(1, z) });
  }
  return out;
}

/** Compute one sounder column at (x, y) for the world's current time. */
export function pingColumn(world, x, y, spec, pingIndex) {
  const nBins = Math.round(spec.maxRange / spec.binSize);
  const bins = new Uint8Array(nBins);
  const fishV = new Float32Array(nBins);
  const tanA = Math.tan((spec.halfAngleDeg * Math.PI) / 180);
  const bottom = depthAt(x, y);
  const t = world.time;
  // first bottom return comes from the shallowest point inside the footprint
  const rb = bottom * tanA * 0.8;
  let bTop = bottom;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    bTop = Math.min(bTop, depthAt(x + Math.cos(a) * rb, y + Math.sin(a) * rb));
  }
  const bt = bottomTypeAt(x, y);
  const tail = BOTTOM_ECHO[bt];
  const poses = posesAt(world, world.time, { x, y, r: bottom * tanA + 40 });
  // schools that can be inside the beam at all, by how they show
  const clouds = [];
  const singles = [];
  const fringes = []; // the fish spread wide around a school (散り魚): a few dots a ping
  const live = poses.live;
  const nLoop = live ? live.length : world.schools.length;
  for (let li = 0; li < nLoop; li++) {
    const i = live ? live[li] : li;
    const p = poses[i];
    if (p.stub) continue; // out of reach of this beam (see posesAt)
    const s = world.schools[i];
    if (schoolTotal(s) <= 0) continue;
    const e = ECHO[s.species] || { kind: 'school', ts: 1 };
    if (e.kind === 'none') continue;
    const fs = fringeSigma(s);
    if (fs > 0) {
      const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d2 <= (3 * fs) ** 2) fringes.push({ s, p, fs, d2 });
    }
    const reach = 3 * s.sigmaH * (p.hs || 1) + bottom * tanA;
    if (Math.hypot(p.x - x, p.y - y) > reach) continue;
    if (e.kind === 'single') singles.push({ s, p, e });
    else {
      // bait chased by predators breaks up: ragged edges, holes, uneven density
      let chased = false;
      if (e.bait) {
        for (let j = 0; j < world.schools.length; j++) {
          const q = world.schools[j];
          if (!isPredator(q.species) || schoolTotal(q) <= 0) continue;
          if (Math.hypot(poses[j].x - p.x, poses[j].y - p.y) < 2 * s.sigmaH + q.sigmaH) {
            chased = true;
            break;
          }
        }
      }
      clouds.push({ s, p, ts: e.ts, chased });
    }
  }
  // the seabed under the cone for the reef fish: the depth at the middle and at the cone's rim, between them by a straight line
  let beamB = null;
  const beamBottom = (k, z) => {
    if (k === 0) return bottom;
    if (!beamB) {
      beamB = new Float64Array(7);
      const R = bottom * tanA * 0.6;
      for (let q = 1; q < 7; q++) {
        const a = ((q - 1) * Math.PI) / 3;
        beamB[q] = depthAt(x + Math.cos(a) * R, y + Math.sin(a) * R);
      }
    }
    return bottom + (beamB[k] - bottom) * Math.min(1, z / bottom);
  };
  const gainN = spec.gainK / 350;
  // the water itself (第4期): plankton layer (DSL) that sinks by day and rises by night, a thin
  // thermocline in summer and autumn, bubbles in rough weather, a second bottom echo in shallow water
  const cond = world.cond;
  const sun = sunOf(world);
  const light = daylightAt({ rise: sun.sunrise, set: sun.sunset }, t);
  const dslC = bottom >= 40 ? 18 + (Math.min(70, 0.7 * bottom) - 18) * light : null;
  const season = calendarOf(cond.day || 1).season;
  const thermoZ = bottom > 35 ? (season === 'summer' ? 22 : season === 'autumn' ? 30 : null) : null;
  const rough = !!(cond.weather && cond.weather.rough);
  const bubbleZ = rough ? 2.5 + 4.5 * Math.pow(hashFloat(pingIndex, 0, 13), 2) : 2.5; // streaks of bubbles under a pitching boat
  // clouds of small fish: density over the footprint, weighted by echo strength
  if (clouds.length) {
    for (let i = 0; i < nBins; i++) {
      const z = (i + 0.5) * spec.binSize;
      if (z >= bTop) break;
      const r = z * tanA * 0.6;
      let sum = 0;
      for (let k = 0; k < 7; k++) {
        let px = x;
        let py = y;
        if (k > 0) {
          const a = ((k - 1) * Math.PI) / 3;
          px += Math.cos(a) * r;
          py += Math.sin(a) * r;
        }
        let kb = -1; // the depth at this point of the beam, asked once for all the reef schools
        for (const c of clouds) {
          // fish that hug the bottom (根魚) lie within a few metres of it: far above the shallowest bottom in the beam, nothing
          if (c.s.hug && z < bTop - 14) continue;
          if (c.s.hug && kb < 0) kb = beamBottom(k, z);
          let rho = schoolDensity(c.s, c.p, px, py, z, kb) * c.ts;
          if (rho > 0 && c.chased) {
            const u = 0.5 * (noise1(c.s.noiseSeed + 17, px * 0.12 + t / 45) + 1);
            const w = 0.5 * (noise1(c.s.noiseSeed + 29, z * 0.6 + py * 0.1 - t / 70) + 1);
            rho *= Math.max(0, Math.min(1.4, 2.4 * u * w - 0.2));
          }
          sum += rho;
        }
      }
      const rho = sum / 7;
      if (rho <= 0) continue;
      // grainy texture so a school reads as many targets, not a solid slab
      const grain = 0.68 + 0.32 * hashFloat(pingIndex >> 1, i, 11);
      fishV[i] = (1 - Math.exp(-rho * spec.gainK)) * grain;
    }
  }
  // big fish one by one: the slant range from the transducer draws an arch
  if (singles.length) {
    const halfBins = Math.max(1, Math.round(0.35 / spec.binSize));
    for (const { s, p, e } of singles) {
      for (const f of singlesOf(s, p, t)) {
        const r = Math.hypot(f.x - x, f.y - y);
        const edge = f.z * tanA;
        if (r > edge) continue;
        const R = Math.hypot(r, f.z);
        if (R >= bTop) continue;
        const beam = Math.exp(-2 * (r / Math.max(0.5, edge)) ** 2); // strongest straight below
        const v = 1 - Math.exp(-e.ts * beam * 1.9 * Math.sqrt(gainN));
        const c = Math.floor(R / spec.binSize);
        const thick = Math.max(halfBins, Math.round((e.size || 0.5) / spec.binSize / 2));
        for (let d = -thick; d <= thick; d++) {
          const bi = c + d;
          if (bi < 0 || bi >= nBins) continue;
          const w = 1 - Math.abs(d) / (thick + 1);
          fishV[bi] = Math.max(fishV[bi], v * w);
        }
      }
    }
  }
  // 散り魚: expected number of spread fish inside the beam = (fish spread) x (their density on the flat) x (the beam's area at that depth)
  for (const f of fringes) {
    const { s, p, fs, d2 } = f;
    const zc = Math.max(1, p.z);
    const area = Math.PI * (zc * tanA) ** 2;
    const lambda = ((FRINGE.share * schoolTotal(s)) / (2 * Math.PI * fs * fs)) * Math.exp(-0.5 * d2 / (fs * fs)) * area;
    const k = Math.min(2, Math.floor(lambda + hashFloat(pingIndex, s.noiseSeed, 31)));
    const sz = (p.sz || s.sigmaZ * (p.zs || 1)) * FRINGE.zK;
    for (let j = 0; j < k; j++) {
      const z = p.z + gauss(s.noiseSeed + pingIndex, j, s.noiseSeed) * sz;
      if (z < 1 || z > bTop - 0.7) continue;
      const v = FRINGE.dotTs * (0.75 + 0.25 * hashFloat(pingIndex, s.noiseSeed, j + 33));
      const c = Math.floor(z / spec.binSize);
      for (let d = 0; d <= (hashFloat(pingIndex, s.noiseSeed, j + 35) < 0.5 ? 1 : 0); d++) if (c + d < nBins) fishV[c + d] = Math.max(fishV[c + d], v);
    }
  }
  let maxFish = 0;
  let fishDepthSum = 0;
  let fishWeight = 0;
  let fzSum = 0;
  let fzWeight = 0;
  for (let i = 0; i < nBins; i++) {
    const z = (i + 0.5) * spec.binSize;
    let v = z < bTop ? fishV[i] : 0;
    if (v > maxFish) maxFish = v;
    if (v > 0.05) {
      fzSum += z * v;
      fzWeight += v;
    }
    if (z < bTop) {
      if (dslC != null) v = Math.max(v, ECHO_WATER.dsl * Math.exp(-0.5 * ((z - dslC) / 3) ** 2) * (0.55 + 0.25 * noise1(4242, z * 0.25 + t / 90) + 0.2 * hashFloat(pingIndex >> 1, i, 21)));
      if (thermoZ != null) v = Math.max(v, ECHO_WATER.thermocline * Math.exp(-0.5 * ((z - thermoZ) / 0.35) ** 2));
    }
    if (v > 0.05) {
      fishDepthSum += z * v;
      fishWeight += v;
    }
    // bottom echo
    if (z >= bTop && z < bottom) v = Math.max(v, 0.72);
    const thick = tail.thick;
    if (z >= bottom && z < bottom + thick) v = 1;
    else if (z >= bottom + thick) v = Math.max(v, tail.level * Math.exp(-(z - bottom - thick) / tail.len));
    if (bottom < 30 && Math.abs(z - 2 * bottom) < thick) v = Math.max(v, ECHO_WATER.doubleBottom * (1 - Math.abs(z - 2 * bottom) / (thick * 1.3))); // the pulse bounces twice
    // surface clutter and speckle noise (deterministic per ping/bin; display texture only)
    if (z < bubbleZ) v = Math.max(v, (rough ? ECHO_WATER.bubbles : 0.35) * (1 - z / bubbleZ) * hashFloat(pingIndex, i, 7));
    // sparse speckle: most cells stay dark, a few faint dots
    const n = hashFloat(pingIndex, i, 3);
    v = Math.max(v, spec.noise * Math.pow(n, 8) * 1.6);
    bins[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
  }
  return {
    t: world.time,
    x,
    y,
    bottom: bTop,
    bottomCenter: bottom,
    bt, // the seabed's type under the boat (0 mud, 1 sand, 2 gravel, 3 rock)
    binSize: spec.binSize,
    bins,
    maxFish,
    fishDepth: fishWeight > 0 ? fishDepthSum / fishWeight : null,
    fishZ: fzWeight > 0 ? fzSum / fzWeight : null, // the depth of the fish echoes alone (no plankton layer, no thermocline)
  };
}

export function pushColumn(obs, col) {
  obs.cols.push(col);
  if (obs.cols.length > HISTORY_COLS) obs.cols.shift();
  obs.pingCount += 1;
  obs.lastBottom = col.bottom;
}

/**
 * Automatic tana (fishing depth) from what the sounder has shown recently.
 * Uses observed columns only — never the hidden school state.
 * Returns the sinker depth; hooks sit 1.0–4.0 m above it.
 */
export function readTana(obs, method, maxDepth, nCols = 12) {
  const r = readCols(obs.cols.slice(-nCols), method, maxDepth, null);
  if (r.source !== 'bottom' || !obs.low || !obs.low.length) return r;
  // 二周波: nothing under the boat on the narrow beam — the wide beam may show fish beside it (the same seconds: half as many columns)
  const lo = readCols(obs.low.slice(-Math.ceil(nCols / 2)), method, maxDepth, obs.cols[obs.cols.length - 1].bottom);
  return lo.source === 'echo' ? { ...lo, band: 'low' } : r;
}

/** The strongest echo of these columns (averaged), as a tana; `bottomOf` overrides the last column's seabed (the narrow beam's is the true one). */
function readCols(cols, method, maxDepth, bottomOf) {
  if (!cols.length) return { tana: null, source: 'none', echoDepth: null };
  const last = cols[cols.length - 1];
  const bottom = bottomOf != null ? bottomOf : last.bottom;
  const bin = last.binSize;
  const nBins = last.bins.length;
  const avg = new Float32Array(nBins);
  for (const c of cols) for (let i = 0; i < nBins; i++) avg[i] += c.bins[i] / 255 / cols.length;
  let best = -1;
  let bestV = 0;
  for (let i = 0; i < nBins; i++) {
    const z = (i + 0.5) * bin;
    if (z < 2.5 || z > Math.min(bottom, last.bottom) - 0.8) continue;
    if (avg[i] > bestV) {
      bestV = avg[i];
      best = i;
    }
  }
  const floor = Math.min(bottom - 0.5, maxDepth);
  if (best >= 0 && bestV >= method.echoThreshold) {
    const echoDepth = (best + 0.5) * bin;
    const hookCentre = 1.0 + ((method.hooks - 1) * method.hookSpacing) / 2;
    return { tana: Math.min(echoDepth + hookCentre, floor), source: 'echo', echoDepth, strength: bestV };
  }
  return { tana: Math.min(bottom - method.defaultOffBottom, maxDepth), source: 'bottom', echoDepth: null, strength: bestV };
}

/**
 * Like readTana, but only the echoes within `half` m of `center` count (the
 * fisher chose that layer on the sounder). With none there, the tana sits at
 * the chosen depth — hooks centred on it.
 */
export function readTanaNear(obs, method, maxDepth, center, half = 3, nCols = 12) {
  const hookCentre = 1.0 + ((method.hooks - 1) * method.hookSpacing) / 2;
  const cols = obs.cols.slice(-nCols);
  if (!cols.length) return { tana: null, source: 'none', echoDepth: null };
  const last = cols[cols.length - 1];
  const bottom = last.bottom;
  const bin = last.binSize;
  const nBins = last.bins.length;
  const avg = new Float32Array(nBins);
  for (const c of cols) for (let i = 0; i < nBins; i++) avg[i] += c.bins[i] / 255 / cols.length;
  let best = -1;
  let bestV = 0;
  for (let i = 0; i < nBins; i++) {
    const z = (i + 0.5) * bin;
    if (z < 2.5 || z > bottom - 0.8 || Math.abs(z - center) > half) continue;
    if (avg[i] > bestV) {
      bestV = avg[i];
      best = i;
    }
  }
  const floor = Math.min(bottom - 0.5, maxDepth);
  if (best >= 0 && bestV >= method.echoThreshold) {
    const echoDepth = (best + 0.5) * bin;
    return { tana: Math.min(echoDepth + hookCentre, floor), source: 'echo', echoDepth, strength: bestV };
  }
  return { tana: Math.max(1, Math.min(center + hookCentre, floor)), source: 'set', echoDepth: null, strength: bestV };
}
