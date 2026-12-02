// 流し方の検証AI（driftbot）: does the wind in the boat's drift make positioning too hard for a beginner?
// The boat drifts with tide + wind × windage (boat.js). A handline / 根魚 player stops a little up-drift of the school or
// the reef and drifts over it. Three players position before each pass (same targets, same days, same start times):
//   A「潮読み」  : D m up-current along the tide vector only (what the HUD 潮 chip shows)
//   B「流れ読み」: D m up-drift along tide + wind×windage (what the chart's yellow drift arrow shows once stopped)
//   C「風なし」  : the tide-only game — BOATS.*.windage set to 0 in this process — played as A
//   D「予想の線」: the game's drift aid (R9 段4): stops where driftStartFor() says (D = 'aid'), the line a ふつう/やさしい player sees
// The world's school truth is used only to pick the target and its centre (this measures positioning, not searching).
// Each pass: run to the point (movement assistance), stop, start, watch the chart; when the boat has drifted past the
// target (or wandered off / 15 min), retrieve and set up again from the then-current tide/drift.
//
// Usage (run inside game/):
//   node tools/driftbot.mjs run  [--seeds 77,5] [--days 61-120] [--hours 8,11,14] [--min 30] [--D 40,80,120,auto]
//                                [--boat skiff_1] [--methods handline,negyo] [--players A,B,C] [--shard 0/1] [--out file.jsonl] [--pairs 77:105,5:61-120]
//   node tools/driftbot.mjs report file.jsonl [more.jsonl ...]      (tables in Japanese, markdown)
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const C = new URL('../src/core/', import.meta.url).href;
const { createProfile, markDeparture } = await import(C + 'profile.js');
const V = await import(C + 'voyage.js');
const { schoolCenter, schoolPose, schoolTotal } = await import(C + 'world.js');
const { currentAt, windAt, STRUCTURES, depthAt, isLand } = await import(C + 'sea.js');
const { PROGRESSION, BOATS, METHODS } = await import(C + 'data.js');
const { driftStartFor: aidStart } = await import(C + 'boat.js');

const NOW = '2026-12-01T00:00:00.000Z';
const REEF_SP = ['kasago', 'kijihata', 'ara', 'oomonhata', 'akahata', 'kue'];
// the first sea's structures inside the small boat's zone (n3 lies at y 3800, outside it)
const NEGYO_SPOTS = ['k1', 'k2', 'k3', 'k4', 'n1', 'n2', 'g1', 'g2', 'g3', 'g4'];
const ORIG_WINDAGE = Object.fromEntries(Object.entries(BOATS).map(([k, b]) => [k, b.windage]));

function args() {
  const a = process.argv.slice(2);
  const o = { cmd: a[0] || 'run', files: [] };
  for (let i = 1; i < a.length; i++) {
    if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i];
    else o.files.push(a[i]);
  }
  return o;
}
const range = (s) => s.split(',').flatMap((p) => { const [a, b] = p.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, k) => a + k) : [a]; });

function newVoyage(seed, day, boat, level, at, hour) {
  const p = createProfile({ worldSeed: seed, now: NOW });
  p.day = day - 1;
  for (const k of Object.keys(p.methods)) p.methods[k].xp = PROGRESSION.xpTable[level - 1] || 0;
  p.boat.model = boat;
  const slots = boat === 'cruiser_2'
    ? { helm_sounder: 'sounder_es2', starboard_reel: 'reel_electric', port_reel: null }
    : { helm_sounder: 'sounder_es1', starboard_reel: 'reel_hand', port_reel: null };
  let n = 0;
  p.boat.slots = Object.fromEntries(Object.entries({ ...Object.fromEntries(BOATS[boat].slots.map((s) => [s.id, null])), ...slots }).map(([k, id]) => [k, id ? { uid: `b${++n}`, itemId: id } : null]));
  const v = V.createVoyage(markDeparture(p, NOW, null, { crew: 0 }), { radio: [], start: { x: at.x, y: at.y, heading: 0 } });
  v.world.time = hour * 3600;
  v.nextTrackT = v.world.time + 10;
  return v;
}

