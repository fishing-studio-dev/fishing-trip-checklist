// 試遊AI: a boat that searches the way a player does — it runs search lines over an area and decides only from the sounder
// picture (each ping's fish echo strength and depth), never from the fish state. When it has searched an area it goes back to
// the strongest reaction it saw and fishes it (handline) for a while. The fish state is read only afterwards, to label what
// each reaction was. Reports per area: how much of the run showed any reaction, how far apart the reactions were, how long
// until the first small / medium / big one, the best one, and the catch at it.
// Usage: node tools/playbot.mjs [days=61,64,67,70,82,85] [seed=77] [searchMin=30] [fishMin=30]
const C = new URL('../src/core/', import.meta.url).href;
const { createProfile, markDeparture } = await import(C + 'profile.js');
const V = await import(C + 'voyage.js');
const { schoolCenter, schoolTotal } = await import(C + 'world.js');
const { isLand, depthAt } = await import(C + 'sea.js');
const { PROGRESSION } = await import(C + 'data.js');

const NOW = '2026-12-01T00:00:00.000Z';
export const AREAS = [
  { id: '近海・北の瀬', x: 2000, y: 2300 },
  { id: '中・7km', x: 2600, y: 7000 },
  { id: '北の島の南', x: 1800, y: 12000 },
  { id: '北の島より北', x: 2200, y: 19000 },
  { id: '沖・24km', x: 300, y: 24000 },
  { id: '遠・沖の大島の東', x: -1500, y: 29000 },
];
export const CLASS = [['小', 0.1], ['中', 0.3], ['大', 0.6]];

function voyageAt(seed, day, at, level) {
  const p = createProfile({ worldSeed: seed, now: NOW });
  p.day = day - 1;
  for (const k of Object.keys(p.methods)) p.methods[k].xp = PROGRESSION.xpTable[level - 1] || 0;
  p.boat.model = 'cruiser_2';
  const slots = { helm_sounder: 'sounder_es2', starboard_reel: 'reel_electric', port_reel: 'reel_electric', rod_rack: 'rod_jg1' };
  let n = 0;
  p.boat.slots = Object.fromEntries(Object.entries(slots).map(([k, id]) => [k, id ? { uid: `b${++n}`, itemId: id } : null]));
  const v = V.createVoyage(markDeparture(p, NOW, null, { crew: 0 }), { radio: [], start: { x: at.x, y: at.y, heading: 0 } });
  v.world.time = 7 * 3600;
  return v;
}

/** Search lines: a square of `side` m around the centre, legs `gap` m apart (north–south). */
function legs(at, side = 2400, gap = 400) {
  const out = [];
  for (let x = at.x - side / 2, k = 0; x <= at.x + side / 2; x += gap, k++) {
    const a = { x, y: at.y - side / 2 };
    const b = { x, y: at.y + side / 2 };
    out.push(...(k % 2 ? [b, a] : [a, b]));
  }
  return out.filter((p) => !isLand(p.x, p.y) && depthAt(p.x, p.y) > 8);
}

/** Label a reaction afterwards (analysis only): the school whose centre is nearest, within 2.5 sigma. */
function label(v, r) {
  let best = null;
  let bd = 1e9;
  for (const s of v.world.schools) {
    if (schoolTotal(s) <= 0) continue;
    const c = schoolCenter(s, r.t);
    const d = Math.hypot(c.x - r.x, c.y - r.y) / Math.max(30, s.sigmaH);
    if (d < bd) { bd = d; best = s; }
  }
  return best && bd < 2.5 ? best.species : '?';
}

