// 重さ対策（第5期の後）: the speed-ups give the same answers as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage, advanceVoyage, startOperation, setMethod } from '../src/core/voyage.js';
import { snapshotVoyage, snapshotVoyageRaw, restoreVoyage } from '../src/core/voyageSnapshot.js';
import { createWorld, posesAt, schoolPose, schoolDensity } from '../src/core/world.js';

const NOW = '2026-11-30T00:00:00.000Z';

test('海上の保存：1回で作った保存文は、従来の保存と同じ中身で、そのまま読める', () => {
  const p = createProfile({ worldSeed: 77, now: NOW });
  p.day = 19;
  const dep = markDeparture(p, NOW);
  const v = createVoyage(dep, {});
  advanceVoyage(v, 300);
  const raw = snapshotVoyageRaw(v, '2026-11-30T01:00:00.000Z');
  assert.deepEqual(JSON.parse(raw), snapshotVoyage(v, '2026-11-30T01:00:00.000Z'));
  const r = restoreVoyage(raw, dep.activeVoyage);
  assert.ok(r.ok, r.reason);
  assert.equal(r.voyage.world.schools.length, v.world.schools.length);
});

test('近くだけ姿勢を求める：遠い群れの代わりの印は、どの点でも密度0（全部求めたときと同じ）', () => {
  const w = createWorld(77, 20, 8 * 3600);
  const near = { x: 2000, y: 2100, r: 120 };
  const part = posesAt(w, w.time, near);
  let stubs = 0;
  for (let i = 0; i < w.schools.length; i++) {
    if (!part[i].stub) continue;
    stubs++;
    const full = schoolPose(w.schools[i], w.time, w);
    for (const [dx, dy] of [[0, 0], [90, 0], [-90, 40], [0, -120], [120, 0]]) {
      const x = near.x + dx;
      const y = near.y + dy;
      assert.equal(schoolDensity(w.schools[i], part[i], x, y, 10), 0, `stub ${w.schools[i].id} reads zero`);
      assert.equal(schoolDensity(w.schools[i], full, x, y, 10), 0, `the full pose of ${w.schools[i].id} is zero here too`);
    }
  }
  assert.ok(stubs > w.schools.length * 0.8, `${stubs} of ${w.schools.length} schools are far`);
  // the schools left in full are posed exactly as before
  for (let i = 0; i < w.schools.length; i++) if (!part[i].stub) assert.deepEqual(part[i], schoolPose(w.schools[i], w.time, w));
});

test('近くだけ姿勢を求める：時間がたっても（潮表で群れが動いても）、遠いと判定した群れは近づいていない', () => {
  const w = createWorld(77, 20, 5 * 3600);
  const near = { x: -5600, y: 12400, r: 150 }; // beside a bank with reef schools
  for (let t = 5 * 3600; t < 17 * 3600; t += 900) {
    const part = posesAt(w, t, near);
    for (let i = 0; i < w.schools.length; i++) {
      if (!part[i].stub) continue;
      const full = schoolPose(w.schools[i], t, w);
      const d = Math.hypot(full.x - near.x, full.y - near.y);
      assert.ok(d > near.r + 3 * w.schools[i].sigmaH, `${w.schools[i].id} at ${t}: ${d.toFixed(0)} m`);
    }
  }
});

// ---- 岸に流される（操業中に船が止まったままになる）----
import { createBoatRuntime, stepBoat } from '../src/core/boat.js';
import { BOATS } from '../src/core/data.js';
import { makeDayConditions, coastY, isLand } from '../src/core/sea.js';

test('岸：流されている船は、岸に沿って滑る（その場で止まらない）。まっすぐ岸に押されたときだけ止まり、知らせる', () => {
  const model = BOATS.cruiser_2;
  const cond = { ...makeDayConditions(77, 20), tideAmp: 0, windSpeed: 8, windDir: (135 * Math.PI) / 180 }; // toward the south-east: along the south coast
  const x0 = 3000;
  const b = createBoatRuntime(model, x0, coastY(x0) + 12, 0);
  let t = 8 * 3600;
  for (let i = 0; i < 1200; i++, t += 0.1) stepBoat(b, model, cond, t, 0.1, 'drift');
  assert.ok(b.x > x0 + 5 && !b.grounded, `slid along the shore: x ${x0} -> ${b.x.toFixed(0)}`);
  assert.ok(!isLand(b.x, b.y));
  // straight in (the island's west shore, wind toward the east): it stops at the shore
  const c2 = { ...cond, windDir: Math.PI / 2 };
  const b2 = createBoatRuntime(model, 7300, 15000, 0);
  for (let i = 0; i < 60000 && !b2.grounded; i++, t += 0.1) stepBoat(b2, model, c2, t, 0.1, 'drift');
  assert.ok(b2.grounded, 'reached the shore');
  assert.ok(!isLand(b2.x, b2.y));
});

