// 落とし込みのムラの測り方: how readily the sabiki takes bait ("ベイトの付き") and how readily the big fish take it ("大物の当たり")
// over the bait schools near the port, with the numbers in data.js and the same formulas as fishing.js.
//   node tools/otoprobe.mjs                      the distribution with the numbers as they are now
//   node tools/otoprobe.mjs half=0.012 ...       try other numbers (rateMax, half, bite, dens, pow, baitAct=0|1) without editing data.js
// Schools: seeds 77・101・2026, every other day 1, 3 .. 59 (3535 schools), 6・9・12 時, the near sea (x 0..3000, y 0..3000), 12 m from the school's centre.
import { createWorld, posesAt, densityAt, activityAt, schoolTotal, tidePhase } from '../src/core/world.js';
import { depthAt } from '../src/core/sea.js';
import { METHODS, BAIT_SHAPES } from '../src/core/data.js';

const m = METHODS.otoshikomi;
const sb = m.sabiki;
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')).map(([k, v]) => [k, Number(v)]));
const rateMax = arg.rateMax ?? sb.rateMax;
const half = arg.half ?? sb.half;
const biteMax = arg.bite ?? m.biteRateMax;
const densHalf = arg.dens ?? m.densityHalf;
const actPow = arg.pow ?? (m.actPow || 1);
const useBaitAct = (arg.baitAct ?? 1) === 1;

const q = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN;
};
const rows = [];
for (const seed of [77, 101, 2026]) {
  for (let day = 1; day <= 60; day += 2) {
    for (const hour of [6, 9, 12]) {
      const w = createWorld(seed, day, hour * 3600);
      const poses = posesAt(w, w.time);
      w.schools.forEach((s, i) => {
        if (!sb.species.includes(s.species) || schoolTotal(s) <= 0) return;
        const p = poses[i];
        if (!p || !(p.y <= 3000 && p.x >= 0 && p.x <= 3000)) return;
        const bottom = depthAt(p.x, p.y);
        const x = p.x + 12;
        const y = p.y;
        const bd = densityAt(w, x, y, p.z != null ? p.z : bottom - 5, poses, sb.species).total;
        const tp = tidePhase(w.cond, w.time, x, y);
        const stream = 1 + Math.min(1, tp.speed / sb.fastStream);
        const shapeK = p.shape && BAIT_SHAPES[p.shape] ? BAIT_SHAPES[p.shape].sabiki : 1;
        const baitAct = useBaitAct ? activityAt(w, s, w.time) : 1;
        const pd = densityAt(w, x, y, Math.max(1, bottom - m.offBottom), poses, m.targets);
        const best = pd.best != null ? w.schools[pd.best] : null;
        rows.push({ bd, stream, shapeK, baitAct, pd: pd.total, act: best ? activityAt(w, best, w.time) : 0 });
      });
    }
  }
}
const P = (rate, T) => 1 - Math.exp(-rate * T);
const report = (name, rate, T) => {
  const ps = rows.map((r) => P(rate(r), T));
  const waits = rows.map((r) => 1 / Math.max(1e-9, rate(r)));
  const pct = (f) => ((ps.filter(f).length / ps.length) * 100).toFixed(0) + '%';
  console.log(`${name} (${T}s)`.padEnd(22), 'n', rows.length, '| P<0.3', pct((v) => v < 0.3), '| P>0.9', pct((v) => v > 0.9), '| P q10/25/50/75/90', [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => q(ps, p).toFixed(2)).join(' '), '| wait s q25/50/75', [0.25, 0.5, 0.75].map((p) => Math.round(q(waits, p))).join(' '));
};
report('ベイトの付き', (r) => rateMax * r.stream * r.shapeK * r.baitAct * (r.bd / (r.bd + half)), sb.giveUp);
report('大物の当たり', (r) => biteMax * Math.pow(r.act, actPow) * (r.pd / (r.pd + densHalf)), m.baitLife);
const at = (dens, act) => (1 / (biteMax * Math.pow(act, actPow) * (dens / (dens + densHalf)))).toFixed(0);
console.log(`大物 1回あたりの待ち（密度1e-4）：食い気1 ${at(1e-4, 1)}秒 / 食い気0.5 ${at(1e-4, 0.5)}秒`);