/** The day's targets (from the world's truth at the start hour; analysis only). */
function targetsOf(v, method, boat) {
  const t = v.world.time;
  const maxY = BOATS[boat].range.maxY || 1e9;
  const ok = (p) => p.y > 400 && p.y < maxY - 50 && !isLand(p.x, p.y) && depthAt(p.x, p.y) >= 10;
  if (method === 'handline') {
    return v.world.schools
      .filter((s) => s.species === 'aji' && schoolTotal(s) >= 60)
      .map((s) => ({ s, c: schoolCenter(s, t) }))
      .filter((o) => ok(o.c))
      .sort((a, b) => schoolTotal(b.s) - schoolTotal(a.s))
      .slice(0, 2)
      .map((o) => ({ kind: 'aji', id: o.s.id }));
  }
  return NEGYO_SPOTS.map((id) => STRUCTURES.find((q) => q.id === id)).filter((q) => q && ok(q)).map((q) => ({ kind: 'reef', id: q.id }));
}

/** Where the target is now, and its productive radius (m): 1 σ of the school (or of the reef's fish). */
function targetNow(v, tg) {
  if (tg.kind === 'aji') {
    const s = v.world.schools.find((x) => x.id === tg.id);
    const p = schoolPose(s, v.world.time, v.world);
    return { x: p.x, y: p.y, R: s.sigmaH * (p.hs || 1), z: p.bottom || depthAt(p.x, p.y) };
  }
  const q = STRUCTURES.find((x) => x.id === tg.id);
  const reef = v.world.schools.filter((s) => REEF_SP.includes(s.species) && Math.hypot(s.a.x - q.x, s.a.y - q.y) < 5);
  const R = reef.length ? Math.max(...reef.map((s) => s.sigmaH)) : q.r;
  return { x: q.x, y: q.y, R, z: depthAt(q.x, q.y) };
}

/** The vector the player lines up on: A/C the tide chip, B the drift arrow (tide + wind × windage). */
function aimVector(v, player, at) {
  const c = currentAt(v.world.cond, v.world.time, at.x, at.y);
  if (player !== 'B') return c;
  const w = windAt(v.world.cond, v.world.time);
  const k = V.boatModel(v).windage;
  return { x: c.x + w.x * k, y: c.y + w.y * k };
}

const step = (v, s) => V.advanceVoyage(v, s);

