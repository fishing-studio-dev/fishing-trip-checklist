// 窓の並べ方 (PLAN_R9 段5): default layouts do not overlap, a missing window's place goes to its neighbour, saved layouts are read safely.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPhoneLayout, savePhoneLayout, resetPhoneLayout, defaultPhoneLayout, swapInto, clampShare, PHONE_KINDS, DEFAULT_LAYOUTS, PRESETS, defaultLayout, fillLayout, fillSteps, unfillLayout, loadBoat, boxesOf, presetFor, loadLayout, saveLayout, resetLayouts, overlapsOf, packLayout } from '../src/ui/layout.js';

const overlap = (a, b) => a[0] < b[0] + b[2] - 1e-6 && b[0] < a[0] + a[2] - 1e-6 && a[1] < b[1] + b[3] - 1e-6 && b[1] < a[1] + a[3] - 1e-6;
const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('the default layouts: every window inside the workspace and none over another', () => {
  for (const [mode, presets] of Object.entries(DEFAULT_LAYOUTS)) {
    for (const [name, layout] of Object.entries(presets)) {
      const keys = Object.keys(layout);
      for (const k of keys) {
        const [x, y, w, h] = layout[k];
        assert.ok(x >= 0 && y >= 0 && x + w <= 100 + 1e-6 && y + h <= 100 + 1e-6 && w > 0 && h > 0, `${mode}/${name}/${k}`);
      }
      for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) assert.ok(!overlap(layout[keys[i]], layout[keys[j]]), `${mode}/${name}: ${keys[i]} over ${keys[j]}`);
    }
  }
  assert.deepEqual(Object.keys(DEFAULT_LAYOUTS.pc).sort(), [...PRESETS].sort());
});

test('fillLayout: a window that is not there gives its place to the neighbour that shares an edge', () => {
  const l = defaultLayout('pc', 'search');
  const f = fillLayout(l, ['chart', 'msgs', 'sounder', 'op']); // no sonar
  assert.deepEqual(f.chart, [0, 0, 32, 100]);
  assert.equal(f.sonar, undefined);
  const g = fillLayout(l, ['chart', 'sonar', 'sounder']); // no op, no msgs
  assert.deepEqual(g.sounder, [64, 0, 36, 100]);
  const h = fillLayout(defaultLayout('pc', 'chartBig'), ['chart', 'msgs', 'sounder', 'op']); // chart big without the sonar: op takes the column
  assert.deepEqual(h.op, [82, 0, 18, 100]);
  for (const out of [f, g, h]) {
    const ks = Object.keys(out);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) assert.ok(!overlap(out[ks[i]], out[ks[j]]));
  }
});

test('boxesOf: pixel boxes with a gap between neighbours, none over another', () => {
  const b = boxesOf(fillLayout(defaultLayout('pc', 'fish'), ['chart', 'sonar', 'msgs', 'sounder', 'op']), 1264, 646, 8);
  const ks = Object.keys(b);
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const p = b[ks[i]];
    const q = b[ks[j]];
    assert.ok(!(p.left < q.left + q.width && q.left < p.left + p.width && p.top < q.top + q.height && q.top < p.top + p.height), `${ks[i]} ${ks[j]}`);
  }
  assert.ok(b.chart.left === 4 && b.chart.top === 4);
});

test('presetFor: the automatic 探す⇄釣る follows the operation; the big chart and 見る are chosen by the player', () => {
  assert.equal(presetFor({ operating: false }), 'search');
  assert.equal(presetFor({ operating: true }), 'fish');
  assert.equal(presetFor({ operating: true, auto: false }), 'search');
  assert.equal(presetFor({ operating: true, chartBig: true }), 'chartBig');
  assert.equal(presetFor({ watch: true }), 'watch');
});

test('saved layouts: read per mode and preset, completed from the default; an unreadable one gives the default and is not deleted', () => {
  const st = memory();
  assert.deepEqual(loadLayout('pc', 'search', st), defaultLayout('pc', 'search'));
  assert.ok(saveLayout('pc', 'search', { chart: [0, 0, 40, 40] }, st));
  const l = loadLayout('pc', 'search', st);
  assert.deepEqual(l.chart, [0, 0, 40, 40]);
  assert.deepEqual(l.sonar, defaultLayout('pc', 'search').sonar);
  assert.deepEqual(loadLayout('pc', 'fish', st), defaultLayout('pc', 'fish'));
  st.setItem('ryoshi-game:layout:pc:fish', '{not json');
  assert.deepEqual(loadLayout('pc', 'fish', st), defaultLayout('pc', 'fish'));
  assert.equal(st.getItem('ryoshi-game:layout:pc:fish'), '{not json', 'not deleted');
  resetLayouts(st);
  assert.equal(st.getItem('ryoshi-game:layout:pc:search'), null);
  assert.equal(loadLayout('land', 'search', st), null, 'no default for a mode that has none yet');
});

