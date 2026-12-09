// 漁師仲間の釣果は、ショボいプレイヤー（ボットの1時間の約4割）と同じくらい。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefingReports } from '../src/core/reports.js';
import { PEER_CATCH } from '../src/core/data.js';

test('仲間の釣果：一本釣りは1回あたり中央値14尾以下・最大でも28尾、落とし込みは3本以下（以前は中央値29尾・最大70尾／最大6本）', () => {
  assert.deepEqual(PEER_CATCH, { handline: 0.4, otoshikomi: 0.4 });
  const hand = [];
  const oto = [];
  for (const seed of [77, 5]) {
    for (let d = 7; d <= 66; d++) {
      for (const r of briefingReports(seed, d)) {
        if (r.kind !== 'catch' || r.count == null) continue;
        if (r.originId.includes('-hit-')) continue; // PLAN_R20 段2: 源さん's 当たり rumour is a stranger's big day, not a peer's own catch
        if (r.methodId === 'handline' && r.speaker !== 'araki') hand.push(r.count); // 荒木船長's far grounds run bigger (see offshore.test.js)
        if (r.speaker === 'araki') assert.ok(r.count <= 28, `荒木 ${r.count}`);
        if (r.methodId === 'otoshikomi') oto.push(r.count);
      }
    }
  }
  hand.sort((a, b) => a - b);
  assert.ok(hand.length > 100, `${hand.length} reports`);
  assert.ok(hand[Math.floor(hand.length / 2)] <= 14, `median ${hand[Math.floor(hand.length / 2)]}`);
  assert.ok(hand[hand.length - 1] <= 28, `max ${hand[hand.length - 1]}`);
  assert.ok(oto.length > 20 && Math.max(...oto) <= 3, `otoshikomi max ${Math.max(...oto)}`);
});
