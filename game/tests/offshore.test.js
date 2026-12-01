// 沖の旨味と当たり外れ・沖の情報
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, schoolTotal } from '../src/core/world.js';
import { zoneLuck, dayPlan } from '../src/core/season.js';
import { makeDayConditions } from '../src/core/sea.js';
import { briefingReports, radioReports } from '../src/core/reports.js';
import { OFFSHORE, PORT, PEERS } from '../src/core/data.js';

const distOf = (s) => Math.hypot(s.a.x - PORT.dock.x, s.a.y - PORT.dock.y);

test('当たり外れ：日の種と風だけで決まる。3種類の日があり、風の強い日は沖が落ちる', () => {
  const seen = { far: 0, near: 0, even: 0 };
  let rough = 0;
  for (let d = 7; d <= 366; d++) {
    const c = makeDayConditions(77, d);
    const a = zoneLuck(c);
    assert.deepEqual(a, zoneLuck(makeDayConditions(77, d)), 'the same day gives the same luck');
    seen[a.mode]++;
    const m = OFFSHORE.modes.find((x) => x.id === a.mode);
    assert.equal(a.near, m.near);
    assert.equal(a.far, m.far * (c.windSpeed >= OFFSHORE.windMin ? OFFSHORE.windFar : 1));
    if (c.windSpeed >= OFFSHORE.windMin) rough++;
  }
  const total = seen.far + seen.near + seen.even;
  assert.ok(seen.far / total > 0.3 && seen.near / total > 0.2 && seen.even / total > 0.2, JSON.stringify(seen));
  assert.ok(rough > 0);
});

