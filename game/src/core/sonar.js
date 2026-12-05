// Searchlight sonar (サーチライトソナー): one narrow beam that a motor turns step by step, looking sideways and down
// through the water around the boat. What the screen shows is not a map: it is the slant distance along a cone at the
// tilt angle (俯角), so each distance shows only one layer of depth, a school is smeared sideways by the beam's width,
// and the seabed comes back as a ring where the cone meets it. It only looks: the sea, the catch and the random draws
// never depend on it. The beam turns with the clock on the screen (see stepSonar), so the picture builds up the same
// way at any frame rate. It shows where something is — never what species it is.
import { depthAt } from './sea.js';
import { bottomTypeAt } from './bottom.js';
import { BOTTOM_SONAR } from './data.js';
import { echoCandidatesInWedge, echoDensityFrom, posesAt } from './world.js';

export const SONAR_BEAMS = 60; // bearing cells of 6° (the finest step)
export const SONAR_BINS = 128; // distance cells along the slant range
export const SONAR_ZT = 1.5; // m: how deep the transducer hangs under the hull
export const SONAR_TILT = { min: 0, max: 90, def: 5 }; // 俯角 (degrees down from level)
export const SONAR_SECTORS = [360, 168, 96]; // 全周・半周・扇形 (degrees; each a whole number of 24° steps)
export const SONAR_GAIN = { min: 0, max: 10, def: 5 };
const CELL_DEG = 360 / SONAR_BEAMS;
// the beam across (5 looks over its width, weighted by the beam's shape) and up-and-down (3 looks)
const AZ = [[-0.5, 0.5], [-0.25, 0.84], [0, 1], [0.25, 0.84], [0.5, 0.5]];
const VZ = [[-0.7, 0.6], [0, 1], [0.7, 0.6]];
const FISH_L0 = Math.log10(3e-4); // echo density (fish/m³ × echo strength) of the weakest colour; two decades (20 dB) up is the strongest
const BOTTOM = { base: 0.38, span: 0.6, incRef: 20 }; // seabed echo: base + span × (place in the beam) × (grazing angle / incRef°) × (by the seabed: mud 0.5 … rock 1)

export function createSonar(spec) {
  return {
    range: spec.ranges[spec.range0 || 0],
    ranges: spec.ranges.slice(),
    tilt: SONAR_TILT.def,
    stepDeg: spec.step0 || spec.steps[0],
    steps: spec.steps.slice(),
    beamH: spec.beamH,
    beamV: spec.beamV,
    tvgR: spec.tvgR,
    gainStep: SONAR_GAIN.def,
    sector: 360,
    train: 0, // the middle of the sector, in bearing cells from the bow (0..59)
    pos: 0, // where the beam is inside a narrowed sector (cells from its left edge)
    dir: 1,
    beam: 0, // the first cell of the sector that is looked at next
    acc: 0,
    ping: 0,
    data: new Array(SONAR_BEAMS * SONAR_BINS).fill(0),
  };
}

/** A sonar read back from a save: the settings are kept, the picture starts empty (it fills again within a turn). */
export function reviveSonar(saved, spec) {
  const s = createSonar(spec);
  if (!saved) return s;
  if (s.ranges.includes(saved.range)) s.range = saved.range;
  if (Number.isFinite(saved.tilt)) s.tilt = Math.max(SONAR_TILT.min, Math.min(SONAR_TILT.max, Math.round(saved.tilt)));
  if (s.steps.includes(saved.stepDeg)) s.stepDeg = saved.stepDeg;
  if (Number.isFinite(saved.gainStep)) s.gainStep = Math.max(SONAR_GAIN.min, Math.min(SONAR_GAIN.max, Math.round(saved.gainStep)));
  if (SONAR_SECTORS.includes(saved.sector)) s.sector = saved.sector;
  if (Number.isFinite(saved.train)) s.train = ((Math.round(saved.train) % SONAR_BEAMS) + SONAR_BEAMS) % SONAR_BEAMS;
  return s;
}

