// 景色（2.5D）の計算: colours, sun and moon, the frame, and the land seen from the boat (PLAN_R17 段1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  paletteHour, paletteMix, paletteAt, skyBodies, viewOf, bearingX, distY,
  coastHeight, islandHeight, landProfile, tune, lit,
} from '../src/ui/scenery.js';
import { isLand, ISLANDS } from '../src/core/sea.js';

const sun = { sunrise: 5.5 * 3600, sunset: 18.5 * 3600 };
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('paletteHour: sunrise, sunset and noon are mapped to the palette hours', () => {
  near(paletteHour(sun.sunrise, sun), 5.25, 1e-9);
  near(paletteHour(sun.sunset, sun), 16.9, 1e-9);
  near(paletteHour(12 * 3600, sun), 11.075);
});

test('paletteMix: which key palettes and how far', () => {
  for (const h of [3, 20]) assert.deepEqual(paletteMix(h), { a: 'night', b: 'night', k: 0 });
  assert.deepEqual(paletteMix(6), { a: 'morning', b: 'morning', k: 0 });
  assert.deepEqual(paletteMix(12), { a: 'day', b: 'day', k: 0 });
  assert.deepEqual(paletteMix(16.8), { a: 'evening', b: 'evening', k: 0 });
  const m = paletteMix(8);
  assert.equal(m.a, 'morning');
  assert.equal(m.b, 'day');
  near(m.k, 0.5, 1e-9);
  for (let h = 0; h < 24; h += 0.07) assert.ok(Number.isInteger(Math.round(paletteMix(h).k * 16 * 1e6) / 1e6), `k at ${h}`);
});

test('paletteAt: cached, five sky stops, weather, fog and night', () => {
  assert.equal(paletteAt(12, { season: 'summer' }), paletteAt(12, { season: 'summer' }));
  assert.equal(paletteAt(12).sky.length, 5);
  const fine = paletteAt(12);
  const cloudy = paletteAt(12, { weather: 'cloudy' });
  assert.notEqual(cloudy.id, fine.id);
  assert.equal(cloudy.overcast, 0.7);
  assert.equal(paletteAt(12, { weather: 'rough' }).overcast, 0.9);
  assert.ok(paletteAt(12, { visibility: 700 }).fog > 0);
  assert.equal(paletteAt(12, { visibility: 3000 }).fog, 0);
  assert.equal(paletteAt(22).night, 1);
  assert.equal(paletteAt(12).night, 0);
});

test('skyBodies: noon sun in the south, sunrise in the east, the moon at midnight', () => {
  const noon = skyBodies(12 * 3600, sun);
  near(noon.sun.az, Math.PI);
  assert.ok(noon.sun.alt > 0.9);
  assert.equal(noon.moon, null);
  const rise = skyBodies(5.5 * 3600, sun);
  near(rise.sun.az, Math.PI / 2);
  assert.ok(Math.abs(rise.sun.alt) < 0.01);
  const mid = skyBodies(0, sun);
  assert.equal(mid.sun, null);
  assert.ok(mid.moon.alt > 0.1);
});

test('viewOf, bearingX, distY', () => {
  const v = viewOf(1280, 720, null);
  near(v.cx, 640);
  near(v.cy, 381.6);
  near(v.hz, 187.2);
  near(v.ppr, 873.36);
  const w = viewOf(1280, 720, { x: 300, y: 250 });
  near(w.cx, 300);
  near(w.hz, 100.8);
  near(bearingX(v, 1, 1), v.cx);
  near(bearingX(v, 1, 1.1), v.cx + 0.1 * v.ppr);
  assert.ok(bearingX(v, 3.1, -3.1) > v.cx); // wraps round the back
  near(distY(v, 100), v.hz + (v.ppr * 9) / 100);
  assert.ok(distY(v, 1000) < distY(v, 100));
  assert.ok(distY(v, 1000) > v.hz);
});

test('land heights', () => {
  assert.ok(coastHeight(1500, -300) > 0);
  assert.equal(coastHeight(1500, 2000), 0);
  const f = ISLANDS.find((q) => q.id === 'shima');
  assert.ok(islandHeight(f, f.x, f.y) > 100);
  assert.equal(islandHeight(f, f.x + 5000, f.y), 0);
});

test('landProfile: where the shore is, and that it is the same as the chart', () => {
  const p = landProfile('coast', 1500, 900);
  assert.ok(p.near < 1000);
  assert.ok(p.shore.some((s) => s >= 100));
  for (let i = 0; i < p.n; i++) if (p.shore[i] > 0) assert.ok(p.top[i] >= -9 / p.shore[i] - 1e-6);
  assert.ok(landProfile('coast', 2000, 25000).near > 20000);
  const s = landProfile('shima', 1800, 12600);
  assert.ok(s.near >= 1000 && s.near <= 1500, `near ${s.near}`);
  assert.deepEqual(landProfile('coast', 1500, 900), p);
  // the shore of the picture is the shore of the chart
  let n1 = 0;
  for (let i = 0; i < p.n; i++) {
    const az = p.a0 + p.da * i;
    if (!(p.shore[i] > 0) || !(Math.cos(az) < -0.5)) continue;
    n1++;
    const at = (d) => [1500 + Math.sin(az) * d, 900 + Math.cos(az) * d];
    assert.ok(isLand(...at(p.shore[i] + 1)), `coast land at ${i}`);
    assert.ok(!isLand(...at(p.shore[i] - 60)), `coast sea at ${i}`);
  }
  assert.ok(n1 > 100);
  let n2 = 0;
  for (let i = 0; i < s.n; i++) {
    if (!(s.shore[i] > 0)) continue;
    n2++;
    const az = s.a0 + s.da * i;
    assert.ok(isLand(1800 + Math.sin(az) * (s.shore[i] + 1), 12600 + Math.cos(az) * (s.shore[i] + 1)), `island land at ${i}`);
  }
  assert.ok(n2 > 50);
});

test('paletteAt: the four seasons give four different seas and lands', () => {
  const ss = ['spring', 'summer', 'autumn', 'winter'];
  const ps = ss.map((season) => paletteAt(12, { season }));
  assert.equal(new Set(ps.map((p) => p.seaMid)).size, 4);
  assert.equal(new Set(ps.map((p) => p.landLit)).size, 4);
  for (const i of [0, 2, 3]) assert.ok(ps[i].accentK > 0, ss[i]);
  assert.equal(ps[1].accentK, 0);
});

test("paletteAt: wind makes the waves, a typhoon's swell and the murk after a rough day", () => {
  const calm = paletteAt(12, { wind: 1 });
  assert.equal(calm.wave, 'calm');
  assert.ok(calm.mirror > 0);
  assert.equal(paletteAt(12, { wind: 4 }).wave, 'normal');
  const chop = paletteAt(12, { wind: 9 });
  assert.equal(chop.wave, 'chop');
  assert.ok(chop.whitecap > 0.5);
  near(paletteAt(12, { swell: true }).amp, paletteAt(12, {}).amp * 1.35, 1e-9);
  const base = paletteAt(12, {});
  const murky = paletteAt(12, { murk: true });
  assert.notEqual(murky.id, base.id);
  assert.notEqual(murky.seaMid, base.seaMid);
  assert.equal(murky.murk, 1);
});

test('tune and lit: grey stays grey, white light changes nothing', () => {
  assert.equal(tune('#808080', 1.5, 1).toLowerCase(), '#808080');
  assert.equal(lit('#336699', '#ffffff').toLowerCase(), '#336699');
});
