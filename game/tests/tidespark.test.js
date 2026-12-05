// 海の上の小さな潮のグラフ（PLAN_R15 段1）: a string of SVG, a yellow "now" line that moves with the clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tideSparkSvg } from '../src/ui/screens.js';
import { createWorld } from '../src/core/world.js';
import { dayTimes } from '../src/core/calendar.js';

const cond = () => createWorld(77, 2, dayTimes(2).depart).cond;
const yellow = (svg) => [...svg.matchAll(/<line x1="([\d.]+)"[^>]*stroke="#ffd84d"/g)];

test('the small tide graph is an svg with the curve and exactly one yellow line for now', () => {
  const c = cond();
  const h = dayTimes(2);
  const svg = tideSparkSvg(c, h.depart, h.end, (h.depart + h.end) / 2, { x: 1500, y: 300 });
  assert.match(svg, /^<svg /);
  assert.match(svg, /viewBox="0 0 190 40"/);
  assert.ok(svg.includes('<polyline'));
  assert.equal(yellow(svg).length, 1);
});

test('the yellow line sits in the middle at the middle of the trip and moves right with time', () => {
  const c = cond();
  const h = dayTimes(2);
  const mid = yellow(tideSparkSvg(c, h.depart, h.end, (h.depart + h.end) / 2))[0][1];
  assert.ok(Math.abs(parseFloat(mid) - 95) <= 12, `x ${mid}`);
  const later = yellow(tideSparkSvg(c, h.depart, h.end, h.depart + (h.end - h.depart) * 0.75))[0][1];
  assert.ok(parseFloat(later) > parseFloat(mid));
});

test('no yellow line when now is outside the trip', () => {
  const c = cond();
  const h = dayTimes(2);
  assert.equal(yellow(tideSparkSvg(c, h.depart, h.end, h.depart - 600)).length, 0);
  assert.equal(yellow(tideSparkSvg(c, h.depart, h.end, h.end + 600)).length, 0);
  assert.equal(yellow(tideSparkSvg(c, h.depart, h.end, null)).length, 0);
});

test('a night trip labels the hours past midnight as 0 and 3', () => {
  const c = cond();
  const h = dayTimes(2);
  const svg = tideSparkSvg(c, h.night.depart, h.night.end, null);
  assert.ok(/>18</.test(svg) || />21</.test(svg));
  assert.ok(/>0</.test(svg) || /> ?3</.test(svg), 'past midnight');
});
