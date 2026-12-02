// three.js + three-vrm で主人公 VRM を実際に読み込み、仕様どおりか確かめてスクリーンショットを撮る。
import { test, expect } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';

const SCREENS = 'test-results/screens';
mkdirSync(SCREENS, { recursive: true });

// spec/character.toml の [expressions].required を読む（TOML の 1 行だけなので正規表現で十分）
const spec = readFileSync(new URL('../../spec/character.toml', import.meta.url), 'utf8');
const required = JSON.parse((spec.match(/^required\s*=\s*(\[.*\])/m) ?? [, '[]'])[1]);

async function open(page, query) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/?animate=0&${query}`);
  await page.waitForFunction(() => window.__VIEWER__?.loaded || window.__VIEWER__?.error, null, { timeout: 90_000 });
  await page.waitForFunction(() => window.__VIEWER__.rendered > 3);
  return { state: await page.evaluate(() => window.__VIEWER__), errors };
}

test('VRM 1.0 として読み込め、必須の表情とヒューマノイドがそろっている', async ({ page }) => {
  const { state, errors } = await open(page, 'view=front');
  expect(state.error).toBeNull();
  expect(state.metaVersion).toBe('1');
  for (const e of required) expect(state.expressions, `表情 ${e}`).toContain(e);
  for (const b of ['hips', 'spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg']) {
    expect(state.humanBones, `ボーン ${b}`).toContain(b);
  }
  expect(state.heightM).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
  console.log(`tris=${Math.round(state.triangles)} materials=${state.materials} height=${state.heightM}m`);
});

for (const view of ['front', 'side', 'back', 'three_quarter']) {
  test(`スクリーンショット: ${view}`, async ({ page }) => {
    const { state } = await open(page, `view=${view}`);
    expect(state.error).toBeNull();
    await page.screenshot({ path: `${SCREENS}/${view}.png` });
  });
}

for (const expr of ['happy', 'aa', 'blink']) {
  test(`表情: ${expr}`, async ({ page }) => {
    const { state } = await open(page, `view=front&expr=${expr}`);
    test.skip(!state.expressions.includes(expr), `${expr} がないためスキップ`);
    await page.screenshot({ path: `${SCREENS}/expr_${expr}.png` });
  });
}
