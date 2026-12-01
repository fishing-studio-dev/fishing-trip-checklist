// Searchlight / scanning sonar (ソナー): looks sideways through the water all
// around the boat, out to hundreds of metres. The beam turns with the clock on the
// screen (SONAR turnS seconds a turn at ×1, quicker when the game is sped up), one
// bearing at a time, so the picture builds up the same way at any frame rate. Each cell reads the shared world: fish density in the water
// column, and hard returns where a small structure stands up off the bottom.
// It shows where something is — never what species it is.
import { depthAt, baseDepthAt } from './sea.js';
import { echoCandidatesAlong, echoDensityFrom, posesAt } from './world.js';

export const SONAR_BEAMS = 72; // 5° each
export const SONAR_BINS = 40;

export function createSonar(spec) {
  return { range: spec.ranges[1], ranges: spec.ranges.slice(), beam: 0, acc: 0, turnS: spec.turnS || 15, data: new Array(SONAR_BEAMS * SONAR_BINS).fill(0), gain: spec.gain, heading: 0 };
}

/** Seconds (on the screen, at ×1) for one turn of the beam. */
export const sonarTurnSeconds = (sonar) => sonar.turnS || 15;

/**
 * Let `dt` screen seconds go by: turn the beam on by as many bearings as that time holds (the simulation passes
 * its step divided by how many game seconds go by in a screen second, so a faster game turns the beam faster).
 */
export function stepSonar(sonar, world, boat, dt) {
  sonar.acc = (sonar.acc || 0) + dt;
  const beamS = sonarTurnSeconds(sonar) / SONAR_BEAMS;
  while (sonar.acc >= beamS) {
    sonar.acc -= beamS;
    scanBearing(sonar, world, boat);
  }
}

/** Fill one bearing (relative to the bow) and move the beam on. */
function scanBearing(sonar, world, boat) {
  const b = sonar.beam;
  const rel = (b / SONAR_BEAMS) * Math.PI * 2;
  const ang = boat.heading + rel;
  const sx = Math.sin(ang);
  const sy = Math.cos(ang);
  // only the schools within the sonar's reach are posed, and of those only the ones the beam can touch are summed
  const poses = posesAt(world, world.time, { x: boat.x, y: boat.y, r: sonar.range + 30 });
  const cands = echoCandidatesAlong(world, poses, boat.x, boat.y, boat.x + sx * sonar.range, boat.y + sy * sonar.range);
  for (let k = 0; k < SONAR_BINS; k++) {
    const r = ((k + 0.5) / SONAR_BINS) * sonar.range;
    const x = boat.x + sx * r;
    const y = boat.y + sy * r;
    const bottom = depthAt(x, y);
    // the water column at three depths
    let rho = 0;
    if (cands.length) for (const f of [0.25, 0.55, 0.85]) rho += echoDensityFrom(cands, x, y, Math.max(1.5, bottom * f), bottom);
    let v = 1 - Math.exp(-(rho / 3) * sonar.gain);
    // hard return from a structure standing up off the bottom
    const relief = baseDepthAt(x, y) - bottom;
    if (relief > 2) v = Math.max(v, Math.min(0.9, 0.35 + relief * 0.03));
    sonar.data[b * SONAR_BINS + k] = Math.round(Math.min(1, v) * 255);
  }
  sonar.beam = (b + 1) % SONAR_BEAMS;
}

/** World position of a point on the sonar picture (bearing from the bow, distance). */
export function sonarToWorld(boat, relAngle, dist) {
  const a = boat.heading + relAngle;
  return { x: boat.x + Math.sin(a) * dist, y: boat.y + Math.cos(a) * dist };
}