export function searchArea(seed, day, at, { searchMin = 30, fishMin = 30, level = 3 } = {}) {
  const v = voyageAt(seed, day, at, level);
  V.setMethod(v, 'handline');
  const t0 = v.world.time;
  const end = t0 + searchMin * 60;
  let run = 0;
  let any = 0;
  let cols = 0;
  let lastX = v.boat.x;
  let lastY = v.boat.y;
  let seen = v.obs.pingCount;
  const reactions = []; // a run of pings with a fish echo: {x, y, t, peak, depth, bottom, len}
  let cur = null;
  const first = {};
  for (const p of legs(at)) {
    if (v.world.time >= end) break;
    if (!V.routeTo(v, p).ok) continue;
    for (let i = 0; i < 3000 && v.autopilot && v.world.time < end; i++) {
      V.advanceVoyage(v, 1);
      run += Math.hypot(v.boat.x - lastX, v.boat.y - lastY);
      lastX = v.boat.x;
      lastY = v.boat.y;
      const fresh = v.obs.pingCount - seen;
      seen = v.obs.pingCount;
      for (const col of v.obs.cols.slice(-Math.min(fresh, v.obs.cols.length))) {
        cols++;
        const f = col.maxFish;
        if (f >= CLASS[0][1]) {
          any++;
          for (const [name, th] of CLASS) if (f >= th && first[name] == null) first[name] = (col.t - t0) / 60;
          if (!cur) cur = { x: col.x, y: col.y, t: col.t, peak: f, depth: col.fishZ, bottom: col.bottomCenter, len: 0 };
          cur.len++;
          if (f > cur.peak) Object.assign(cur, { x: col.x, y: col.y, t: col.t, peak: f, depth: col.fishZ, bottom: col.bottomCenter });
        } else if (cur) {
          reactions.push(cur);
          cur = null;
        }
      }
    }
  }
  if (cur) reactions.push(cur);
  for (const r of reactions) r.sp = label(v, r);
  const best = reactions.slice().sort((a, b) => b.peak - a.peak)[0];
  let catchN = 0;
  let catchKg = 0;
  if (best && fishMin > 0) {
    if (V.routeTo(v, best).ok) for (let i = 0; i < 1500 && v.autopilot; i++) V.advanceVoyage(v, 1);
    V.setHelm(v, { throttle: V.boatModel(v).steps.stop, rudder: 0 });
    V.advanceVoyage(v, 40);
    const st = V.startOperation(v);
    if (!st.ok && process.env.PLAYBOT_DEBUG) console.log('cannot fish:', st.reason || st.error, Math.round(v.boat.x), Math.round(v.boat.y));
    if (st.ok) {
      const n0 = v.hold.count;
      const kg0 = v.hold.kg;
      V.advanceVoyage(v, fishMin * 60);
      catchN = v.hold.count - n0;
      catchKg = v.hold.kg - kg0;
    }
  }
  const counts = Object.fromEntries(CLASS.map(([n, th], k) => [n, reactions.filter((r) => r.peak >= th && (k === CLASS.length - 1 || r.peak < CLASS[k + 1][1])).length]));
  return { area: at.id, day, km: run / 1000, cols, anyShare: cols ? any / cols : 0, reactions: reactions.length, counts, first, best, catchN, catchKg, species: [...new Set(reactions.map((r) => r.sp))] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const days = (process.argv[2] || '61,64,67,70,82,85').split(',').map(Number);
  const seed = Number(process.argv[3] || 77);
  const searchMin = Number(process.argv[4] || 30);
  const fishMin = Number(process.argv[5] || 30);
  const f1 = (x) => (x == null ? '—' : x.toFixed(0));
  console.log(`試遊AI：各地で${searchMin}分の探索（2.4km四方・400m間隔の線）→いちばん強い反応で一本釣り${fishMin}分。seed ${seed}, 日 ${days.join(',')}`);
  console.log('場所'.padEnd(14), '走った km', '反応のある割合', '反応の数(小/中/大)', '最初の 小/中/大(分)', '最良の反応', '釣果(本/kg)');
  for (const at of AREAS) {
    for (const d of days) {
      const r = searchArea(seed, d, at, { searchMin, fishMin });
      const b = r.best ? `${r.best.peak.toFixed(2)} ${r.best.sp} 水深${f1(r.best.bottom)}m 魚${f1(r.best.depth)}m` : 'なし';
      console.log(at.id.padEnd(14), String(r.km.toFixed(1)).padStart(5), `${(r.anyShare * 100).toFixed(0)}%`.padStart(6), `${r.reactions}(${r.counts['小']}/${r.counts['中']}/${r.counts['大']})`.padStart(14), `${f1(r.first['小'])}/${f1(r.first['中'])}/${f1(r.first['大'])}`.padStart(12), `d${d}`, b.padEnd(28), `${r.catchN}本 ${r.catchKg.toFixed(1)}kg`, r.species.join(','));
    }
  }
}

const METHOD_OF = { aji: 'handline', isaki: 'handline', masaba: 'handline', madai: 'jigging', buri: 'jigging', hiramasa: 'jigging', kanpachi: 'jigging', sawara: 'jigging', yokowa: 'jigging', kasago: 'negyo', kijihata: 'negyo', ara: 'negyo', oomonhata: 'negyo', akahata: 'negyo', kue: 'negyo' };
export const methodFor = (sp) => METHOD_OF[sp] || null;

/**
 * Fishing the way a player does: run the search lines; on a reaction of at least `minPeak`, go back to its peak at once and
 * fish there (handline) until `giveUpMin` minutes pass without a fish, then go on searching. Over `budgetMin` minutes.
 * Returns the catch, the time spent searching vs fishing, and each stop (reaction strength, label, fish caught, minutes).
 */
export function fishArea(seed, day, at, { budgetMin = 120, minPeak = 0.3, giveUpMin = 12, level = 3 } = {}) {
  const v = voyageAt(seed, day, at, level);
  V.setMethod(v, 'handline');
  const t0 = v.world.time;
  const end = t0 + budgetMin * 60;
  let seen = v.obs.pingCount;
  let fishS = 0;
  const stops = [];
  const lines = legs(at);
  let li = 0;
  while (v.world.time < end && li < lines.length * 3) {
    const p = lines[li++ % lines.length];
    if (!V.routeTo(v, p).ok) continue;
    let hit = null;
    for (let i = 0; i < 3000 && v.autopilot && v.world.time < end && !hit; i++) {
      V.advanceVoyage(v, 1);
      const fresh = v.obs.pingCount - seen;
      seen = v.obs.pingCount;
      for (const col of v.obs.cols.slice(-Math.min(fresh, v.obs.cols.length))) if (col.maxFish >= minPeak && (!hit || col.maxFish > hit.peak)) hit = { x: col.x, y: col.y, t: col.t, peak: col.maxFish, h: col.fishZ != null ? col.bottomCenter - col.fishZ : null };
    }
    if (!hit) continue;
    // a little further on the peak may be stronger: run on 60 m and keep the best, then go back to it
    V.advanceVoyage(v, 8);
    for (const col of v.obs.cols.slice(-6)) if (col.maxFish > hit.peak) Object.assign(hit, { x: col.x, y: col.y, t: col.t, peak: col.maxFish, h: col.fishZ != null ? col.bottomCenter - col.fishZ : null });
    hit.sp = label(v, hit);
    // a skilled reader tells the kind of fish from the picture (the game's echo shapes); the label stands for that skill
    const m = methodFor(hit.sp);
    if (!m) continue;
    V.setMethod(v, m);
    if (V.routeTo(v, hit).ok) for (let i = 0; i < 600 && v.autopilot; i++) V.advanceVoyage(v, 1);
    V.setHelm(v, { throttle: V.boatModel(v).steps.stop, rudder: 0 });
    V.advanceVoyage(v, 20);
    if (!V.startOperation(v).ok) continue;
    const s0 = v.world.time;
    const n0 = v.hold.count;
    const kg0 = v.hold.kg;
    let lastFishT = s0;
    let lastN = n0;
    while (v.world.time < end && v.world.time - lastFishT < giveUpMin * 60) {
      V.advanceVoyage(v, 30);
      if (v.hold.count > lastN) { lastN = v.hold.count; lastFishT = v.world.time; }
    }
    V.stopOperation(v);
    for (let i = 0; i < 300 && V.isOperating(v); i++) V.advanceVoyage(v, 1);
    fishS += v.world.time - s0;
    stops.push({ peak: hit.peak, sp: hit.sp, h: hit.h, n: v.hold.count - n0, kg: v.hold.kg - kg0, min: (v.world.time - s0) / 60 });
    seen = v.obs.pingCount;
  }
  return { area: at.id, day, n: v.hold.count, kg: v.hold.kg, good: v.events.filter((e) => e.type === 'goodEcho').length, big: v.bigCatches.length, hours: (v.world.time - t0) / 3600, fishMin: fishS / 60, searchMin: (v.world.time - t0 - fishS) / 60, stops };
}

if (import.meta.url === `file://${process.argv[1]}` && process.env.PLAYBOT_FISH) {
  const days = (process.argv[2] || '61,64,67,70,82,85').split(',').map(Number);
  const seed = Number(process.argv[3] || 77);
  const heights = [];
  const out = [];
  const say = (...x) => out.push(x.join(' '));
  say('\n試遊AI（釣り）：反応0.3以上で止まり、反応の魚に合う漁法（一本釣り・ジギング・根魚釣り）で釣る。12分釣れなければ次へ。各地120分。');
  for (const at of AREAS) {
    const rows = days.map((d) => fishArea(seed, d, at));
    for (const r of rows) for (const st of r.stops) if (st.h != null && st.peak >= 0.5 && st.sp !== '?') heights.push(st);
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    const stopN = rows.reduce((a, r) => a + r.stops.length, 0);
    const good = rows.reduce((a, r) => a + r.stops.filter((s) => s.n > 0).length, 0);
    say(at.id.padEnd(14), `釣果 ${(sum('n') / rows.length).toFixed(0)}本/${(sum('kg') / rows.length).toFixed(1)}kg（2時間）`, `探す ${(sum('searchMin') / rows.length).toFixed(0)}分・釣る ${(sum('fishMin') / rows.length).toFixed(0)}分`, `止まった ${stopN}回（釣れた ${good}回）`, rows.map((r) => r.stops.map((s) => `${s.sp}${s.peak.toFixed(1)}:${s.n}`).join(' ')).join(' | ').slice(0, 260));
  }
  // 反応の高さ（底から魚まで）ごとの、1分あたりの釣果（反応0.5以上の、魚の種類のわかるもの。根魚は除く）
  const rate = (arr) => (arr.reduce((a, b) => a + b.n, 0) / Math.max(1, arr.reduce((a, b) => a + b.min, 0))).toFixed(2);
  const pel = heights.filter((x) => !['kasago', 'kijihata', 'ara', 'oomonhata', 'akahata', 'kue'].includes(x.sp));
  const hi = pel.filter((x) => x.h >= 5);
  const lo = pel.filter((x) => x.h < 5);
  say(`反応の高さ：底から5m以上 ${hi.length}回 ${rate(hi)}本/分、5m未満 ${lo.length}回 ${rate(lo)}本/分`);
  // 底の近くにいる魚（アジ・マダイ・イサキ）だけ：浮いているほど食いが立っているはず
  const low = pel.filter((x) => ['aji', 'madai', 'isaki'].includes(x.sp));
  const bands = [[0, 3], [3, 6], [6, 10], [10, 999]];
  say('底の近くの魚（アジ・マダイ・イサキ）の高さ別：', bands.map(([a, b]) => { const g = low.filter((x) => x.h >= a && x.h < b); return `${a}〜${b === 999 ? '' : b}m ${g.length}回 ${rate(g)}本/分`; }).join('、'));
  // 段3の測り方（PLAN_R9 段2）：底の近くの魚で、底から3m以上浮いた反応の1分あたり釣果 ≧ 3m未満の3倍
  const nearLow = (g) => g.reduce((a, b) => a + b.n, 0) / Math.max(1, g.reduce((a, b) => a + b.min, 0));
  const up = low.filter((x) => x.h >= 3);
  const dn = low.filter((x) => x.h < 3);
  const ratio = nearLow(up) / Math.max(0.005, nearLow(dn));
  console.log(`段3の測り方：底の近くの魚（アジ・マダイ・イサキ）で、底から3m以上 ${up.length}回 ${nearLow(up).toFixed(2)}本/分、3m未満 ${dn.length}回 ${nearLow(dn).toFixed(2)}本/分 → 比 ${ratio.toFixed(1)}（目標≧3）${ratio >= 3 ? '○' : '×'}`);
  for (const l of out) console.log(l);
}
