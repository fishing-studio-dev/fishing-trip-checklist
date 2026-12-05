// The sounder screen's pure parts (PLAN_R16B): the layout, the scale steps and, from 段2, the settings and their commands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sounderLayout, scaleStep, gainLut, sounderCommand, loadSounderSet, saveSounderSet, SOUNDER_SET_DEFAULT, SOUNDER_RANGES, zoomWindow, bzTopOf, zoomStep, shownBottom, BOTTOM_COLORS } from '../src/ui/sounderLogic.js';
import { INST_COLORS, INST_LUT32, instLevel } from '../src/ui/instColors.js';
import { SONAR_COLORS, sonarLevel } from '../src/ui/sonarView.js';

test('the sounder picture sits right of the colour bar and under the header, with the A-scope and scale on the right', () => {
  assert.deepEqual(sounderLayout(300, 400), { header: 14, minute: 3, bar: 8, ascope: 22, scale: 34, plotX: 8, plotY: 17, plotW: 236, plotH: 383 });
  // narrow (phones): no header band, colour bar or A-scope, the picture as before
  assert.deepEqual(sounderLayout(200, 150), { header: 0, minute: 0, bar: 0, ascope: 0, scale: 34, plotX: 0, plotY: 0, plotW: 166, plotH: 150 });
  const w = sounderLayout(220, 300);
  assert.equal(w.header, 14); // 220 is wide enough
  assert.equal(sounderLayout(219, 300).header, 0);
});

test('the depth scale steps with the range: 10 m up to 60, 20 up to 120, then 50', () => {
  assert.equal(scaleStep(20), 10);
  assert.equal(scaleStep(40), 10);
  assert.equal(scaleStep(60), 10);
  assert.equal(scaleStep(100), 20);
  assert.equal(scaleStep(120), 20);
  assert.equal(scaleStep(200), 50);
  assert.equal(scaleStep(250), 50);
});

test('the sounder, the side view and the sonar share one table of sixteen colours', () => {
  assert.equal(INST_COLORS.length, 16);
  assert.equal(SONAR_COLORS, INST_COLORS);
  assert.equal(sonarLevel, instLevel);
  assert.equal(instLevel(0), 0);
  assert.equal(instLevel(255), 15);
  assert.equal(INST_LUT32.length, 256);
  // every value of one step is the same pixel; neighbouring steps differ
  assert.equal(INST_LUT32[16], INST_LUT32[31]);
  assert.notEqual(INST_LUT32[15], INST_LUT32[16]);
  assert.equal(new Set(INST_LUT32).size, 16);
});

test('the gain table: 5 changes nothing, higher brings weak echoes up, lower takes them down; always 0 to 0, 255 to 255, never falling', () => {
  const id = gainLut(5);
  for (let i = 0; i < 256; i++) assert.equal(id[i], i);
  assert.ok(gainLut(8)[128] > 128);
  assert.ok(gainLut(2)[128] < 128);
  for (let g = 0; g <= 10; g++) {
    const t = gainLut(g);
    assert.equal(t.length, 256);
    assert.equal(t[0], 0);
    assert.equal(t[255], 255);
    for (let i = 1; i < 256; i++) assert.ok(t[i] >= t[i - 1], `gain ${g} value ${i}`);
  }
});

test('the range keys: up from the automatic 40 m is 60 m by hand; down stops at 10 m; a 200 m sounder never reaches 250', () => {
  const ctx = { autoRange: 40, maxRange: 200 };
  let s = sounderCommand(SOUNDER_SET_DEFAULT, 'rangeUp', ctx);
  assert.equal(s.rangeMode, 'manual');
  assert.equal(s.range, 60);
  for (let i = 0; i < 12; i++) s = sounderCommand(s, 'rangeDown', ctx);
  assert.equal(s.range, 10);
  for (let i = 0; i < 12; i++) s = sounderCommand(s, 'rangeUp', ctx);
  assert.equal(s.range, 200);
  const deep = { autoRange: 40, maxRange: 250 };
  for (let i = 0; i < 12; i++) s = sounderCommand(s, 'rangeUp', deep);
  assert.equal(s.range, 250);
  assert.ok(SOUNDER_RANGES.includes(s.range));
  // down from the automatic 40 m is 30 m
  assert.equal(sounderCommand(SOUNDER_SET_DEFAULT, 'rangeDown', ctx).range, 30);
});

