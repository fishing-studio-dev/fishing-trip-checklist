// 手引き（R10）: every chapter renders, every method has its chapter, the
// figures are the game's own examples, and the right chapter opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MANUAL_CHAPTERS, manualHtml, chapterFor } from '../src/ui/manual.js';
import { ECHO_EXAMPLES } from '../src/ui/echoExamples.js';
import { METHODS, SEASONALITY, SPECIES } from '../src/core/data.js';

test('every chapter renders without gaps, with the chapter list and the way to the next chapter', () => {
  const ids = new Set();
  for (const ch of MANUAL_CHAPTERS) {
    assert.ok(!ids.has(ch.id), `duplicate ${ch.id}`);
    ids.add(ch.id);
    const html = manualHtml(ch.id);
    assert.ok(!/undefined|NaN|\[object/.test(html), ch.id);
    assert.ok(html.includes(`data-chapter="${ch.id}"`));
    assert.equal((html.match(/class="toc-item/g) || []).length, MANUAL_CHAPTERS.length);
  }
  for (const m of Object.keys(METHODS)) assert.ok(ids.has(m), `a chapter for ${m}`);
});

test('the sounder chapter shows every echo example; the season chapter lists every fish', () => {
  const s = manualHtml('sounder');
  for (const ex of ECHO_EXAMPLES) assert.ok(s.includes(`data-echo="${ex.id}"`), ex.id);
  assert.ok(ECHO_EXAMPLES.length >= 20, `${ECHO_EXAMPLES.length} echo examples`);
  const season = manualHtml('season');
  for (const sp of Object.keys(SEASONALITY)) if (!SPECIES[sp].bait) assert.ok(season.includes(SPECIES[sp].name), sp);
  assert.match(manualHtml('oyogase'), /まず一本釣りでアジを釣る/);
  assert.match(manualHtml('tide'), /通説どおりにいかない日もあります/);
});

test('the manual opens at the chapter that fits: the method at sea, the start in port', () => {
  assert.equal(chapterFor({ atSea: true, method: 'jigging' }), 'jigging');
  assert.equal(chapterFor({ atSea: true, method: null }), 'sounder');
  assert.equal(chapterFor({ atSea: false }), 'start');
  assert.match(manualHtml('nope'), /はじめに/); // an unknown chapter falls back to the first
});

test('PLAN_R16: the sonar chapter has the cone figure and the nine ways to read it; the keys chapter lists the sonar keys', () => {
  const s = manualHtml('search');
  assert.match(s, /<svg class="mfig" viewBox="0 0 320 150"/);
  assert.match(s, /ここから先は海底が映る（輪）/);
  assert.match(s, /群れ：映る/);
  assert.match(s, /群れ：映らない/);
  assert.equal((s.match(/<li>/g) || []).length >= 11, true);
  assert.match(s, /俯角 5°：表層〜中層を遠くまで/);
  assert.match(s, /何の魚かは出ません。真上で魚探に映して確かめます/);
  assert.ok(!/150〜600m/.test(s));
  const k = manualHtml('keys');
  assert.match(k, /<b>, \.<\/b> 距離、<b>Y U<\/b> 俯角を浅く／深く、<b>J<\/b> 刻み/);
});
