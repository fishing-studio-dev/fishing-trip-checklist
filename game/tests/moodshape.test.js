// 反応の形と食い: a school on the feed stands up off the bottom, a sulking one lies on it (PLAN_R6 段3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOODS_FAR, MOOD_SHAPE } from '../src/core/data.js';
import { moodOf } from '../src/core/season.js';
import { normalizeSchool, schoolPose, offBottomAt } from '../src/core/world.js';
import { briefingReports } from '../src/core/reports.js';
import { createWorld } from '../src/core/world.js';
import { CALM } from './helpers.js';

const school = (extra = {}) => normalizeSchool({ id: 'M', species: 'aji', a: { x: 1500, y: 2000 }, counts: { s: 100, m: 300, l: 100 }, sigmaH: 40, sigmaZ: 3, orbitR: 0, ...extra });
const world = (schools) => createWorld(77, 20, 8 * 3600, { conditions: CALM, schools });
const withMood = (extra, id) => ({ ...school(extra), mood: { id, k: 1 } });

test('a school on the feed stands higher off the bottom than a usual one, a sulking one lower (アジ・マダイ・イサキ)', () => {
  for (const species of ['aji', 'madai', 'isaki']) {
    const w = world([]);
    const off = (id) => offBottomAt(withMood({ species }, id), 8 * 3600, w);
    assert.ok(off('hot') > off('usual') && off('usual') > off('dull'), `${species}: ${off('hot')} / ${off('usual')} / ${off('dull')}`);
  }
});

test('mid-water fish (青物) come up on the feed and sink when sulking; 根魚 do not change with the mood', () => {
  const w = world([]);
  const zOf = (species, id, extra = {}) => schoolPose(withMood({ species, a: { x: 2000, y: 12000 }, ...extra }, id), 8 * 3600, w).z;
  assert.ok(zOf('buri', 'hot') < zOf('buri', 'usual') && zOf('buri', 'usual') < zOf('buri', 'dull'));
  for (const id of ['hot', 'dull']) assert.equal(zOf('kasago', id, { a: { x: 2000, y: 2250 } }), zOf('kasago', 'usual', { a: { x: 2000, y: 2250 } }));
  assert.equal(offBottomAt(withMood({ species: 'kasago' }, 'hot'), 8 * 3600, w), offBottomAt(withMood({ species: 'kasago' }, 'usual'), 8 * 3600, w));
});

test('the spread: wider across and up and down on the feed, tighter when sulking', () => {
  const w = world([]);
  const p = (id) => schoolPose(withMood({}, id), 8 * 3600, w);
  assert.ok(p('hot').hs > 1 && p('dull').hs < 1 && (p('usual').hs || 1) === 1);
  assert.ok(p('hot').zs > p('usual').zs && p('usual').zs > p('dull').zs);
});

test('moodOf: out at sea (w = 1) the days are all or nothing — more 食いが立つ and more 渋い than near the port', () => {
  const count = (w) => {
    const c = { hot: 0, dull: 0 };
    for (let i = 0; i < 4000; i++) {
      const m = moodOf(77, 30 + (i % 40), `school-${i}`, w);
      if (m.id in c) c[m.id]++;
    }
    return c;
  };
  const far = count(1);
  const near = count(0);
  assert.ok(far.hot / 4000 > 0.15 && far.hot / 4000 < 0.27, `far hot ${far.hot / 4000}`);
  assert.ok(far.dull / 4000 > 0.15 && far.dull / 4000 < 0.27, `far dull ${far.dull / 4000}`);
  assert.ok(near.hot / 4000 < 0.09 && near.dull / 4000 > 0.07 && near.dull / 4000 < 0.13, `near ${near.hot / 4000} ${near.dull / 4000}`);
  assert.equal(moodOf(77, 30, 'x', 0.4).id, moodOf(77, 30, 'x', 0).id, 'below w 0.5 the near table is used');
  assert.ok(Math.abs(MOODS_FAR.reduce((a, m) => a + m.p, 0) - 1) < 1e-9 && MOOD_SHAPE.hot.off > 1 && MOOD_SHAPE.dull.off < 1);
});

test('the two new rules of thumb come in the morning briefing on their days', () => {
  const said = (pred) => {
    let n = 0;
    for (let d = 10; d <= 60; d++) if (briefingReports(77, d).some(pred)) n++;
    return n;
  };
  const gen = said((r) => /べったり張り付いとる/.test(r.text) && r.speaker === 'gen');
  const araki = said((r) => /浮いた反応に当たれば/.test(r.text) && r.speaker === 'araki');
  assert.ok(gen >= 5, `gen ${gen}`);
  assert.ok(araki >= 5, `araki ${araki}`);
});