test('沖の旨味：ふつうの日は沖の群れが大きく、日によっては近海のほうが濃い。最初の数日の筋書きは変えない', () => {
  // the scripted first days keep their fish
  for (const d of [1, 3, 5]) {
    const plan = dayPlan(77, d);
    const w = createWorld(77, d, 8 * 3600);
    if (plan.scripted) assert.equal(w.schools.length, plan.schools.length);
    for (let i = 0; i < w.schools.length; i++) if (plan.scripted) assert.equal(schoolTotal(w.schools[i]), plan.schools[i].counts.s + plan.schools[i].counts.m + plan.schools[i].counts.l, `day ${d} ${w.schools[i].id}`);
  }
  // fish per school: far over near, on the days of each kind
  const avg = { far: { near: [], far: [] }, near: { near: [], far: [] }, even: { near: [], far: [] } };
  for (let d = 7; d <= 66; d++) {
    const luck = zoneLuck(makeDayConditions(77, d));
    for (const s of createWorld(77, d, 8 * 3600).schools) {
      if (s.species === 'iwashi' || !['aji', 'buri', 'hiramasa', 'kanpachi', 'madai', 'isaki'].includes(s.species)) continue;
      const dist = distOf(s);
      if (dist < OFFSHORE.nearR) avg[luck.mode].near.push(schoolTotal(s));
      else if (dist > OFFSHORE.farR) avg[luck.mode].far.push(schoolTotal(s));
    }
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const ratio = (m) => mean(avg[m].far) / mean(avg[m].near);
  assert.ok(ratio('far') > ratio('even') && ratio('even') > ratio('near'), `far/near ratio: 沖の日 ${ratio('far').toFixed(2)} 並 ${ratio('even').toFixed(2)} 近海の日 ${ratio('near').toFixed(2)}`);
  assert.ok(ratio('near') < 1.4, '近海が当たる日は、沖の群れは近海より特別に大きくはない');
});

test('沖の情報：荒木船長が8日目から毎朝、遠い漁場の話と「沖と近海のどちらが当たったか」を教えてくれる', () => {
  assert.equal(PEERS.araki.fromDay, 8);
  const none = briefingReports(77, 7).filter((r) => r.speaker === 'araki');
  assert.equal(none.length, 0, 'not before day 8');
  let withCatch = 0;
  const verdicts = new Set();
  for (let d = 9; d <= 68; d++) {
    const rs = briefingReports(77, d).filter((r) => r.speaker === 'araki' && r.kind !== 'rule');
    assert.ok(rs.length <= 1);
    for (const r of rs) {
      assert.ok(r.area && r.opinion, `${d}: area and verdict`);
      assert.ok(Math.hypot(r.spot ? r.spot.x - PORT.dock.x : 99999, r.spot ? r.spot.y - PORT.dock.y : 99999) > 5000 || r.kind === 'none', `${d}: a far ground (${r.area})`);
      if (r.kind === 'catch') withCatch++;
      verdicts.add(/沖が当たり|大きい群れに当たって/.test(r.opinion) ? 'far' : /近場のほうが/.test(r.opinion) ? 'near' : 'even');
    }
  }
  assert.ok(withCatch >= 30, `${withCatch} catches in 60 days`);
  assert.equal(verdicts.size, 3, [...verdicts].join(','));
  // on the radio too
  assert.ok(radioReports(77, 20).some((r) => r.speaker === 'araki'));
});

test('沖の情報：荒木船長の言う当たり外れは、その日の世界（zoneLuck）と合っている', () => {
  for (let d = 9; d <= 68; d++) {
    const luck = zoneLuck(makeDayConditions(77, d - 1));
    for (const r of briefingReports(77, d).filter((x) => x.speaker === 'araki' && x.kind !== 'rule')) {
      const said = /沖が当たり|大きい群れに当たって/.test(r.opinion) ? 'far' : /近場のほうが/.test(r.opinion) ? 'near' : 'even';
      assert.equal(said, luck.mode, `day ${d}`);
    }
  }
});

test('沖の情報：風が強い日の朝は「近場にしておけ」の経験則が出る', () => {
  let found = 0;
  for (let d = 9; d <= 200; d++) {
    const rules = briefingReports(77, d).filter((r) => r.speaker === 'araki' && r.kind === 'rule');
    const windy = makeDayConditions(77, d).windSpeed;
    if (rules.some((r) => /近場にしておけ/.test(r.text))) {
      found++;
      assert.ok(windy > 5, `forecast wind near ${windy}`); // the forecast has a small error
    }
  }
  assert.ok(found > 0);
});

// ---- 沖の群れの数（OPEN_SEA）----
import { OPEN_SEA } from '../src/core/data.js';
import { isLand, depthAt } from '../src/core/sea.js';

test('沖の群れ：近海と小型和船の海は元のまま、沖には群れが増える。どれも海の上で、魚ごとの水深の範囲に収まる（アジ・マダイは浅い所、青物は深い所も、イカは深い所）', () => {
  let open = 0;
  const kinds = new Set();
  for (let d = 7; d <= 66; d++) {
    const ids = new Set(dayPlan(77, d).schools.map((s) => s.id));
    for (const s of dayPlan(77, d).schools) {
      if (!s.id.includes('-open-') || s.satellite) continue; // (the 子群れ of an open-sea school lie where they lie)
      open++;
      kinds.add(s.species);
      const dist = Math.hypot(s.a.x - PORT.dock.x, s.a.y - PORT.dock.y);
      assert.ok(dist >= OPEN_SEA.nearR && s.a.y >= OPEN_SEA.minY, `${s.id} is beyond the coastal sea (${dist.toFixed(0)} m, y ${s.a.y.toFixed(0)})`);
      const depthOf = depthAt(s.a.x, s.a.y);
      const kind = ['aji', 'madai'].includes(s.species) ? s.species : ['kensaki', 'yari'].includes(s.species) ? 'squid' : 'blue';
      assert.ok(!isLand(s.a.x, s.a.y) && depthOf >= OPEN_SEA.depth[kind][0] && depthOf <= OPEN_SEA.depth[kind][1], `${s.id} ${depthOf.toFixed(0)} m`);
      assert.ok(s.counts.s + s.counts.m + s.counts.l > 0);
    }
    assert.equal(ids.size, dayPlan(77, d).schools.length, 'ids are unique');
  }
  assert.ok(open / 60 > 50, `${(open / 60).toFixed(0)} open-sea schools a day`);
  assert.ok(kinds.has('aji') && kinds.has('madai') && [...kinds].some((k) => ['buri', 'hiramasa', 'kanpachi'].includes(k)) && [...kinds].some((k) => ['kensaki', 'yari'].includes(k)), [...kinds].join(','));
  // the first days' script is untouched
  for (const d of [1, 3, 5]) if (dayPlan(77, d).scripted) assert.ok(!dayPlan(77, d).schools.some((s) => s.id.includes('-open-')));
});

test('沖の群れ：沖（9km以上）の点から、使える群れの縁までの距離の中央値が 1.8km 以内（以前は 3km）', () => {
  const pts = [];
  for (let x = -9000; x <= 12000; x += 3000) for (let y = 6000; y <= 33000; y += 3000) if (!isLand(x, y) && depthAt(x, y) > 6 && Math.hypot(x - PORT.dock.x, y - PORT.dock.y) >= 9000) pts.push([x, y]);
  const dists = [];
  for (const d of [20, 38, 52]) {
    const w = createWorld(77, d, 8 * 3600);
    const usable = w.schools.filter((s) => ['aji', 'buri', 'hiramasa', 'kanpachi', 'madai', 'isaki'].includes(s.species) && schoolTotal(s) >= 5);
    for (const [x, y] of pts) {
      let best = 1e9;
      for (const s of usable) best = Math.min(best, Math.hypot(s.a.x - x, s.a.y - y) - 2 * s.sigmaH);
      dists.push(Math.max(0, best));
    }
  }
  dists.sort((a, b) => a - b);
  const med = dists[Math.floor(dists.length / 2)];
  assert.ok(med <= 1800, `median ${med.toFixed(0)} m`);
});
