// Fifth round: the new seabed (五島〜壱岐をもとにした地形). Stage 1 tests; later stages append their own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthAt, baseDepthAt, isLand, areaNameAt, ISLANDS, BANKS, CHART_LABELS, bottomIsRocky, currentAt, flowAt, makeDayConditions } from '../src/core/sea.js';
import { createBoatRuntime, stepBoat } from '../src/core/boat.js';
import { BOATS, TIDE_PERIOD } from '../src/core/data.js';
import { HOLDS, HABITATS, BLUE_GROUNDS, ROCK_GROUNDS, MADAI_GROUNDS, SQUID_GROUNDS, ISAKI_GROUNDS, AMADAI_GROUNDS, REEF_BAIT, dayPlan } from '../src/core/season.js';
import { STRUCTURES } from '../src/core/sea.js';
import { GROUNDS, FAR_NOTE } from '../src/core/knowledge.js';
import { manualHtml } from '../src/ui/manual.js';

test('起伏：港の周り以外の海で、50m離れた2点の水深の差の平均が1.1m以上（第4期は約0.7m）', () => {
  let sum = 0;
  let n = 0;
  for (let x = -9000; x <= 12000; x += 700) {
    for (let y = 5000; y <= 35000; y += 700) {
      if (isLand(x, y) || isLand(x + 50, y)) continue;
      sum += Math.abs(baseDepthAt(x + 50, y) - baseDepthAt(x, y));
      n++;
    }
  }
  assert.ok(n > 800, `${n} points`);
  assert.ok(sum / n >= 1.1, `mean |Δd| per 50 m = ${(sum / n).toFixed(2)}`);
});

test('東の駆け上がりの段差が、北へ一直線の壁として続かない（北の島のそばを除き、x 2300 と 2600 の差が5m未満）', () => {
  for (const y of [8000, 9000, 10000, 11000, 17000, 18000]) { // (not beside 北の島, whose shoal is real)
    const a = baseDepthAt(2300, y);
    const b = baseDepthAt(2600, y);
    if (a === 0 || b === 0) continue;
    assert.ok(Math.abs(a - b) < 5, `y ${y}: ${a.toFixed(1)} vs ${b.toFixed(1)}`);
  }
});

test('水深の目安：瀬戸・台地・谷・棚の縁・堆・港の周り', () => {
  const inRange = (name, x, y, lo, hi) => {
    const d = depthAt(x, y);
    assert.ok(d >= lo && d <= hi, `${name} ${d.toFixed(1)} m (${lo}〜${hi})`);
  };
  inRange('大瀬戸', -7700, 13000, 15, 40);
  inRange('東の大島の台地', 6000, 16000, 25, 55);
  inRange('灘の谷', 1200, 20600, 140, 200);
  inRange('西沖', -10300, 20000, 160, 200);
  inRange('一の堆', -3000, 23500, 55, 80);
  inRange('港の周り', 1500, 2000, 44, 50);
  // nowhere deeper than the sounders can see (ES-1: 200 m)
  let deepest = 0;
  for (let x = -10400; x <= 13400; x += 400) for (let y = 300; y <= 35900; y += 400) if (!isLand(x, y)) deepest = Math.max(deepest, depthAt(x, y));
  assert.ok(deepest <= 200.5, `deepest ${deepest.toFixed(1)} m`);
});

test('陸：6つの島の中心は陸で、岸から600m沖は海で水深60m未満', () => {
  assert.equal(ISLANDS.length, 6);
  for (const f of ISLANDS) {
    assert.ok(isLand(f.x, f.y), `${f.name} is land`);
    let x = f.x;
    while (isLand(x, f.y) && x < f.x + 10000) x += 10;
    const out = x + 600;
    assert.ok(!isLand(out, f.y), `${f.name} 600 m off the shore is sea`);
    assert.ok(depthAt(out, f.y) < 60, `${f.name} ${depthAt(out, f.y).toFixed(1)} m off the shore`);
  }
});

