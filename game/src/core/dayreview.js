// 今日の振り返り: after landing, the day's sea is read back — where the fish fed best anywhere on the map, and why.
// A pure function of (seed, day): it makes the day's sea afresh (not the one the player's catch has thinned), samples how well each
// school fed through the working hours (activityAt) and ranks the places. It is an answer sheet for after the day: the morning's
// candidates and the instruments never see it; a place becomes the player's own knowledge only when they save it as a mark.
import { SPECIES, FEEDING, PORT, METHODS } from './data.js';
import { createWorld, activityAt, schoolCenter, schoolTotal, tidePhase, sunOf, baitShapeAt } from './world.js';
import { twilightAt, dayTimes } from './calendar.js';
import { placeLabel } from './reports.js';
import { zoneLuck } from './season.js';
import { compass8 } from './sea.js';

// the list is two parts so that it teaches something: the best `maxNear` places within `nearM` of the port (the grounds a day's trip
// reaches) and the best `maxFar` places beyond it (the far sea, where the days are all or nothing); at most `perSpecies` of one fish in each
export const REVIEW = { minGapM: 1500, stepS: 900, windowS: 7200, minFish: 20, fishCap: 300, perSpecies: 2, nearM: 6500, maxNear: 3, maxFar: 2 };

const SIDE = { starting: '潮が動き出す時間', running: '潮がよく流れる時間', easing: '潮が緩み始める時間', slack: '潮止まりの前後' };
const TIDE_I = { slack: 0, starting: 1, running: 2, easing: 3 };

/** The groups of the sea: a school with its 子群れ counted as one place. */
function groupsOf(world, minFish = REVIEW.minFish, { bait = false, burrow = false } = {}) {
  const by = new Map();
  for (const s of world.schools) {
    const sp = SPECIES[s.species];
    if (!sp || (sp.bait && !bait) || (sp.habit === 'burrow' && !burrow) || schoolTotal(s) < minFish) continue;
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

// ---------------------------------------------------------------- 操業ごとの答え合わせ（PLAN_R15 段2）
// After landing, each operation of the day is read back on its own: was there a school the gear could reach, and was it feeding in
// those hours? Built from the day's sea made afresh (like dayReview): the school's real state is used here, after the day, and never
// on the sea or in the morning's candidates.
export const OPREVIEW = { minFish: 5, stepS: 300, reachM: { default: 120, troll: 250, longline: 150 }, goodA: 0.9, fairA: 0.5, nearListM: 2000, smallSchool: 30, fastStream: 0.38, maxLines: 3 };

const TIDE_KEYS = ['slack', 'starting', 'running', 'easing'];

/** Distance (m) from a point to the segment a-b. */
function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * u), p.y - (a.y + dy * u));
}

/** The mean feeding activity of a school over [t0, t1] (a sample every `stepS`, at least one). */
function meanActivity(world, s, t0, t1) {
  const ts = [];
  for (let t = t0; t <= t1; t += OPREVIEW.stepS) ts.push(t);
  if (!ts.length) ts.push((t0 + t1) / 2);
  return ts.reduce((a, t) => a + activityAt(world, s, t), 0) / ts.length;
}

const roundTo = (v, step) => Math.round(v / step) * step;

/**
 * One operation read back: { id, verdict: 'good' | 'fair' | 'dull' | 'empty', head, lines }. `world` is the day's sea made afresh.
 */
