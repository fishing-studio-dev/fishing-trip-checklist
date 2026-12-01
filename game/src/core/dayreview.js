// 今日の振り返り: after landing, the day's sea is read back — where the fish fed best anywhere on the map, and why.
// A pure function of (seed, day): it makes the day's sea afresh (not the one the player's catch has thinned), samples how well each
// school fed through the working hours (activityAt) and ranks the places. It is an answer sheet for after the day: the morning's
// candidates and the instruments never see it; a place becomes the player's own knowledge only when they save it as a mark.
import { SPECIES, FEEDING, PORT } from './data.js';
import { createWorld, activityAt, schoolCenter, schoolTotal, tidePhase, sunOf, baitShapeAt } from './world.js';
import { twilightAt, dayTimes } from './calendar.js';
import { placeLabel } from './reports.js';
import { zoneLuck } from './season.js';

// the list is two parts so that it teaches something: the best `maxNear` places within `nearM` of the port (the grounds a day's trip
// reaches) and the best `maxFar` places beyond it (the far sea, where the days are all or nothing); at most `perSpecies` of one fish in each
export const REVIEW = { minGapM: 1500, stepS: 900, windowS: 7200, minFish: 20, fishCap: 300, perSpecies: 2, nearM: 6500, maxNear: 3, maxFar: 2 };

const SIDE = { starting: '潮が動き出す時間', running: '潮がよく流れる時間', easing: '潮が緩み始める時間', slack: '潮止まりの前後' };
const TIDE_I = { slack: 0, starting: 1, running: 2, easing: 3 };

/** The groups of the sea: a school with its 子群れ counted as one place. */
function groupsOf(world) {
  const by = new Map();
  for (const s of world.schools) {
    const sp = SPECIES[s.species];
    if (!sp || sp.bait || sp.habit === 'burrow' || schoolTotal(s) < REVIEW.minFish) continue;
    const key = s.id.replace(/-c\d+$/, '');
    const g = by.get(key) || { body: null, total: 0 };
    if (!s.satellite) g.body = s;
    else if (!g.body) g.sat = g.sat || s;
    g.total += schoolTotal(s);
    by.set(key, g);
  }
  return [...by.values()].map((g) => ({ s: g.body || g.sat, total: g.total })).filter((g) => g.s);
}

/** What fed best in a 2-hour window, from the strongest of the rule-of-thumb things that happened to be right (at most two). */
function reasonOf(world, s, t, total) {
  const sp = SPECIES[s.species];
  const mood = s.mood && s.mood.id;
  if (mood === 'hot') {
    const far = Math.hypot(s.a.x - PORT.dock.x, s.a.y - PORT.dock.y) > 9000;
    return far ? '沖の群れで、潮に関係なく食いが立っていた。沖は当たり外れが大きい——理由ははっきりしない、自然相手だ。' : '潮に関係なく食いが立っていた。こういう日は理由がはっきりしない——自然相手だ。';
  }
  if (mood === 'contrary') return 'いつもとは逆の潮で食った。通説が外れる日もある。';
  const F = FEEDING[s.species] || FEEDING.aji;
  const c = schoolCenter(s, t);
  const out = [];
  const tp = tidePhase(world.cond, t, c.x, c.y);
  for (const [k, i] of Object.entries(TIDE_I)) {
    const w = tp[k] * F.tide[i];
    if (tp[k] > 0.5 && F.tide[i] >= 1.1) out.push({ w, text: `${SIDE[k]}（${sp.name}がよく食う局面）にあたった` });
    else if (k === 'slack' && tp.slack > 0.6 && F.tide[0] >= 1.1) out.push({ w, text: '潮の緩い時間に強い魚で、そこにあたった' });
  }
  const sun = sunOf(world);
  const tw = twilightAt({ rise: sun.sunrise, set: sun.sunset }, t);
  if (tw.dawn * F.dawn > 0.4) out.push({ w: tw.dawn * F.dawn * 1.4, text: '朝まずめにかかった' });
  if (tw.dusk * F.dusk > 0.4) out.push({ w: tw.dusk * F.dusk * 1.4, text: '夕まずめにかかった' });
  if (s.holdTo) out.push({ w: 1.3, text: '瀬の潮表（潮が当たる面）にベイトが溜まり、そこに付いていた' });
  if (s.nokkomi) out.push({ w: 1.2, text: '乗っ込みの時期で、浅いほうへ寄っていた' });
  const bait = s.follows && world.schools.find((q) => q.id === s.follows);
  if (bait && baitShapeAt(bait, t, world) === 'column') out.push({ w: 1.3, text: 'ベイトが底から立ち上がる柱になり、その足元に付いていた' });
  const dist = Math.hypot(c.x - PORT.dock.x, c.y - PORT.dock.y);
  const luck = zoneLuck(world.cond);
  if (luck.mode === 'far' && dist > 9000) out.push({ w: 0.9, text: '沖が当たる日だった' });
  if (luck.mode === 'near' && dist < 4000) out.push({ w: 0.9, text: '近海が当たる日だった' });
  if (mood === 'dull') return `食いは渋かったが、群れが大きかった（${Math.round(total)}尾ほど）。`;
  out.sort((a, b) => b.w - a.w);
  const top = out.filter((o) => o.w > 0.45).slice(0, 2);
  if (!top.length) return `はっきりした理由は見えない。群れが大きかった（${Math.round(total)}尾ほど）。`;
  return `${top.map((o) => o.text).join('。')}。`;
}