test('名前：新しい場所と、第4期までの場所が、それぞれの中心で自分の名前を返す', () => {
  for (const [name, x, y] of [
    ['大瀬戸', -7900, 12600],
    ['北瀬戸', -6700, 19000],
    ['灘の谷', 1200, 20600],
    ['西沖', -9800, 24000],
    ['七つ曽根', 2000, 27000],
    ['北の端の瀬', 8000, 33500],
    ['北東の深場', 9000, 24000],
    ['南西の浅瀬', -7500, 3000],
    ['東の漁礁群', 9000, 5000],
    ['中央の漁礁群', 0, 11000],
    ['北の瀬', 2000, 2250],
    ['沖の瀬', 1650, 4050],
  ]) assert.equal(areaNameAt(x, y), name, `${name} at ${x},${y} -> ${areaNameAt(x, y)}`);
  for (const b of BANKS) assert.equal(areaNameAt(b.x, b.y), b.name, b.name);
  // the islands: 800 m off the east shore
  for (const f of ISLANDS) {
    let x = f.x;
    while (isLand(x, f.y) && x < f.x + 10000) x += 10;
    assert.equal(areaNameAt(x + 800, f.y), f.name, `${f.name} 800 m off its east shore`);
  }
  for (const l of CHART_LABELS) assert.ok(l.name && Number.isFinite(l.x) && Number.isFinite(l.y), l.name);
  assert.ok(CHART_LABELS.length >= 19 + 8 + 8, `${CHART_LABELS.length} labels`);
});

test('岩場：堆と島の岸と第4期の瀬は岩、港の沖の平場は砂', () => {
  for (const b of BANKS) assert.ok(bottomIsRocky(b.x, b.y), b.name);
  assert.ok(bottomIsRocky(2000, 2250), '北の瀬');
  assert.ok(bottomIsRocky(2000, 27000), '七つ曽根');
  assert.ok(!bottomIsRocky(1200, 1500), '沖の平場');
});

test('速さ：水深の計算は区画を作り終えたあと10万回で0.3秒以内', () => {
  // warm the tiles
  for (let x = -9000; x <= 12000; x += 300) for (let y = 3000; y <= 35000; y += 300) depthAt(x, y);
  let sink = 0;
  const t0 = performance.now();
  for (let i = 0; i < 100000; i++) sink += depthAt(-9000 + ((i * 7919) % 21000), 3000 + ((i * 104729) % 32000));
  const ms = performance.now() - t0;
  assert.ok(sink > 0);
  assert.ok(ms < 300, `${ms.toFixed(0)} ms for 100k depth lookups`);
});

test('決まった形：同じ座標は何度測っても同じ水深（シードや日に依らない）', () => {
  const pts = [[1500, 2000], [-7700, 13000], [6000, 16000], [1200, 20600], [-10300, 20000]];
  const a = pts.map(([x, y]) => depthAt(x, y));
  const b = pts.map(([x, y]) => depthAt(x, y));
  assert.deepEqual(a, b);
});

// ---- 段2：場所で変わる海流 ----

// a spring-tide day of autumn/summer found by search, with its flood running at t
function dayWith(pred) {
  for (let d = 1; d < 400; d++) {
    const c = makeDayConditions(7, d);
    if (pred(c)) return c;
  }
  throw new Error('no day');
}
const strongest = (cond) => cond.highWater + TIDE_PERIOD / 4; // sin(phase)=1

test('海流：大瀬戸の潮は、港の沖の2倍以上の速さ', () => {
  const cond = dayWith((c) => c.tideAmp >= 0.3);
  const t = strongest(cond);
  const a = currentAt(cond, t, -7900, 12600);
  const b = currentAt(cond, t, 1500, 2500);
  const va = Math.hypot(a.x - 0.03, a.y);
  const vb = Math.hypot(b.x - 0.03, b.y);
  assert.ok(va >= 2 * vb, `大瀬戸 ${va.toFixed(3)} vs 港の沖 ${vb.toFixed(3)}`);
});

test('海流：沖の潮止まりでも、北東へ0.08 m/s以上の背景の流れ。港の沖は0.06 m/s未満', () => {
  const cond = dayWith((c) => c.tideAmp >= 0.2);
  const slack = cond.highWater; // sin(phase)=0
  const off = currentAt(cond, slack, -4000, 25000);
  assert.ok(off.x > 0 && off.y > 0 && Math.hypot(off.x, off.y) >= 0.08, `${off.x.toFixed(3)},${off.y.toFixed(3)}`);
  const near = currentAt(cond, slack, 1500, 2500);
  assert.ok(Math.hypot(near.x, near.y) < 0.06, `${Math.hypot(near.x, near.y).toFixed(3)}`);
});

