// 見本ページ（docs/plan_r17/keshiki-real10.html）を作る：real.js を1本にまとめて、型（page-real.tpl.html）に入れる。
// 使い方：node docs/plan_r17/real/build.mjs （esbuild は game/node_modules のもの。無ければ game で npm install --no-save esbuild@0.28.2）
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const bin = process.env.ESBUILD_BIN || join(root, 'game/node_modules/.bin/esbuild');
if (!existsSync(bin)) throw new Error('esbuild が見つかりません: ' + bin);
const js = execFileSync(bin, [join(here, 'real.js'), '--bundle', '--format=iife', '--minify', '--target=es2020'], { encoding: 'utf8', maxBuffer: 1 << 26 });
const tpl = readFileSync(join(here, '../page-real.tpl.html'), 'utf8');
if (!tpl.includes('/*__SCENES__*/')) throw new Error('型に /*__SCENES__*/ がありません');
const out = tpl.replace('/*__SCENES__*/', () => js.replace(/<\/script/gi, '<\\/script'));
writeFileSync(join(here, '../keshiki-real10.html'), out);
console.log(`keshiki-real10.html ${(out.length / 1024).toFixed(0)} KB（描画コード ${(js.length / 1024).toFixed(0)} KB）`);