/**
 * The day's best places anywhere on the map. `opSpots`: where the player worked ([{x, y}]). Returns
 * {spots: [{x, y, species, name, place, fromT, toT, level, reason, distKm, nearestM}], mine}.
 */
export function dayReview(seed, day, { opSpots = [], hours = null } = {}) {
  const dt = dayTimes(day);
  const t0 = hours ? hours.depart : dt.depart;
  const t1 = hours ? hours.end : dt.end;
  const world = createWorld(seed, day, t0);
  const steps = [];
  for (let t = t0; t <= t1; t += REVIEW.stepS) steps.push(t);
  const win = Math.max(1, Math.round(REVIEW.windowS / REVIEW.stepS));
  const rows = [];
  for (const g of groupsOf(world)) {
    const s = g.s;
    const sz = SPECIES[s.species].sizes;
    const value = (sz.m ? sz.m.pricePerKg * sz.m.kg : 100) * Math.min(g.total, REVIEW.fishCap);
    const v = steps.map((t) => activityAt(world, s, t) * value);
    let best = -1;
    let at = 0;
    for (let i = 0; i + win <= v.length || i === 0; i++) {
      let sum = 0;
      for (let j = i; j < Math.min(v.length, i + win); j++) sum += v[j];
      if (sum > best) {
        best = sum;
        at = i;
      }
      if (i + win >= v.length) break;
    }
    const tm = steps[Math.min(steps.length - 1, at + Math.floor(win / 2))];
    rows.push({ g, score: best, from: steps[at], to: steps[Math.min(steps.length - 1, at + win - 1)], tm });
  }
  rows.sort((a, b) => b.score - a.score);
  const spots = [];
  for (const zone of ['near', 'far']) {
    const cap = zone === 'near' ? REVIEW.maxNear : REVIEW.maxFar;
    const inZone = [];
    for (const r of rows) {
      if (inZone.length >= cap) break;
      if (r.score <= 0) break;
      const c = schoolCenter(r.g.s, r.tm);
      const distM = Math.hypot(c.x - PORT.dock.x, c.y - PORT.dock.y);
      if ((distM <= REVIEW.nearM) !== (zone === 'near')) continue;
      if (spots.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < REVIEW.minGapM)) continue;
      if (inZone.filter((p) => p.species === r.g.s.species).length >= REVIEW.perSpecies) continue;
      const near = opSpots.length ? Math.min(...opSpots.map((o) => Math.hypot(o.x - c.x, o.y - c.y))) : null;
      const spot = {
        x: Math.round(c.x),
        y: Math.round(c.y),
        zone,
        species: r.g.s.species,
        name: SPECIES[r.g.s.species].name,
        place: placeLabel(c.x, c.y),
        fromT: r.from,
        toT: r.to,
        score: r.score,
        reason: reasonOf(world, r.g.s, r.tm, r.g.total),
        distKm: Math.round((distM / 1000) * 10) / 10,
        nearestM: near == null ? null : Math.round(near),
      };
      inZone.push(spot);
      spots.push(spot);
    }
  }
  // the words are by the day's own best place of the zone (the far sea is read against the far sea)
  for (const zone of ['near', 'far']) {
    const z = spots.filter((p) => p.zone === zone);
    const top = z.length ? z[0].score : 1;
    for (const p of z) p.level = p.score >= top * 0.7 ? '最もよく食った' : p.score >= top * 0.4 ? 'よく食った' : 'まずまず';
  }
  return { day, spots, mine: { worked: opSpots.length, hitTop: spots.length > 0 && spots.some((p) => p.nearestM != null && p.nearestM < REVIEW.minGapM) } };
}