test('海流：背景の流れは夏が冬より強い', () => {
  const summer = dayWith((c) => c.seasonIndex === 1);
  const winter = dayWith((c) => c.seasonIndex === 3);
  const s = currentAt(summer, summer.highWater, -4000, 25000);
  const w = currentAt(winter, winter.highWater, -4000, 25000);
  assert.ok(Math.hypot(s.x, s.y) > Math.hypot(w.x, w.y) * 1.2, `${Math.hypot(s.x, s.y).toFixed(3)} vs ${Math.hypot(w.x, w.y).toFixed(3)}`);
});

test('海流：大瀬戸の潮は、水路に沿って（100°か280°から±15°）流れる', () => {
  const cond = dayWith((c) => c.tideAmp >= 0.3);
  const f = flowAt(-7900, 12600);
  for (const sgn of [1, -1]) {
    const t = cond.highWater + sgn * TIDE_PERIOD / 4;
    const c = currentAt(cond, t, -7900, 12600);
    // remove the 0.03 bias and the background (a small kuro term at this place)
    const kuroFree = { x: c.x - 0.03 - Math.sin(0.79) * f.kuro * 1.25, y: c.y - Math.cos(0.79) * f.kuro * 1.25 };
    let deg = (Math.atan2(kuroFree.x, kuroFree.y) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    const target = sgn > 0 ? 100 : 280;
    const diff = Math.abs(((deg - target + 540) % 360) - 180);
    assert.ok(diff <= 15, `${deg.toFixed(1)}° vs ${target}°`);
  }
});

test('海流：船を流すと、大瀬戸のほうが港の沖より1.5倍以上遠くへ流される', () => {
  const cond = dayWith((c) => c.tideAmp >= 0.3);
  const model = BOATS.skiff_1;
  const drift = (x, y) => {
    const b = createBoatRuntime(model, x, y, 0);
    let t = cond.highWater + TIDE_PERIOD / 4 - 600; // around the strongest stream
    for (let i = 0; i < 6000; i++, t += 0.1) stepBoat(b, model, cond, t, 0.1, 'drift');
    return Math.hypot(b.x - x, b.y - y);
  };
  const a = drift(-7900, 12600);
  const b = drift(1500, 2500);
  assert.ok(a >= 1.5 * b, `大瀬戸 ${a.toFixed(0)} m vs 港の沖 ${b.toFixed(0)} m`);
});

// ---- 段3：魚と漁法の付き場・情報 ----
test('付き場：8つの堆が潮表の付き場で、潮表のベイトは6つの堆に付く', () => {
  for (const b of BANKS) {
    const h = HOLDS[b.id];
    assert.ok(h, b.name);
    assert.deepEqual([h.x, h.y, h.area, h.face], [b.x, b.y, b.name, Math.round(Math.min(b.rx, b.ry) * 0.8)], b.name);
  }
  for (const id of ['setoSone', 'dai1', 'dai2', 'nishiTai', 'ikiNishi', 'kitaSone']) assert.ok(REEF_BAIT.includes(id), id);
});

test('付き場：新しい魚の場所は、陸でも浅すぎる所でもない（水深8m以上・根は頂が5m以上）', () => {
  const tabs = { HABITATS, BLUE_GROUNDS, ROCK_GROUNDS, MADAI_GROUNDS, SQUID_GROUNDS, ISAKI_GROUNDS, AMADAI_GROUNDS };
  const fresh = ['seto_aji', 'iki_aji', 'dai1_aji', 'seto_b', 'kitaseto_b', 'nishiTai_b', 'dai2_b', 'kitaSone_b', 'gotoS_rock', 'iki_rock', 'gotoN_rock', 'iki_top', 'seto_top', 'iki_flat', 'nada_madai', 'nada_tani', 'iki_oki', 'tani_mud_n'];
  let n = 0;
  for (const [name, tab] of Object.entries(tabs)) {
    for (const g of tab) {
      if (!fresh.includes(g.id)) continue;
      n++;
      assert.ok(!isLand(g.x, g.y), `${name}/${g.id} is sea`);
      assert.ok(depthAt(g.x, g.y) >= 8, `${name}/${g.id} ${depthAt(g.x, g.y).toFixed(1)} m`);
    }
  }
  assert.equal(n, fresh.length, 'every new entry found once');
  for (const st of STRUCTURES.filter((x) => x.id.startsWith('s5-'))) {
    assert.ok(!isLand(st.x, st.y) && depthAt(st.x, st.y) >= 5, `${st.id} ${depthAt(st.x, st.y).toFixed(1)} m`);
  }
  assert.equal(STRUCTURES.filter((x) => x.id.startsWith('s5-')).length, 12);
});

test('付き場：新しい場所に、1年のうちに魚が出る（アジ・青物・根魚・イサキ・マダイ・イカ・アマダイ）', () => {
  const seen = new Set();
  for (const seed of [5, 77]) {
    for (let d = 7; d <= 66; d++) for (const s of dayPlan(seed, d).schools) seen.add(s.habitat);
  }
  for (const id of ['seto_aji', 'iki_aji', 'dai1_aji', 'seto_b', 'kitaseto_b', 'nishiTai_b', 'dai2_b', 'kitaSone_b', 'gotoS_rock', 'iki_rock', 'gotoN_rock', 'iki_top', 'seto_top', 'iki_flat', 'nada_madai', 'nada_tani', 'iki_oki', 'tani_mud_n']) {
    assert.ok(seen.has(id), `${id} appears in a year`);
  }
});

test('付き場：新しい青物の場所は、岩・堆の潮表（hold）か、瀬戸の流れに付く', () => {
  for (const id of ['seto_b', 'nishiTai_b', 'dai2_b', 'kitaSone_b']) assert.ok(BLUE_GROUNDS.find((g) => g.id === id).hold, id);
  assert.ok(!BLUE_GROUNDS.find((g) => g.id === 'kitaseto_b').hold);
  assert.ok(BLUE_GROUNDS.find((g) => g.id === 'seto_b').fastTide && BLUE_GROUNDS.find((g) => g.id === 'kitaseto_b').fastTide);
});

test('情報：新しい地名が候補の対象と手引きに出て、遠い場所には「一般的な目安」の説明がある', () => {
  const need = { handline: ['大瀬戸', '東の大島', '一の堆'], negyo: ['西の大島', '東の大島', '北の小島', '大瀬戸'], oyogase: ['大瀬戸', '北瀬戸', '西の堆', '二の堆', '北東の曽根'], jigging: ['大瀬戸', '北瀬戸', '西の堆', '二の堆', '北東の曽根'], otoshikomi: ['大瀬戸', '北瀬戸', '西の堆', '二の堆', '北東の曽根'], longline: ['東の大島', '灘の曽根'], ika: ['灘の谷', '東の大島'] };
  for (const [m, names] of Object.entries(need)) for (const a of names) assert.ok(GROUNDS[m].includes(a), `${m}: ${a}`);
  for (const a of ['大瀬戸', '北瀬戸', '東の大島', '灘の谷', '西の堆', '二の堆', '北東の曽根', '西沖']) assert.match(FAR_NOTE[a], /一般的な目安/, a);
  const html = manualHtml('grounds');
  for (const a of ['大瀬戸', '北瀬戸', '東の大島', '灘の谷', '一の堆', '西の堆', '西沖']) assert.ok(html.includes(a), `manual: ${a}`);
});

// ---- 段4：セーブ版13 ----
import { createProfile, validateProfile, migrateProfile12to13, migrateProfile13to14, migrateProfile14to15, PROFILE_SCHEMA } from '../src/core/profile.js';
import { loadSave, memoryStorage, KEYS, SAVE_SCHEMA } from '../src/core/save.js';
import { hashString } from '../src/core/rng.js';

function v12Save(withBathy) {
  const p = createProfile({ worldSeed: 12, now: '2026-11-23T00:00:00.000Z' });
  p.funds = 54321;
  p.day = 9;
  p.marks = [{ id: 'M1', x: 2000, y: 2250, name: '好きな根', memo: '', day: 3, t: 9000, kind: 'rock', depth: 30 }];
  p.markSeq = 1;
  if (withBathy) p.bathy = { res: 10, tiles: { '10:20': 'AAAA' } };
  p.schema = 12;
  const data = JSON.parse(JSON.stringify(p));
  return JSON.stringify({ format: 'ryoshi-game-save', schemaVersion: 12, app: 'M12', revision: 4, savedAt: '2026-11-23T00:00:00.000Z', checksum: hashString(JSON.stringify(data)), data });
}

test('セーブ版13：版12のセーブを読むと、前の水深図は bathyR4 に残り、bathy は空。印・資金・日誌は同じ', () => {
  assert.equal(SAVE_SCHEMA, 15);
  assert.equal(PROFILE_SCHEMA, 15);
  const raw = v12Save(true);
  const st = memoryStorage({ [KEYS.main]: raw });
  const r = loadSave(st);
  assert.equal(r.status, 'ok');
  assert.equal(r.migratedFrom, 12);
  const p = r.profile;
  assert.equal(p.schema, 15); // (read all the way up to the current format)
  assert.deepEqual(p.lastDayMarks, []);
  assert.deepEqual(p.bathyR4, { res: 10, tiles: { '10:20': 'AAAA' } });
  assert.deepEqual(p.bathy.tiles, {});
  assert.equal(p.funds, 54321);
  assert.equal(p.day, 9);
  assert.equal(p.marks.length, 1);
  assert.equal(p.marks[0].name, '好きな根');
  assert.deepEqual(validateProfile(p), []);
  // the original is kept before anything overwrites it
  assert.equal(st.getItem(`${KEYS.preMigrationPrefix}12`), raw);
});

test('セーブ版13：水深図が空だった版12は bathyR4 を作らない。移行は元を変えない', () => {
  const env = JSON.parse(v12Save(false));
  const before = JSON.stringify(env.data);
  const p = migrateProfile14to15(migrateProfile13to14(migrateProfile12to13(env.data)));
  assert.equal(p.bathyR4, undefined);
  assert.equal(JSON.stringify(env.data), before, 'input not mutated');
  assert.deepEqual(validateProfile(p), []);
  // a save already in the current format is read as it is
  const st = memoryStorage({ [KEYS.main]: v12Save(true) });
  const first = loadSave(st).profile;
  assert.equal(loadSave(memoryStorage({ [KEYS.main]: JSON.stringify({ format: 'ryoshi-game-save', schemaVersion: 15, app: 'M14', revision: 5, savedAt: 'x', checksum: hashString(JSON.stringify(first)), data: first }) })).migratedFrom, null);
});

// ---- PLAN_R13 段4: 季節の長さ（セーブ版15）
import { writeSave, makeEnvelope } from '../src/core/save.js';
import { migrateProfile14to15 as m14to15 } from '../src/core/profile.js';

test('セーブ版15：版14のセーブは seasonDays=15 になり、日付は変わらない。移行は元を変えない', () => {
  const p14 = { ...createProfile({ worldSeed: 5 }), schema: 14, day: 37 };
  delete p14.seasonDays;
  const before = JSON.stringify(p14);
  const p = m14to15(p14);
  assert.equal(p.schema, 15);
  assert.equal(p.seasonDays, 15);
  assert.equal(p.day, 37);
  assert.equal(JSON.stringify(p14), before, 'input not mutated');
  assert.deepEqual(validateProfile(p), []);
});

test('季節の長さ：createProfile は 15・6・5 だけ受け付け（既定15）、読み込み時の不正な値は15になる', () => {
  assert.equal(createProfile({ worldSeed: 1 }).seasonDays, 15);
  assert.equal(createProfile({ worldSeed: 1, seasonDays: 6 }).seasonDays, 6);
  assert.equal(createProfile({ worldSeed: 1, seasonDays: 5 }).seasonDays, 5);
  assert.equal(createProfile({ worldSeed: 1, seasonDays: 7 }).seasonDays, 15);
  // saved and read back as it is
  const st = memoryStorage();
  writeSave(st, createProfile({ worldSeed: 1, seasonDays: 5 }), 0);
  assert.equal(loadSave(st).profile.seasonDays, 5);
  // a hand-edited value is read as 15
  const bad = { ...createProfile({ worldSeed: 1 }), seasonDays: 9 };
  const st2 = memoryStorage({ [KEYS.main]: JSON.stringify(makeEnvelope(bad, 1)) });
  const r = loadSave(st2);
  assert.equal(r.status, 'ok');
  assert.equal(r.profile.seasonDays, 15);
});