test('overlapsOf and packLayout: overlapping windows are found and pushed apart', () => {
  const l = defaultLayout('pc', 'search');
  assert.equal(overlapsOf(l).length, 0);
  l.sonar = [0, 20, 28, 48]; // pulled up over the chart
  const hits = overlapsOf(l);
  assert.ok(hits.some(([a, b]) => [a, b].includes('chart') && [a, b].includes('sonar')));
  const packed = packLayout(l);
  assert.equal(overlapsOf(packed).length, 0);
  for (const r of Object.values(packed)) assert.ok(r[1] + r[3] <= 100.3 && r[0] + r[2] <= 100.3);
});

test('the sea view takes no place: no default has a stage; a saved stage is dropped; a saved sea window is kept (PLAN_R11 段0)', () => {
  for (const p of PRESETS) assert.ok(!('stage' in DEFAULT_LAYOUTS.pc[p]), p);
  const m = memory();
  m.setItem('ryoshi-game:layout:pc:search', JSON.stringify({ v: 1, panels: { stage: [28, 0, 36, 76], chart: [0, 0, 30, 50] } }));
  const a = loadLayout('pc', 'search', m);
  assert.ok(!('stage' in a));
  assert.deepEqual(a.chart, [0, 0, 30, 50]);
  assert.ok(!('sea' in loadLayout('pc', 'fish', m)));
});

test('PLAN_R12: fillSteps records which window took the place of the one that is not there', () => {
  const r = fillSteps(defaultLayout('pc', 'search'), ['chart', 'sounder', 'op', 'msgs']);
  assert.equal(r.steps.length, 1);
  assert.equal(r.steps[0].hidden, 'sonar');
  assert.equal(r.steps[0].into, 'chart');
  assert.deepEqual(r.steps[0].union, [0, 0, 32, 100]);
  assert.deepEqual(r.out, fillLayout(defaultLayout('pc', 'search'), ['chart', 'sounder', 'op', 'msgs']));
});

test('PLAN_R12: unfillLayout puts a closed window back inside the one that held its place, in the same share', () => {
  const base = defaultLayout('pc', 'search');
  const present = ['chart', 'sounder', 'op', 'msgs'];
  const shown = fillLayout(base, present);
  assert.deepEqual(unfillLayout(base, present, shown), base, 'nothing touched: the same layout');
  const wide = unfillLayout(base, present, { ...shown, chart: [0, 0, 40, 100] });
  assert.deepEqual(wide.chart, [0, 0, 40, 46]);
  assert.deepEqual(wide.sonar, [0, 46, 40, 54]);
  assert.deepEqual(wide.sounder, shown.sounder);
  assert.deepEqual(wide.op, shown.op);
  assert.deepEqual(wide.msgs, shown.msgs);
  const short = unfillLayout(base, present, { ...shown, chart: [0, 0, 32, 80] });
  assert.deepEqual(short.chart, [0, 0, 32, 36.8]);
  assert.deepEqual(short.sonar, [0, 36.8, 32, 43.2]);
  const moved = unfillLayout(base, present, { ...shown, chart: [10, 10, 32, 90] });
  assert.deepEqual(moved.chart, [10, 10, 32, 41.4]);
  assert.deepEqual(moved.sonar, [10, 51.4, 32, 48.6]);
});