test('岸：操業中に岸へ流されたら、20秒たつと「仕掛けを上げて流し直し」と知らせる', () => {
  const p = createProfile({ worldSeed: 77, now: NOW });
  p.day = 29;
  p.boat.model = 'cruiser_2';
  const slots = { helm_sounder: 'sounder_es2', starboard_reel: 'reel_electric', port_reel: 'reel_electric', stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: null, roof_lights: null };
  let n = 0;
  p.boat.slots = Object.fromEntries(Object.entries(slots).map(([k, id]) => [k, id ? { uid: `b${++n}`, itemId: id } : null]));
  const dep = markDeparture(p, NOW, null, {});
  const v = createVoyage(dep, { radio: [] });
  v.world.cond.windSpeed = 8;
  v.world.cond.windDir = Math.PI / 2; // toward the east shore of 東の大島
  v.boat.x = 7300;
  v.boat.y = 15000;
  setMethod(v, 'negyo');
  advanceVoyage(v, 5);
  assert.ok(startOperation(v).ok);
  advanceVoyage(v, 1800);
  assert.ok(v.boat.grounded || v.boat.shoreNear, 'drifted onto the shore');
  assert.ok(v.messages.some((m) => /岸に流されています/.test(m.text)), v.messages.map((m) => m.text).join(' / '));
});

// ---- ソナー・サイドビューの計算を軽くしたあとも、同じ答え ----
import { echoDensityAt, echoCandidatesAlong, echoDensityFrom } from '../src/core/world.js';
import { depthAt } from '../src/core/sea.js';

test('ソナー・サイドビュー：ビームや帯に触れる群れだけを足しても、全部の群れを足したときと同じ値', () => {
  for (const day of [20, 38, 52]) {
    const w = createWorld(77, day, 8 * 3600);
    const full = posesAt(w);
    for (const [bx, by] of [[2000, 26500], [2000, 2250], [-5000, 27700], [5600, 18800], [-5600, 12400]]) {
      const near = posesAt(w, w.time, { x: bx, y: by, r: 640 });
      let checked = 0;
      let nonzero = 0;
      for (let a = 0; a < 72; a += 3) {
        const ang = (a / 72) * Math.PI * 2;
        const sx = Math.sin(ang);
        const sy = Math.cos(ang);
        const cands = echoCandidatesAlong(w, near, bx, by, bx + sx * 600, by + sy * 600);
        for (let k = 0; k < 40; k += 3) {
          const r = ((k + 0.5) / 40) * 600;
          const x = bx + sx * r;
          const y = by + sy * r;
          const bottom = depthAt(x, y);
          for (const f of [0.25, 0.55, 0.85]) {
            const z = Math.max(1.5, bottom * f);
            const a1 = echoDensityAt(w, x, y, z, full);
            const a2 = echoDensityFrom(cands, x, y, z);
            assert.ok(Math.abs(a1 - a2) <= 1e-12 * Math.max(1, a1), `day ${day} (${bx},${by}) beam ${a} bin ${k}: ${a1} vs ${a2}`);
            checked++;
            if (a1 > 0) nonzero++;
          }
        }
      }
      assert.ok(checked > 500);
      void nonzero;
    }
  }
});

test('ソナー・サイドビュー：魚のいる場所では、実際に反応が出る（軽くしたあとも空にならない）', () => {
  let any = 0;
  for (const day of [20, 38]) {
    const w = createWorld(77, day, 8 * 3600);
    for (const s of w.schools) {
      if (s.species !== 'aji' && s.species !== 'madai') continue;
      const p = schoolPose(s, w.time, w);
      const near = posesAt(w, w.time, { x: p.x, y: p.y, r: 100 });
      const cands = echoCandidatesAlong(w, near, p.x - 50, p.y, p.x + 50, p.y);
      if (echoDensityFrom(cands, p.x, p.y, p.z) > 0) any++;
    }
  }
  assert.ok(any > 0);
});

// ---- 1フレームの計算の持ち時間 ----
import { simHash } from './helpers.js';

test('持ち時間：途中でやめても残りは持ち越され、続きをやると、いっぺんにやったときと同じ結果になる', () => {
  const make = () => {
    const p = createProfile({ worldSeed: 77, now: NOW });
    p.day = 19;
    const dep = markDeparture(p, NOW);
    const v = createVoyage(dep, {});
    advanceVoyage(v, 5);
    return v;
  };
  const a = make();
  advanceVoyage(a, 60);
  const b = make();
  let carry = 0;
  let calls = 0;
  let first = true;
  while (calls < 1000) {
    calls++;
    carry = advanceVoyage(b, first ? 60 : 0, carry, Infinity, () => true); // asked every 4 steps: ends after 4 steps
    first = false;
    if (carry < 0.1 - 1e-9) break;
  }
  assert.ok(calls > 100, `${calls} calls of 4 steps`);
  assert.equal(simHash(b), simHash(a), 'the same sea after the same game time');
});

