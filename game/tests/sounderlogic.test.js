// The sounder screen's pure parts (PLAN_R16B): the layout, the scale steps and, from 段2, the settings and their commands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sounderLayout, scaleStep } from '../src/ui/sounderLogic.js';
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