test('PLAN_R12: where the boat is shown is kept with the layout; an old 海の様子 window counts as its middle', () => {
  const m = memory();
  assert.equal(loadBoat('pc', 'search', m), null);
  m.setItem('ryoshi-game:layout:pc:search', JSON.stringify({ v: 1, panels: {}, boat: [30, 40] }));
  assert.deepEqual(loadBoat('pc', 'search', m), [30, 40]);
  m.setItem('ryoshi-game:layout:pc:search', JSON.stringify({ v: 1, panels: {}, boat: [120, 40] }));
  assert.equal(loadBoat('pc', 'search', m), null);
  m.setItem('ryoshi-game:layout:pc:search', JSON.stringify({ v: 1, panels: { sea: [32, 0, 30, 60] } }));
  assert.deepEqual(loadBoat('pc', 'search', m), [47, 30]);
  assert.ok(!('sea' in loadLayout('pc', 'search', m)), 'the old window is not a window any more');
  m.setItem('ryoshi-game:layout:pc:search', '{broken');
  assert.equal(loadBoat('pc', 'search', m), null);
  assert.equal(m.getItem('ryoshi-game:layout:pc:search'), '{broken', 'an unreadable save is left where it is');
  assert.ok(saveLayout('pc', 'fish', { ...defaultLayout('pc', 'fish'), sea: [1, 1, 10, 10] }, m, [30, 40]));
  const o = JSON.parse(m.getItem('ryoshi-game:layout:pc:fish'));
  assert.deepEqual(o.boat, [30, 40]);
  assert.ok(!('sea' in o.panels));
  assert.ok(saveLayout('pc', 'fish', defaultLayout('pc', 'fish'), m));
  assert.ok(!('boat' in JSON.parse(m.getItem('ryoshi-game:layout:pc:fish'))));
});

test('phone layouts (PLAN_R11 段2): defaults, a safe load, saving, swapping and clamping', () => {
  const m = memory();
  assert.deepEqual(loadPhoneLayout('portFish', m), defaultPhoneLayout('portFish'));
  assert.deepEqual(loadPhoneLayout('landInst', m).cols, ['chart', 'sounder', 'sonar', 'op']);
  const lay = defaultPhoneLayout('portFish');
  lay.slots = swapInto(lay.slots, 'top', 'chart');
  lay.rows = [0.35, 0.4];
  lay.split = 0.4;
  assert.ok(savePhoneLayout('portFish', lay, m));
  assert.deepEqual(loadPhoneLayout('portFish', m), lay);
  assert.equal(lay.slots.top, 'chart');
  assert.equal(lay.slots.bl, 'sounder');
  // a saved layout that is not valid (a window twice, shares out of range, too much room) gives way to the default and is not deleted
  for (const bad of [
    { v: 1, slots: { top: 'chart', mid: 'chart', bl: 'sonar', br: 'op' }, rows: [0.3, 0.4], split: 0.5 },
    { v: 1, slots: { top: 'sounder', mid: 'op', bl: 'chart', br: 'sonar' }, rows: [0.05, 0.4], split: 0.5 },
    { v: 1, slots: { top: 'sounder', mid: 'op', bl: 'chart', br: 'sonar' }, rows: [0.6, 0.6], split: 0.5 },
    { v: 1, slots: { top: 'sounder', mid: 'op', bl: 'chart', br: 'sonar' }, rows: [0.3, 0.4], split: 0.9 },
  ]) {
    m.setItem(PHONE_KINDS.portFish.key, JSON.stringify(bad));
    assert.deepEqual(loadPhoneLayout('portFish', m), defaultPhoneLayout('portFish'));
    assert.equal(m.getItem(PHONE_KINDS.portFish.key), JSON.stringify(bad));
  }
  m.setItem(PHONE_KINDS.portFish.key, '{not json');
  assert.deepEqual(loadPhoneLayout('portFish', m), defaultPhoneLayout('portFish'));
  assert.equal(m.getItem(PHONE_KINDS.portFish.key), '{not json');
  resetPhoneLayout('portFish', m);
  assert.equal(m.getItem(PHONE_KINDS.portFish.key), null);
  // columns: an order and widths that are normalised
  assert.ok(savePhoneLayout('landInst', { v: 1, cols: ['op', 'chart', 'sounder', 'sonar'], widths: [0.2, 0.2, 0.4, 0.2] }, m));
  const c = loadPhoneLayout('landInst', m);
  assert.deepEqual(c.cols, ['op', 'chart', 'sounder', 'sonar']);
  assert.ok(Math.abs(c.widths.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.deepEqual(swapInto(['chart', 'sounder', 'sonar', 'op'], 0, 'op'), ['op', 'sounder', 'sonar', 'chart']);
  assert.equal(clampShare(0.9, 600), 0.7);
  assert.equal(clampShare(0.01, 600), 0.1);
  assert.equal(clampShare(0.01, 300), 0.2); // (60 px of 300)
  assert.equal(clampShare(0.6, 600, 0.45), 0.45);
});