test('the shift: nothing in the automatic range; by hand 10 m a step down to maxRange - range; the automatic range puts it back', () => {
  const ctx = { autoRange: 40, maxRange: 200 };
  assert.deepEqual(sounderCommand(SOUNDER_SET_DEFAULT, 'shiftDown', ctx), SOUNDER_SET_DEFAULT);
  let s = { ...SOUNDER_SET_DEFAULT, rangeMode: 'manual', range: 60 };
  for (let i = 0; i < 30; i++) s = sounderCommand(s, 'shiftDown', ctx);
  assert.equal(s.shift, 140);
  s = sounderCommand(s, 'shiftUp', ctx);
  assert.equal(s.shift, 130);
  for (let i = 0; i < 30; i++) s = sounderCommand(s, 'shiftUp', ctx);
  assert.equal(s.shift, 0);
  s = sounderCommand({ ...s, shift: 100 }, 'rangeAuto', ctx);
  assert.equal(s.rangeMode, 'auto');
  assert.equal(s.shift, 0);
  // a longer range pulls the shift back inside what the sounder sees
  const t = sounderCommand({ ...SOUNDER_SET_DEFAULT, rangeMode: 'manual', range: 60, shift: 140 }, 'rangeUp', ctx);
  assert.equal(t.range, 80);
  assert.equal(t.shift, 120);
});

test('gain, speed and white line commands; the old settings are not changed', () => {
  const before = { ...SOUNDER_SET_DEFAULT };
  let s = sounderCommand(SOUNDER_SET_DEFAULT, 'gainUp', {});
  assert.equal(s.gain, 6);
  assert.deepEqual(SOUNDER_SET_DEFAULT, before);
  for (let i = 0; i < 20; i++) s = sounderCommand(s, 'gainUp', {});
  assert.equal(s.gain, 10);
  for (let i = 0; i < 20; i++) s = sounderCommand(s, 'gainDown', {});
  assert.equal(s.gain, 0);
  let sp = SOUNDER_SET_DEFAULT;
  const seen = [];
  for (let i = 0; i < 4; i++) {
    sp = sounderCommand(sp, 'speed', {});
    seen.push(sp.speed);
  }
  assert.deepEqual(seen, [2, 0.5, 1, 2]);
  assert.equal(sounderCommand(SOUNDER_SET_DEFAULT, 'wl', {}).wl, true);
  assert.equal(sounderCommand(sounderCommand(SOUNDER_SET_DEFAULT, 'wl', {}), 'wl', {}).wl, false);
});

test('the kept settings: a broken or unknown text reads as the defaults, a good one comes back as it was', () => {
  assert.deepEqual(loadSounderSet('{"gain":99,"speed":3}'), SOUNDER_SET_DEFAULT);
  assert.deepEqual(loadSounderSet('not json'), SOUNDER_SET_DEFAULT);
  assert.deepEqual(loadSounderSet(null), SOUNDER_SET_DEFAULT);
  assert.deepEqual(loadSounderSet('[1,2]'), SOUNDER_SET_DEFAULT);
  const set = { ...SOUNDER_SET_DEFAULT, gain: 7, rangeMode: 'manual', range: 80, shift: 20, speed: 2, wl: true };
  assert.deepEqual(loadSounderSet(saveSounderSet(set)), set);
});

test('the knobs cannot reach the simulation: the command takes no voyage and the view never imports one', async () => {
  assert.equal(sounderCommand.length <= 3, true);
  const { readFileSync } = await import('node:fs');
  for (const f of ['../src/ui/sounderLogic.js', '../src/ui/sounderView.js']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/from '\.\.\/core\/voyage/.test(src), `${f} imports the voyage`);
    assert.ok(!/world\.rng|Math\.random/.test(src), `${f} uses a random source`);
  }
});

test('the zoom windows: bottom lock keeps the bottom as a flat line, bottom zoom one window for all, part zoom from its own start', () => {
  assert.deepEqual(zoomWindow('bl', { bottom: 42.3 }, { span: 10 }), { top: 32.3, bottom: 44.3 });
  assert.deepEqual(zoomWindow('bz', { bottom: 42.3 }, { span: 10 }, 30), { top: 30, bottom: 42.5 });
  assert.deepEqual(zoomWindow('mz', { bottom: 42.3 }, { span: 20, mz: 25 }), { top: 25, bottom: 45 });
  // the bottom sits at 5/6 of the bottom-lock window whatever the depth
  for (const b of [12, 42.3, 120]) {
    const w = zoomWindow('bl', { bottom: b }, { span: 10 });
    assert.ok(Math.abs((b - w.top) / (w.bottom - w.top) - 10 / 12) < 1e-6);
  }
});