// ---- 群れの空間索引（段1）：近くだけ姿勢を求める答えは、全部を調べたときと同じ ----
import { normalizeSchool, fringeSpread } from '../src/core/world.js';
import { hashFloat } from '../src/core/rng.js';

/** The old way, written out: every school's disc and the same test (no grid). */
function posesAtBrute(w, t, near) {
  return w.schools.map((s) => {
    const mx = (s.a.x + s.b.x) / 2;
    const my = (s.a.y + s.b.y) / 2;
    let R = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) / 2 + (s.orbitR || 0) + (s.holdTo ? s.holdTo.face : 0) + 1;
    R += Math.max(0, 3 * fringeSpread(s) - 6 * s.sigmaH); // (the fish spread around a school reach 3 σF out)
    const lim = near.r + 6 * s.sigmaH + 60 + R;
    const far = (mx - near.x) ** 2 + (my - near.y) ** 2 > lim * lim;
    return far ? null : schoolPose(s, t, w);
  });
}

test('空間索引：posesAt の「遠い・近い」の判定と近い群れの姿勢が、全部を調べたときと一致する', () => {
  let checked = 0;
  let near = 0;
  for (const day of [20, 38, 52]) {
    const w = createWorld(77, day, 8 * 3600);
    for (const t of [6 * 3600, 10 * 3600, 15 * 3600]) {
      for (let q = 0; q < 20; q++) {
        const x = -9500 + hashFloat(day, q, 1, 901) * 22000;
        const y = 500 + hashFloat(day, q, 2, 901) * 35000;
        for (const r of [40, 120, 300, 640, 1000]) {
          const got = posesAt(w, t, { x, y, r });
          const want = posesAtBrute(w, t, { x, y, r });
          assert.equal(got.length, want.length);
          for (let i = 0; i < got.length; i++) {
            assert.equal(!!got[i].stub, want[i] == null, `day ${day} t ${t} (${x | 0},${y | 0}) r ${r} school ${w.schools[i].id}`);
            if (want[i]) {
              assert.deepEqual(got[i], want[i]);
              near++;
            }
            checked++;
          }
        }
      }
    }
  }
  assert.ok(checked > 100000 && near > 200, `${checked} checked, ${near} near`);
});

test('空間索引：集魚灯のイカ（毎ステップ動く群れ）や、あとから増えた群れも、近ければ姿勢が求まる', () => {
  const w = createWorld(77, 41, 20 * 3600);
  posesAt(w, w.time, { x: 2000, y: 2100, r: 100 }); // the index is built with the schools the world has now
  const lit = normalizeSchool({ id: 'LIT', species: 'kensaki', a: { x: -3000, y: 9000 }, counts: { s: 0, m: 300, l: 0 }, sigmaH: 20, sigmaZ: 3, light: true, orbitR: 0 });
  w.schools.push(lit);
  for (const [x, y] of [[-3000, 9000], [2500, 2500], [7000, 20000]]) {
    lit.a = lit.b = { x, y }; // the lit squid follow the boat
    const near = { x, y, r: 80 };
    const got = posesAt(w, w.time, near);
    const i = w.schools.length - 1;
    assert.ok(!got[i].stub, `the lit school at (${x},${y}) is near`);
    assert.deepEqual(got[i], schoolPose(lit, w.time, w));
    const away = posesAt(w, w.time, { x: x + 5000, y, r: 80 });
    assert.ok(away[i].stub, 'and far from a point 5 km away');
  }
});

// ---- 段2：ソナーの絵の対応表 ----
import { PIXEL_INDEX, SONAR_PICTURE_N } from '../src/ui/sonarView.js';
import { SONAR_BEAMS, SONAR_BINS } from '../src/core/sonar.js';

test('ソナーの絵：画素とデータの対応表が、これまでの式（hypot・atan2）と全画素で一致する', () => {
  const N = SONAR_PICTURE_N;
  assert.equal(PIXEL_INDEX.length, N * N);
  const c = N / 2;
  let inside = 0;
  for (let py = 0; py < N; py++) {
    for (let px = 0; px < N; px++) {
      const dx = px + 0.5 - c;
      const dy = py + 0.5 - c;
      const r = Math.hypot(dx, dy) / c;
      const got = PIXEL_INDEX[py * N + px];
      if (r > 1) {
        assert.equal(got, -1);
        continue;
      }
      let ang = Math.atan2(dx, -dy);
      if (ang < 0) ang += Math.PI * 2;
      const b = Math.floor((ang / (Math.PI * 2)) * SONAR_BEAMS) % SONAR_BEAMS;
      const k = Math.min(SONAR_BINS - 1, Math.floor(r * SONAR_BINS));
      assert.equal(got, b * SONAR_BINS + k);
      inside++;
    }
  }
  assert.ok(inside > 79500 && inside < 81300,  `${inside} pixels inside the circle`);
});
