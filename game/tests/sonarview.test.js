// The sonar picture's colours and cell map (PLAN_R16 段2): sixteen colours, no blending, a fixed pixel-to-cell map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONAR_COLORS, sonarLevel, PIXEL_INDEX, SONAR_PICTURE_N } from '../src/ui/sonarView.js';
import { SONAR_BEAMS, SONAR_BINS } from '../src/core/sonar.js';

test('the sonar has sixteen colours, weakest first, and a cell value is one step of them', () => {
  assert.equal(SONAR_COLORS.length, 16);
  assert.ok(SONAR_COLORS.every((c) => /^#[0-9a-f]{6}$/.test(c)));
  assert.equal(new Set(SONAR_COLORS).size, 16);
  assert.equal(SONAR_COLORS[0], '#04102a');
  assert.equal(SONAR_COLORS[15], '#701410');
  assert.equal(sonarLevel(0), 0);
  assert.equal(sonarLevel(15), 0);
  assert.equal(sonarLevel(16), 1);
  assert.equal(sonarLevel(255), 15);
  for (let v = 1; v < 256; v++) assert.ok(sonarLevel(v) >= sonarLevel(v - 1) && sonarLevel(v) - sonarLevel(v - 1) <= 1, `value ${v}`);
});

test('the pixel map: ahead of the bow is cell 0, the rim is the last bin; outside the circle nothing', () => {
  const N = SONAR_PICTURE_N;
  assert.equal(N, 320);
  assert.equal(PIXEL_INDEX.length, N * N);
  assert.equal(PIXEL_INDEX[0], -1); // a corner
  // 20 pixels above the middle (straight ahead of the bow): bearing cell 0, bin floor(19.5 / 160 × 128) = 15
  const ahead = PIXEL_INDEX[(N / 2 - 20) * N + N / 2];
  assert.equal(Math.floor(ahead / SONAR_BINS), 0);
  assert.equal(ahead % SONAR_BINS, 15);
  // the top of the picture (bow, at the rim) is bearing cell 0 or the last one, in the last bin
  const rim = PIXEL_INDEX[0 * N + N / 2];
  assert.ok(rim >= 0);
  assert.equal(rim % SONAR_BINS, SONAR_BINS - 1);
  assert.ok([0, SONAR_BEAMS - 1].includes(Math.floor(rim / SONAR_BINS)));
  // a point on the right edge (90° = bearing cell 15)
  const right = PIXEL_INDEX[(N / 2) * N + N - 1];
  assert.equal(Math.floor(right / SONAR_BINS), SONAR_BEAMS / 4);
  for (const ix of PIXEL_INDEX) assert.ok(ix >= -1 && ix < SONAR_BEAMS * SONAR_BINS);
});
