// Fingerprints of the simulation after fixed voyages with the heaviest gear. A speed-up must leave them unchanged:
// node tools/simgolden.mjs   (compare with the values written in docs/PLAN_PERF.md)
import { fullGearVoyage } from './simbench.mjs';
import { advanceVoyage } from '../src/core/voyage.js';
import { simHash, coreHash } from '../tests/helpers.js';

const CASES = [
  { day: 38, method: 'handline', x: 2000, y: 26500 },
  { day: 20, method: 'negyo', x: 7300, y: 33000 },
  { day: 41, method: 'otoshikomi', x: -5600, y: 12400 },
  { day: 12, method: 'oyogase', x: 2000, y: 2100 },
];
for (const c of CASES) {
  const { v, ok } = fullGearVoyage(c);
  advanceVoyage(v, 900);
  const sonar = v.sonar ? v.sonar.data.reduce((a, b, i) => (a * 31 + b * (i + 1)) % 1000000007, 7) : 0;
  const side = (v.obs.side || []).reduce((a, r) => r.vals.reduce((x, b, i) => (x * 31 + b * (i + 1)) % 1000000007, a), 11);
  console.log(`${c.method.padEnd(10)} day ${String(c.day).padStart(2)} op ${ok}  sim ${simHash(v)}  core ${coreHash(v)}  sonar ${sonar}  side ${side}  hold ${v.hold.count ?? JSON.stringify(v.hold.counts && Object.keys(v.hold.counts).length)}`);
}