/** One session at one target for one player. Returns the metrics. */
function session({ seed, day, hour, boat, method, tg, player, D, minutes, level }) {
  for (const [k, w] of Object.entries(ORIG_WINDAGE)) BOATS[k].windage = player === 'C' ? 0 : w;
  try {
    const probe = newVoyage(seed, day, boat, level, { x: 1500, y: 600 }, hour);
    const t0Pos = targetNow(probe, tg);
    const v = newVoyage(seed, day, boat, level, t0Pos, hour);
    V.setMethod(v, method);
    const t0 = v.world.time;
    const end = t0 + minutes * 60;
    const dropSpeed = 1.2; // level 1 (data.js SKILL dropSpeed lerp(1.2, 1.7))
    const out = { seed, day, hour, boat, method, target: tg.id, player, D, wind: v.world.cond.windSpeed, tideAmp: v.world.cond.tideAmp, rough: !!(v.world.cond.weather && v.world.cond.weather.rough), passes: 0, miss: 0, inS: 0, wetS: 0, runS: 0, n: 0, kg: 0, minD: [], angle: [], driftSp: [], tideSp: [] };
    const n0 = v.hold.count;
    const kg0 = v.hold.kg;
    let guard = 0;
    while (v.world.time < end - 60 && guard++ < 60) {
      // ---- set up: read the vector, pick the point D up-stream of the target ----
      const tgt = targetNow(v, tg);
      const aim = aimVector(v, player, tgt);
      const sp = Math.hypot(aim.x, aim.y);
      const ux = sp > 0.005 ? aim.x / sp : 0;
      const uy = sp > 0.005 ? aim.y / sp : 1;
      // auto: the boat must still be up-stream when the rig reaches the bottom (stop ~25 s + drop), and start half a radius out
      let Dp = D === 'auto' ? Math.max(25, Math.min(200, sp * (25 + tgt.z / dropSpeed) + 0.5 * tgt.R)) : Number(D);
      let P = null;
      if (player === 'D') {
        // the aid: the game says where to stop so the drift carries the boat over the target
        const st = aidStart(V.boatModel(v), v.world.cond, v.world.time, tgt, tgt.R);
        if (st && !isLand(st.x, st.y) && depthAt(st.x, st.y) >= 8) P = { x: st.x, y: st.y };
      }
      for (let k = 0; k < 6 && !P; k++, Dp *= 0.7) {
        const q = { x: tgt.x - ux * Dp, y: tgt.y - uy * Dp };
        if (!isLand(q.x, q.y) && depthAt(q.x, q.y) >= 8) P = q;
      }
      if (!P) P = { x: tgt.x, y: tgt.y };
      const tr = v.world.time;
      if (Math.hypot(v.boat.x - P.x, v.boat.y - P.y) > 15 && V.routeTo(v, P).ok) for (let i = 0; i < 900 && v.autopilot; i++) step(v, 1);
      for (let i = 0; i < 60 && Math.abs(v.boat.speed) > METHODS[method].maxStartSpeed; i++) step(v, 1);
      if (!V.startOperation(v).ok) { step(v, 5); out.runS += v.world.time - tr; continue; }
      out.runS += v.world.time - tr;
      // ---- the pass: watch the chart ----
      const ts = v.world.time;
      let minD = Infinity;
      let lastD = Infinity;
      for (;;) {
        step(v, 1);
        const now = targetNow(v, tg);
        const dx = v.boat.x - now.x;
        const dy = v.boat.y - now.y;
        const d = Math.hypot(dx, dy);
        if (d < now.R) out.inS += 1;
        minD = Math.min(minD, d);
        const sog = Math.hypot(v.boat.vx, v.boat.vy);
        // past: down-drift of the target (along the yellow arrow) by more than its radius, and moving away
        const along = sog > 0.01 ? (dx * v.boat.vx + dy * v.boat.vy) / sog : 0;
        const past = v.world.time - ts > 30 && along > now.R + 10 && d > lastD;
        const off = v.world.time - ts > 30 && d > Dp + now.R + 60 && d > lastD;
        lastD = d;
        if (past || off || v.world.time - ts > 900 || v.world.time >= end || !V.isOperating(v)) break;
      }
      out.passes += 1;
      if (minD > tgt.R) out.miss += 1;
      out.minD.push(Math.round(minD));
      // the angle between what the chip shows and how the boat really drifts (deg)
      const c = currentAt(v.world.cond, v.world.time, tgt.x, tgt.y);
      const w = windAt(v.world.cond, v.world.time);
      const k = ORIG_WINDAGE[boat];
      const dr = { x: c.x + w.x * k, y: c.y + w.y * k };
      const cs = Math.hypot(c.x, c.y);
      const ds = Math.hypot(dr.x, dr.y);
      out.angle.push(cs > 0.01 && ds > 0.01 ? Math.round((Math.acos(Math.max(-1, Math.min(1, (c.x * dr.x + c.y * dr.y) / (cs * ds)))) * 180) / Math.PI) : null);
      out.driftSp.push(+ds.toFixed(3));
      out.tideSp.push(+cs.toFixed(3));
      if (V.isOperating(v) && v.op.state === 'running') V.stopOperation(v, 'player');
      for (let i = 0; i < 600 && V.isOperating(v); i++) step(v, 1);
      out.wetS += v.world.time - ts;
    }
    if (V.isOperating(v)) {
      if (v.op.state === 'running') V.stopOperation(v, 'player');
      for (let i = 0; i < 600 && V.isOperating(v); i++) step(v, 1);
    }
    out.n = v.hold.count - n0;
    out.kg = +(v.hold.kg - kg0).toFixed(2);
    out.sessS = v.world.time - t0;
    return out;
  } finally {
    for (const [k, w] of Object.entries(ORIG_WINDAGE)) BOATS[k].windage = w;
  }
}