test('the bottom zoom starts at the middle bottom less the span, to the metre', () => {
  assert.equal(bzTopOf([40, 41, 42], 10), 31);
  assert.equal(bzTopOf([40, 42], 10), 31);
  assert.equal(bzTopOf([5], 10), 0);
  assert.equal(bzTopOf([], 10), 0);
  assert.equal(zoomStep(5), 1);
  assert.equal(zoomStep(10), 2);
  assert.equal(zoomStep(20), 5);
});

test('the zoom commands: the mode turns off -> bl -> bz -> mz -> off, a zoom takes the frequency back to the main one, the span turns 5 -> 10 -> 20 -> 5', () => {
  let s = SOUNDER_SET_DEFAULT;
  const seen = [];
  for (let i = 0; i < 4; i++) {
    s = sounderCommand(s, 'zoom', {});
    seen.push(s.zoom);
  }
  assert.deepEqual(seen, ['bl', 'bz', 'mz', 'off']);
  assert.equal(sounderCommand({ ...SOUNDER_SET_DEFAULT, freq: 'dual' }, 'zoom', {}).freq, 'main');
  const sp = [];
  s = SOUNDER_SET_DEFAULT;
  for (let i = 0; i < 3; i++) {
    s = sounderCommand(s, 'span', {});
    sp.push(s.span);
  }
  assert.deepEqual(sp, [20, 5, 10]);
});

test('the part zoom start moves 1 m a step and stops at the surface and at the bottom of the picture less the span', () => {
  const ctx = { autoRange: 40, maxRange: 200 };
  let s = { ...SOUNDER_SET_DEFAULT, zoom: 'mz', mz: 20 };
  for (let i = 0; i < 100; i++) s = sounderCommand(s, 'mzDown', ctx);
  assert.equal(s.mz, 30); // 40 m shown, 10 m span
  for (let i = 0; i < 100; i++) s = sounderCommand(s, 'mzUp', ctx);
  assert.equal(s.mz, 0);
  // by hand: 20-80 m shown, so the start stops at 70
  let t = { ...SOUNDER_SET_DEFAULT, rangeMode: 'manual', range: 60, shift: 20, zoom: 'mz', mz: 25 };
  for (let i = 0; i < 100; i++) t = sounderCommand(t, 'mzDown', ctx);
  assert.equal(t.mz, 70);
  // a wider span pulls the start back
  assert.equal(sounderCommand({ ...SOUNDER_SET_DEFAULT, mz: 30 }, 'span', { autoRange: 40 }).mz, 20);
});

test('the frequency key: high -> low -> both -> high on a two-frequency sounder; nothing on a single one; away from high the zoom goes off', () => {
  const both = { hasLow: true };
  const seen = [];
  let s = SOUNDER_SET_DEFAULT;
  for (let i = 0; i < 4; i++) {
    s = sounderCommand(s, 'freq', both);
    seen.push(s.freq);
  }
  assert.deepEqual(seen, ['low', 'dual', 'main', 'low']);
  assert.deepEqual(sounderCommand(SOUNDER_SET_DEFAULT, 'freq', { hasLow: false }), SOUNDER_SET_DEFAULT);
  assert.equal(sounderCommand({ ...SOUNDER_SET_DEFAULT, zoom: 'bl' }, 'freq', both).zoom, 'off');
  // a zoom takes the picture back to the high frequency
  assert.equal(sounderCommand({ ...SOUNDER_SET_DEFAULT, freq: 'dual' }, 'zoom', both).freq, 'main');
});

test('the bottom-type band: nothing without a type or outside 5-100 m, and about one in ten is a neighbour', () => {
  assert.equal(shownBottom({ t: 10, bottomCenter: 40 }), -1);
  assert.equal(shownBottom({ t: 10, bottomCenter: 3, bt: 1 }), -1);
  assert.equal(shownBottom({ t: 10, bottomCenter: 120, bt: 1 }), -1);
  const n = [0, 0, 0, 0];
  for (let k = 0; k < 1000; k++) n[shownBottom({ t: k * 0.5, bottomCenter: 40, bt: 1 })]++;
  assert.ok(n[1] >= 850 && n[1] <= 950, `right ${n[1]}`);
  assert.ok(n[0] + n[2] >= 50 && n[0] + n[2] <= 150, `neighbours ${n[0] + n[2]}`);
  assert.equal(n[3], 0);
  assert.equal(BOTTOM_COLORS.length, 4);
});
