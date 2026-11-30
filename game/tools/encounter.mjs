// How often does a boat meet fish? For sea points in each distance band: distance to the nearest school a method could use.
import { createWorld, schoolTotal, schoolCenter } from '../src/core/world.js';
import { isLand, depthAt } from '../src/core/sea.js';
import { PORT } from '../src/core/data.js';
const groups = { アジ: ['aji'], 青物: ['buri', 'hiramasa', 'kanpachi'], マダイ: ['madai'], 'アジ+青物+マダイ+イサキ': ['aji', 'buri', 'hiramasa', 'kanpachi', 'madai', 'isaki'], 根魚: ['kasago', 'kijihata', 'akahata', 'oomonhata', 'ara', 'kue'] };
const bands = [['近海 0-4km', 0, 4000], ['中 4-9km', 4000, 9000], ['沖 9-18km', 9000, 18000], ['遠 18km+', 18000, 1e9]];
const pts = [];
for (let x = -10000; x <= 13000; x += 1500) for (let y = 800; y <= 35500; y += 1500) if (!isLand(x, y) && depthAt(x, y) > 6) pts.push([x, y]);
const acc = {};
let days = 0;
for (const seed of [77, 5]) for (let d = 7; d <= 66; d += 3) {
  days++;
  const w = createWorld(seed, d, 8 * 3600);
  const sch = w.schools.filter((s) => schoolTotal(s) >= 5).map((s) => ({ s, c: schoolCenter(s, w.time) }));
  for (const [x, y] of pts) {
    const dist = Math.hypot(x - PORT.dock.x, y - PORT.dock.y);
    const b = bands.find(([, lo, hi]) => dist >= lo && dist < hi)[0];
    for (const [gn, sp] of Object.entries(groups)) {
      let best = 1e9;
      for (const o of sch) if (sp.includes(o.s.species)) best = Math.min(best, Math.hypot(o.c.x - x, o.c.y - y) - 2 * o.s.sigmaH);
      (acc[`${b}|${gn}`] = acc[`${b}|${gn}`] || []).push(Math.max(0, best));
    }
  }
}
const med = (a) => { a.sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
const p25 = (a) => a[Math.floor(a.length * 0.25)];
console.log(`点までの、使える群れの縁への距離（m）。中央値／25%点（${days}日×${pts.length}点）`);
for (const [bn] of bands) console.log(bn.padEnd(12), Object.keys(groups).map((g) => { const a = acc[`${bn}|${g}`]; return `${g} ${Math.round(med(a))}/${Math.round(p25(a))}`; }).join('  '));