function reviewOne(world, log, groups, baitGroups) {
  const method = METHODS[log.methodId] || METHODS.handline;
  const targets = new Set(method.targets || [method.target]);
  const reach = log.methodId === 'troll' ? OPREVIEW.reachM.troll : log.methodId === 'longline' ? OPREVIEW.reachM.longline : OPREVIEW.reachM.default;
  const tm = (log.startT + log.endT) / 2;
  const a = log.start;
  const b = log.end || log.start;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const near = (list) =>
    list
      .map((g) => {
        const c = schoolCenter(g.s, tm);
        return { g, c, d: distToSegment(c, a, b), reach: reach + (g.s.r || 0) };
      })
      .sort((p, q) => p.d - q.d);
  const mine = near(groups.filter((g) => targets.has(g.s.species)));
  const reachable = mine.filter((m) => m.d <= m.reach);
  const lines = [];
  const baitLine = () => {
    if (log.methodId !== 'otoshikomi') return null;
    const baitReach = near(baitGroups).some((m) => m.d <= m.reach);
    return baitReach ? null : 'サビキに付くベイトが、この流しにはいませんでした';
  };
  let verdict;
  let head;
  if (!reachable.length) {
    verdict = 'empty';
    head = '魚がいない所でした';
    const n = mine[0];
    if (!n || n.d > OPREVIEW.nearListM) lines.push('近くには狙いの魚の群れはいませんでした');
    else lines.push(`いちばん近い${SPECIES[n.g.s.species].name}の群れは${compass8(n.c.x - mid.x, n.c.y - mid.y)}へ約${roundTo(n.d, 50)}m`);
    if (log.methodId === 'otoshikomi') {
      const bl = baitLine();
      lines.push(bl || 'ベイトはいましたが、下に食う魚がいませんでした');
    }
    if (log.sounder && log.sounder.echoRatio >= 0.3) lines.push('魚探の反応は、狙いと違う魚かベイトでした');
  } else {
    // the (up to) two biggest schools in reach: the one that fed best is the main one
    const top = reachable.sort((p, q) => q.g.total - p.g.total).slice(0, 2).map((m) => ({ ...m, A: meanActivity(world, m.g.s, log.startT, log.endT) }));
    top.sort((p, q) => q.A - p.A);
    const main = top[0];
    const s = main.g.s;
    const A = main.A;
    if (A >= OPREVIEW.goodA) {
      verdict = 'good';
      head = 'よく食う時間に、群れの上にいました';
    } else if (A >= OPREVIEW.fairA) {
      verdict = 'fair';
      head = '群れの上にいました。食いはふつうでした';
    } else {
      verdict = 'dull';
      head = '群れはいましたが、食いが渋い時間でした';
    }
    const sp = SPECIES[s.species];
    const F = FEEDING[s.species] || FEEDING.aji;
    const c = main.c;
    const mood = s.mood && s.mood.id;
    const tp = tidePhase(world.cond, tm, c.x, c.y);
    const moodLine = mood === 'hot' ? 'この群れは今日、潮に関係なくよく食いました（理由ははっきりしない日です）' : mood === 'contrary' ? 'この群れは今日、いつもと逆の潮で食っていました（通説が外れる日）' : mood === 'dull' ? 'この群れは今日、一日じゅう渋い群れでした。場所の選びは合っています' : null;
    if (moodLine) lines.push(moodLine);
    else {
      let k = 'slack';
      for (const key of TIDE_KEYS) if (tp[key] > tp[k]) k = key;
      const val = F.tide[TIDE_I[k]];
      if (val >= 1.1) lines.push(`${SIDE[k]}で、${sp.name}がよく食う局面でした`);
      else if (val <= 0.6) {
        const best = TIDE_KEYS.reduce((bk, key) => (F.tide[TIDE_I[key]] > F.tide[TIDE_I[bk]] ? key : bk), 'slack');
        lines.push(`${SIDE[k]}で、${sp.name}が食いにくい局面でした。${SIDE[best]}に合わせると変わります`);
      }
    }
    const sun = sunOf(world);
    const tw = twilightAt({ rise: sun.sunrise, set: sun.sunset }, tm);
    if (tw.dawn * F.dawn > 0.4) lines.push('朝まずめにかかりました');
    if (tw.dusk * F.dusk > 0.4) lines.push('夕まずめにかかりました');
    const wt = world.cond.waterTemp;
    if (wt != null && (wt < F.temp[0] || wt > F.temp[1])) lines.push(`水温${wt.toFixed(1)}℃は、${sp.name}には${wt < F.temp[0] ? '低め' : '高め'}でした`);
    if (world.cond.afterRough && ['bottom', 'reef', 'burrow'].includes(sp.habit)) lines.push('時化のあとで、底の魚は動きが鈍い日でした');
    if (!moodLine && tp.speed > OPREVIEW.fastStream && F.fast < 1) lines.push(`潮が速すぎて、${sp.name}は食いにくい時間でした`);
    const bl = baitLine();
    if (bl) lines.push(bl);
    if (main.g.total < OPREVIEW.smallSchool) lines.push('群れが小さく、数は伸びにくい所でした');
  }
  const out = lines.slice(0, OPREVIEW.maxLines);
  if (!out.length) out.push('はっきりした理由は見えません。自然相手です');
  if (log.released > 0) out.push(`魚倉に入らず${log.released}尾をリリースしました`);
  return { id: log.id, verdict, head, lines: out };
}

/**
 * Each operation of the day read back: [{ id, verdict, head, lines }], in the order of `logs`. A pure function of (seed, day, logs):
 * the day's sea is made once, afresh. `hours`: the night trip's hours, when the voyage was one.
 */
export function opReviews(seed, day, logs, { hours = null } = {}) {
  if (!logs || !logs.length) return [];
  const t0 = hours ? hours.depart : dayTimes(day).depart;
  const world = createWorld(seed, day, t0);
  const groups = groupsOf(world, OPREVIEW.minFish, { burrow: true });
  const baitIds = new Set(METHODS.otoshikomi.sabiki.species);
  const baitGroups = groupsOf(world, OPREVIEW.minFish, { bait: true, burrow: true }).filter((g) => baitIds.has(g.s.species));
  return logs.map((log) => reviewOne(world, log, groups, baitGroups));
}