function run(o) {
  const seeds = range(o.seeds || '77,5');
  const days = range(o.days || '61-120');
  const hours = range(o.hours || '8,11,14');
  const Ds = (o.D || '40,80,120,auto').split(',');
  const methods = (o.methods || 'handline,negyo').split(',');
  const boat = o.boat || 'skiff_1';
  const minutes = Number(o.min || 30);
  const level = Number(o.level || 1);
  const negyoPerDay = Number(o.negyo || 3);
  const [si, sn] = (o.shard || '0/1').split('/').map(Number);
  const outFile = o.out || 'driftbot.jsonl';
  let job = 0;
  const players = (o.players || 'A,B,C').split(',');
  const tStart = Date.now();
  // --pairs 77:105,5:61-70 runs just those (seed, day) pairs (to finish an interrupted run)
  const pairs = o.pairs ? o.pairs.split(',').flatMap((x) => { const [sd, ds] = x.split(':'); return range(ds).map((d) => [Number(sd), d]); }) : seeds.flatMap((sd) => days.map((d) => [sd, d]));
  for (const [seed, day] of pairs) {
    if (job++ % sn !== si) continue;
    const probe = newVoyage(seed, day, boat, level, { x: 1500, y: 600 }, 8);
    if (probe.world.cond.weather && probe.world.cond.weather.storm) {
      appendFileSync(outFile, JSON.stringify({ seed, day, storm: true, wind: probe.world.cond.windSpeed }) + '\n');
      continue;
    }
    for (const hour of hours) for (const method of methods) {
      const pv = newVoyage(seed, day, boat, level, { x: 1500, y: 600 }, hour);
      let tgs = targetsOf(pv, method, boat);
      if (method === 'negyo') tgs = Array.from({ length: Math.min(negyoPerDay, tgs.length) }, (_, k) => tgs[(day * 7 + hour + k * 3) % tgs.length]).filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
      for (const tg of tgs) for (const D of Ds) for (const player of players) {
        if ((player === 'D') !== (D === 'aid')) continue; // the aid player uses its own start point; the others a distance
        const r = session({ seed, day, hour, boat, method, tg, player, D, minutes, level });
        appendFileSync(outFile, JSON.stringify(r) + '\n');
      }
    }
    console.error(`seed ${seed} day ${day} done (${((Date.now() - tStart) / 1000).toFixed(0)} s)`);
  }
}

// ---------------- report ----------------
const BANDS = [['弱風 <3m/s', (w) => w < 3], ['中風 3〜6m/s', (w) => w >= 3 && w < 6], ['強風 ≥6m/s', (w) => w >= 6]];
const PL = { A: 'A 潮読み', B: 'B 流れ読み', C: 'C 風なし(潮だけ)' };
const median = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