/** Seconds (on the screen, at ×1) for one step: the sound goes out to the range and back (1500 m/s), then the head turns. */
export const sonarStepSeconds = (sonar) => (2 * sonar.range) / 1500 + 0.05;
/** Seconds (on the screen, at ×1) for one sweep: a full turn, or one way across a narrowed sector. */
export const sonarTurnSeconds = (sonar) => (sonar.sector / sonar.stepDeg) * sonarStepSeconds(sonar);

/**
 * Let `dt` screen seconds go by (the simulation passes its step divided by how many game seconds go by in a screen
 * second, so a faster game turns the beam faster): look at as many sectors as that time holds.
 */
export function stepSonar(sonar, world, boat, dt) {
  sonar.acc = (sonar.acc || 0) + dt;
  const ts = sonarStepSeconds(sonar);
  while (sonar.acc >= ts) {
    sonar.acc -= ts;
    scanSector(sonar, world, boat);
  }
}

/** Hash noise in [0, 1) for the speckle of the picture (never the simulation's random numbers). */
function nz(a, b, c) {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/** Look along one sector (stepDeg wide, starting at cell sonar.beam) and move the beam on. */
function scanSector(sonar, world, boat) {
  const cells = Math.round(sonar.stepDeg / CELL_DEG);
  const b0 = sonar.beam;
  const relDeg = (b0 + cells / 2) * CELL_DEG;
  const ang = boat.heading + (relDeg * Math.PI) / 180;
  const th = (sonar.tilt * Math.PI) / 180;
  const cosT = Math.cos(th);
  const sinT = Math.sin(th);
  const tanV = Math.tan((sonar.beamV * Math.PI) / 360);
  const bh = (sonar.beamH * Math.PI) / 180;
  const R = sonar.range;
  const sx = Math.sin(ang);
  const sy = Math.cos(ang);
  const reach = Math.max(1, R * cosT); // how far out over the ground the beam goes
  const poses = posesAt(world, world.time, { x: boat.x, y: boat.y, r: reach + 30 });
  const cands = echoCandidatesInWedge(world, poses, boat.x, boat.y, sx, sy, reach, Math.tan(bh / 2));
  const dirs = AZ.map(([o, w]) => [Math.sin(ang + o * bh), Math.cos(ang + o * bh), w]);
  const gainShift = (sonar.gainStep - SONAR_GAIN.def) * 0.0625; // one colour (of 16) a step
  const gN = Math.pow(2, (sonar.gainStep - SONAR_GAIN.def) / 2);
  const sinRef = Math.sin((BOTTOM.incRef * Math.PI) / 180);
  const wave = Math.min(1, ((world.cond && world.cond.windSpeed) || 0) / 12);
  const up = sonar.tilt - sonar.beamV / 2; // degrees: the beam's upper edge (below 0 it looks up at the surface)
  const speedK = Math.max(0, Math.min(1, (Math.abs(boat.speed || 0) - 4) / 3));
  const astern = Math.abs(relDeg - 180) < 36;
  let minA = Infinity;
  let prevD = 0;
  let prevH = -1;
  for (let k = 0; k < SONAR_BINS; k++) {
    const r = ((k + 0.5) / SONAR_BINS) * R;
    const h = r * cosT;
    const zc = SONAR_ZT + r * sinT;
    const dv = Math.max(0.5, r * tanV);
    const x = boat.x + sx * h;
    const y = boat.y + sy * h;
    const D = depthAt(x, y);
    let v = 0;
    if (D >= zc - dv) {
      // fish: the strongest of the looks across and up-and-down the beam (so a school smears sideways by the beam's width)
      if (cands.length && h >= cands.lo && h <= cands.hi) {
        let fish = 0;
        for (let j = 0; j < 5; j++) {
          const d = dirs[j];
          const xj = boat.x + d[0] * h;
          const yj = boat.y + d[1] * h;
          for (let i = 0; i < 3; i++) {
            const z = zc + VZ[i][0] * dv;
            if (z < 0.3 || z > D) continue;
            const rho = echoDensityFrom(cands, xj, yj, z, j === 2 ? D : -1) * d[2] * VZ[i][1];
            if (rho > fish) fish = rho;
          }
        }
        if (fish > 0) {
          let f = (Math.log10(fish) - FISH_L0) / 2 + gainShift;
          if (r > sonar.tvgR) f -= Math.log10(r / sonar.tvgR); // too far for the receiver to make up the loss
          f += (nz(sonar.ping, b0, k) - 0.5) * 0.12; // each ping comes back a little differently
          if (f > 0.03) v = Math.min(1, f);
        }
      }
      // the seabed: where the beam meets it, unless a rise nearer the boat stands in the way (its shadow)
      const a = Math.atan2(D - SONAR_ZT, Math.max(0.01, h));
      if (D <= zc + dv && a <= minA + 0.004) {
        const u = (D - zc) / dv;
        const slope = prevH >= 0 ? (prevD - D) / Math.max(0.01, h - prevH) : 0; // rising away from the boat: a face turned to it
        const inc = Math.max(0, Math.min(1, Math.sin(a + Math.atan(slope)) / sinRef));
        const vb = (BOTTOM.base + BOTTOM.span * Math.pow(2, -u * u) * inc * BOTTOM_SONAR[bottomTypeAt(x, y)]) * (0.7 + 0.06 * sonar.gainStep) * (0.9 + 0.2 * nz(sonar.ping + 3, b0, k));
        if (vb > v) v = vb;
      }
      if (a < minA) minA = a;
    }
    prevD = D;
    prevH = h;
    // noise (all from the hash)
    const n1 = nz(sonar.ping + 11, b0 * 131 + 7, k);
    if (r < 4) v = Math.max(v, 0.72 + 0.2 * n1); // the transmission's own ring: nothing can be seen this close
    else {
      if (up < 0) {
        // sea-surface clutter: the beam's upper edge reaches the surface; more of it, and further out, in wind
        const pS = (0.25 + 0.55 * wave) * Math.exp(-r / (50 + 250 * wave + 8 * -up)) * Math.min(1, -up / 3 + 0.3);
        if (n1 < pS) v = Math.max(v, 0.1 + (0.22 + 0.3 * wave) * nz(sonar.ping + 13, b0, k));
      }
      if (nz(sonar.ping + 17, b0, k) < 0.006 * gN) v = Math.max(v, 0.07 + 0.12 * n1); // the receiver's own noise
      if (speedK > 0 && nz(sonar.ping + 19, b0, astern ? k >> 2 : k) < (astern ? 0.1 : 0.012) * speedK * gN) v = Math.max(v, 0.1 + 0.25 * n1); // the boat's own noise at speed (most astern)
    }
    const val = Math.round(Math.max(0, Math.min(1, v)) * 255);
    for (let c = 0; c < cells; c++) sonar.data[((b0 + c) % SONAR_BEAMS) * SONAR_BINS + k] = val;
  }
  sonar.ping++;
  // move on: round and round, or to and fro across a narrowed sector
  if (sonar.sector >= 360) sonar.beam = (b0 + cells) % SONAR_BEAMS;
  else {
    const n = Math.round(sonar.sector / CELL_DEG);
    let p = sonar.pos + sonar.dir * cells;
    if (p > n - cells) {
      sonar.dir = -1;
      p = Math.max(0, n - 2 * cells);
    } else if (p < 0) {
      sonar.dir = 1;
      p = Math.min(cells, n - cells);
    }
    sonar.pos = p;
    sonar.beam = sectorCell(sonar, p);
  }
}

const sectorCell = (sonar, p) => (((sonar.train - Math.round(sonar.sector / CELL_DEG) / 2 + p) % SONAR_BEAMS) + SONAR_BEAMS) % SONAR_BEAMS;

/** Is bearing cell b inside the sector that is being looked at? */
export function sonarCellInSector(sonar, b) {
  if (sonar.sector >= 360) return true;
  const n = Math.round(sonar.sector / CELL_DEG);
  const from = sectorCell(sonar, 0);
  return (((b - from) % SONAR_BEAMS) + SONAR_BEAMS) % SONAR_BEAMS < n;
}

/** Start the sweep again after the sector, its middle or the step changed (cells outside the sector go dark). */
function restartSweep(sonar) {
  const cells = Math.round(sonar.stepDeg / CELL_DEG);
  sonar.pos = 0;
  sonar.dir = 1;
  sonar.acc = 0;
  if (sonar.sector >= 360) sonar.beam = Math.floor(sonar.beam / cells) * cells;
  else {
    sonar.beam = sectorCell(sonar, 0);
    for (let b = 0; b < SONAR_BEAMS; b++) if (!sonarCellInSector(sonar, b)) sonar.data.fill(0, b * SONAR_BINS, (b + 1) * SONAR_BINS);
  }
}

/**
 * The sonar's controls. cmd: 'rangeUp' | 'rangeDown' | 'rangeNext' (up, wrapping) | 'tiltUp' (shallower) | 'tiltDown' (deeper) |
 * 'step' (next step angle) | 'gainUp' | 'gainDown' | 'sector' (全周 → 半周 → 扇形 → 全周) | 'trainLeft' | 'trainRight' (12° a press).
 * Returns the sonar (changed in place). A new range clears the picture (it was drawn at another scale); the rest leave it.
 */
export function sonarCommand(sonar, cmd) {
  const i = sonar.ranges.indexOf(sonar.range);
  const setRange = (j) => {
    if (j === i || j < 0 || j >= sonar.ranges.length) return;
    sonar.range = sonar.ranges[j];
    sonar.data.fill(0);
    sonar.acc = 0;
  };
  if (cmd === 'rangeUp') setRange(i + 1);
  else if (cmd === 'rangeDown') setRange(i - 1);
  else if (cmd === 'rangeNext') setRange((i + 1) % sonar.ranges.length);
  else if (cmd === 'tiltUp') sonar.tilt = Math.max(SONAR_TILT.min, sonar.tilt - 1);
  else if (cmd === 'tiltDown') sonar.tilt = Math.min(SONAR_TILT.max, sonar.tilt + 1);
  else if (cmd === 'gainUp') sonar.gainStep = Math.min(SONAR_GAIN.max, sonar.gainStep + 1);
  else if (cmd === 'gainDown') sonar.gainStep = Math.max(SONAR_GAIN.min, sonar.gainStep - 1);
  else if (cmd === 'step') {
    sonar.stepDeg = sonar.steps[(sonar.steps.indexOf(sonar.stepDeg) + 1) % sonar.steps.length];
    restartSweep(sonar);
  } else if (cmd === 'sector') {
    sonar.sector = SONAR_SECTORS[(SONAR_SECTORS.indexOf(sonar.sector) + 1) % SONAR_SECTORS.length];
    restartSweep(sonar);
  } else if (cmd === 'trainLeft' || cmd === 'trainRight') {
    sonar.train = (((sonar.train + (cmd === 'trainLeft' ? -2 : 2)) % SONAR_BEAMS) + SONAR_BEAMS) % SONAR_BEAMS;
    if (sonar.sector < 360) restartSweep(sonar);
  }
  return sonar;
}

/**
 * World position of a point on the sonar picture: bearing from the bow (radians) and the slant distance shown on the
 * screen. The picture is a cone, so the distance over the ground is the slant distance × cos(tilt).
 */
export function sonarToWorld(boat, relAngle, slant, tiltDeg = 0) {
  const a = boat.heading + relAngle;
  const h = slant * Math.cos((tiltDeg * Math.PI) / 180);
  return { x: boat.x + Math.sin(a) * h, y: boat.y + Math.cos(a) * h };
}

/** What a point of the picture means: {slant, ground (distance over the ground), depth (of the beam's middle there)}. */
export function sonarPointInfo(sonar, slant) {
  const th = (sonar.tilt * Math.PI) / 180;
  return { slant, ground: slant * Math.cos(th), depth: SONAR_ZT + slant * Math.sin(th) };
}