function agg(rows) {
  const S = rows.reduce((a, r) => ({ n: a.n + r.n, kg: a.kg + r.kg, sess: a.sess + r.sessS, wet: a.wet + r.wetS, inS: a.inS + r.inS, passes: a.passes + r.passes, miss: a.miss + r.miss }), { n: 0, kg: 0, sess: 0, wet: 0, inS: 0, passes: 0, miss: 0 });
  return {
    k: rows.length,
    fph: S.n / (S.sess / 3600),
    kgph: S.kg / (S.sess / 3600),
    inPass: S.passes ? S.inS / S.passes / 60 : NaN, // min within radius per pass
    inShare: S.sess ? S.inS / S.sess : NaN, // share of the session over the target
    pph: S.passes / (S.sess / 3600),
    miss: S.passes ? S.miss / S.passes : NaN,
    minD: median(rows.flatMap((r) => r.minD)),
  };
}
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—');
const pct = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(0)}%` : '—');

function report(files) {
  const all = files.flatMap((fl) => readFileSync(fl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
  const storms = all.filter((r) => r.storm);
  const rows = all.filter((r) => !r.storm);
  const out = [];
  const days = new Map();
  for (const r of rows) days.set(`${r.seed}-${r.day}`, r.wind);
  out.push(`出漁できた日 ${days.size}（時化で出られない日 ${storms.length}）。風帯ごとの日数：${BANDS.map(([n, fn]) => `${n} ${[...days.values()].filter(fn).length}日`).join('、')}`);
  out.push('');
  for (const method of ['handline', 'negyo']) {
    const mr = rows.filter((r) => r.method === method);
    if (!mr.length) continue;
    const Ds = [...new Set(mr.map((r) => String(r.D)))];
    out.push(`### ${method === 'handline' ? '一本釣り（アジの群れ）' : '根魚釣り（根・漁礁）'}`);
    out.push('');
    // the best D per player and band (by fish / h)
    out.push('#### D（止まる距離）ごとの釣果（本/時）');
    out.push('');
    out.push(`| 風帯 | 打ち手 | ${Ds.map((d) => `D=${d}`).join(' | ')} |`);
    out.push(`|---|---|${Ds.map(() => '---:').join('|')}|`);
    const bestD = {};
    for (const [bn, fn] of BANDS) for (const p of ['A', 'B', 'C']) {
      const cells = Ds.map((d) => agg(mr.filter((r) => fn(r.wind) && r.player === p && String(r.D) === d)));
      const bi = cells.reduce((bi, c, i) => (c.fph > cells[bi].fph ? i : bi), 0);
      bestD[`${bn}|${p}`] = Ds[bi];
      out.push(`| ${bn} | ${PL[p]} | ${cells.map((c, i) => (i === bi ? `**${f(c.fph)}**` : f(c.fph))).join(' | ')} |`);
    }
    out.push('');
    const table = (title, pick) => {
      out.push(`#### ${title}`);
      out.push('');
      out.push('| 風帯 | 打ち手 | D | 本/時 | kg/時 | 1回の流しで範囲内にいた時間(分) | 範囲内の割合 | 流し直し/時 | 一度も範囲に入らない流し | 最接近距離の中央値(m) | セッション数 |');
      out.push('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
      for (const [bn, fn] of BANDS) for (const p of ['A', 'B', 'C']) {
        const d = pick(bn, p);
        const a = agg(mr.filter((r) => fn(r.wind) && r.player === p && String(r.D) === d));
        out.push(`| ${bn} | ${PL[p]} | ${d} | ${f(a.fph)} | ${f(a.kgph)} | ${f(a.inPass, 2)} | ${pct(a.inShare)} | ${f(a.pph)} | ${pct(a.miss)} | ${f(a.minD, 0)} | ${a.k} |`);
      }
      out.push('');
    };
    table('各打ち手が風帯ごとに一番よいDを選んだとき', (bn, p) => bestD[`${bn}|${p}`]);
    if (Ds.includes('auto')) table('D=auto（流れの速さ×(停止＋仕掛けが底に着くまで)＋半径の半分）', () => 'auto');
    // A vs B gap and C vs B at auto and at best
    out.push('#### 潮だけ読む初心者の損（Aの本/時 ÷ Bの本/時）と、風なしの海（C ÷ B）');
    out.push('');
    out.push('| 風帯 | A/B（各自最良D） | C/B（各自最良D） | A/B（D=auto） | C/B（D=auto） | 潮と実際の流れの角度（中央値） | 実際の流れ/潮の速さ（中央値） |');
    out.push('|---|---:|---:|---:|---:|---:|---:|');
    for (const [bn, fn] of BANDS) {
      const g = (p, d) => agg(mr.filter((r) => fn(r.wind) && r.player === p && String(r.D) === d)).fph;
      const best = (p) => g(p, bestD[`${bn}|${p}`]);
      const angles = mr.filter((r) => fn(r.wind) && r.player === 'B').flatMap((r) => r.angle);
      const ratio = mr.filter((r) => fn(r.wind) && r.player === 'B').flatMap((r) => r.tideSp.map((t, i) => (t > 0.01 ? r.driftSp[i] / t : null)));
      out.push(`| ${bn} | ${pct(best('A') / best('B'))} | ${pct(best('C') / best('B'))} | ${Ds.includes('auto') ? pct(g('A', 'auto') / g('B', 'auto')) : '—'} | ${Ds.includes('auto') ? pct(g('C', 'auto') / g('B', 'auto')) : '—'} | ${f(median(angles), 0)}° | ${f(median(ratio), 2)} |`);
    }
    out.push('');
    // by the angle between the tide chip and the real drift (each slot's median over its passes; the same sea for A/B/C)
    const dRef = Ds.includes('auto') ? 'auto' : Ds[0];
    const slotKey = (r) => `${r.seed}|${r.day}|${r.hour}|${r.target}|${r.D}`;
    const slotAngle = new Map();
    for (const r of mr) if (r.player === 'B') slotAngle.set(slotKey(r), median(r.angle));
    const ANG = [['<15°', (a) => a < 15], ['15〜40°', (a) => a >= 15 && a < 40], ['≥40°', (a) => a >= 40]];
    out.push(`#### 潮のチップと実際の流れのずれ（角度）ごと（D=${dRef}・全風帯）`);
    out.push('');
    out.push('| 角度 | 時間帯の割合 | A 本/時 | B 本/時 | C 本/時 | A/B | A 範囲内の割合 | B 範囲内の割合 | A 外れた流し | B 外れた流し |');
    out.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    const refRows = mr.filter((r) => String(r.D) === dRef);
    for (const [an, fn] of ANG) {
      const sel = (p) => refRows.filter((r) => r.player === p && fn(slotAngle.get(slotKey(r)) ?? NaN));
      const [a, b, c] = ['A', 'B', 'C'].map((p) => agg(sel(p)));
      out.push(`| ${an} | ${pct(sel('B').length / Math.max(1, refRows.filter((r) => r.player === 'B').length))} | ${f(a.fph)} | ${f(b.fph)} | ${f(c.fph)} | ${pct(a.fph / b.fph)} | ${pct(a.inShare)} | ${pct(b.inShare)} | ${pct(a.miss)} | ${pct(b.miss)} |`);
    }
    out.push('');
  }
  // R9 段4: the drift aid (D) against reading the real drift by yourself (B, auto distance)
  const dRows = rows.filter((r) => r.player === 'D' && r.method === 'negyo');
  if (dRows.length) {
    out.push('### 予想の線を使う人（D）と流れ読み（B・自動）：根魚釣り');
    out.push('| 風 | D の釣果/時 | B の釣果/時 | D÷B |');
    out.push('| --- | ---: | ---: | ---: |');
    for (const [bn, fn] of BANDS) {
      const d = agg(dRows.filter((r) => fn(r.wind)));
      const b = agg(rows.filter((r) => r.method === 'negyo' && r.player === 'B' && String(r.D) === 'auto' && fn(r.wind)));
      out.push(`| ${bn} | ${f(d.fph)} | ${f(b.fph)} | ${pct(d.fph / b.fph)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

const o = args();
if (o.cmd === 'run') run(o);
else if (o.cmd === 'report') {
  const txt = report(o.files);
  if (o.out) writeFileSync(o.out, txt);
  console.log(txt);
}
