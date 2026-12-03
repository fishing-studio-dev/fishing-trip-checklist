// 成績表：同じ物差しで測って docs-scores/ に残し、前回との差を表で出す。
// Usage: node tools/scorecard.mjs [--stamp YYYY-MM-DD-HHMM] [--econ-range 30000,60000] [--search-days 61,70]（playgoals の既定は 61,64,67,70,82,85。時間のため減らしている）
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fullGearVoyage } from './simbench.mjs';
import { econRows } from './econone.mjs';
import { AREAS, searchArea, fishArea } from './playbot.mjs';
import * as V from '../src/core/voyage.js';

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : def; };
const pad = (n) => String(n).padStart(2, '0');
const nowStamp = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`; };
const stamp = opt('--stamp', nowStamp());
const [lo, hi] = opt('--econ-range', '30000,60000').split(',').map(Number);
const searchDays = opt('--search-days', '61,70').split(',').map(Number);
const dir = fileURLToPath(new URL('../docs-scores/', import.meta.url));
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const r3 = (x) => Math.round(x * 1000) / 1000;
const r1 = (x) => Math.round(x * 10) / 10;

// 重い測定は別プロセスで並べて走らせる（sim だけは時間を測るので、ほかが動いていない間に先に走らせる）。
// 子プロセスは --part で呼ばれ、結果の JSON を1行だけ標準出力に出す。
function simOnce() {
  const { v } = fullGearVoyage({ day: 38, method: 'handline', x: 2000, y: 26500 });
  V.advanceVoyage(v, 60); // 温める
  const ms = [];
  for (let i = 0; i < 6000; i++) { const t = performance.now(); V.stepVoyage(v); ms.push(performance.now() - t); } // 0.1秒×6000 = 600秒
  ms.sort((a, b) => a - b);
  return { mean: mean(ms), p99: ms[Math.floor(0.99 * (ms.length - 1))], max: ms[ms.length - 1] };
}
function simPart() {
  const runs = [simOnce(), simOnce(), simOnce()];
  return { meanMs: r3(med(runs.map((r) => r.mean))), p99Ms: r3(med(runs.map((r) => r.p99))), maxMs: r3(med(runs.map((r) => r.max))) };
}
const ECON = { handline_skiff_Lv1: ['handline', 1, 'skiff_1'], otoshikomi_cruiser_Lv10: ['otoshikomi', 10, 'cruiser_2'] };
function econPart(key) {
  const [m, level, boat] = ECON[key];
  const rows = econRows(m, [10, 11, 12, 13], level, boat, 0).filter((r) => r.net != null);
  const f = (k) => ({ avg: Math.round(mean(rows.map((r) => r[k]))), max: Math.max(...rows.map((r) => r[k])) });
  return { days: rows.length, sales: f('sales'), cost: f('cost'), net: f('net') };
}
// playgoals と同じ測り方（playbot の searchArea・fishArea）。近海以外の地点
function searchPart(seed) {
  const rest = AREAS.slice(1);
  const C = rest.map((at) => med(searchDays.map((d) => searchArea(seed, d, at, { searchMin: 30, fishMin: 0 }).first['中'] ?? 30)));
  const fs = rest.flatMap((at) => searchDays.map((d) => fishArea(seed, d, at)));
  const searchMin = fs.reduce((a, r) => a + r.searchMin, 0);
  const totalMin = fs.reduce((a, r) => a + r.hours * 60, 0);
  return { seed, firstGoodMin: med(C), searchShare: searchMin / Math.max(1, totalMin) };
}
const part = opt('--part', null);
if (part) {
  const [kind, arg] = part.split(':');
  console.log(JSON.stringify(kind === 'sim' ? simPart() : kind === 'econ' ? econPart(arg) : searchPart(Number(arg))));
  process.exit(0);
}
const self = fileURLToPath(import.meta.url);
const runPart = (p) => new Promise((resolve, reject) => {
  const c = spawn(process.execPath, [self, '--part', p, '--search-days', searchDays.join(',')], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  c.stdout.on('data', (d) => { out += d; });
  c.on('close', (code) => (code === 0 ? resolve(JSON.parse(out.trim().split('\n').pop())) : reject(new Error(`${p} exited ${code}`))));
});
const t0 = Date.now();
const sim = await runPart('sim');
const seeds = [77, 101, 2026];
const [e1, e2, ...ps] = await Promise.all([runPart('econ:handline_skiff_Lv1'), runPart('econ:otoshikomi_cruiser_Lv10'), ...seeds.map((s) => runPart(`search:${s}`))]);
const econ = { handline_skiff_Lv1: e1, otoshikomi_cruiser_Lv10: e2 };
const search = {
  days: searchDays,
  note: 'firstGoodMin = playgoals の C（近海以外の地点の「中くらいの反応まで」の分の中央値、seed の中央値）、searchSharePct = playgoals の D（探していた分）÷ 操業時間',
  perSeed: ps.map((s) => ({ seed: s.seed, firstGoodMin: r1(s.firstGoodMin), searchSharePct: r1(s.searchShare * 100) })),
  firstGoodMin: r1(med(ps.map((s) => s.firstGoodMin))),
  searchSharePct: r1(mean(ps.map((s) => s.searchShare)) * 100),
};

let git = '';
try { git = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim(); } catch { git = 'unknown'; }

mkdirSync(dir, { recursive: true });
const prevName = readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d-\d{4}\.json$/.test(f) && f !== `${stamp}.json`).sort().filter((f) => f < `${stamp}.json`).pop();
const prev = prevName ? JSON.parse(readFileSync(dir + prevName, 'utf8')) : null;
const cur = { stamp, git, sim, econ, search };
writeFileSync(`${dir}${stamp}.json`, JSON.stringify(cur, null, 2) + '\n');

// --- 差の表
const items = (s) => {
  const o = [];
  o.push(['sim 平均 ms/歩', s.sim.meanMs, 'low'], ['sim p99 ms/歩', s.sim.p99Ms, 'low'], ['sim 最大 ms/歩', s.sim.maxMs, 'low']);
  for (const [k, e] of Object.entries(s.econ)) {
    o.push([`econ ${k} 売上 平均`, e.sales.avg, 'none'], [`econ ${k} 経費 平均`, e.cost.avg, 'none'], [`econ ${k} 純益 平均`, e.net.avg, 'range'], [`econ ${k} 純益 最大`, e.net.max, 'range'], [`econ ${k} 経費率`, r3(e.cost.avg / Math.max(1, e.sales.avg)), 'low']);
  }
  o.push(['search いい反応まで 分', s.search.firstGoodMin, 'low'], ['search 探していた割合 %', s.search.searchSharePct, 'none']);
  return o;
};
console.log(`成績表 ${stamp}（git ${git}）。保存：docs-scores/${stamp}.json　走った時間 ${Math.round((Date.now() - t0) / 1000)}秒`);
console.log(`減らしたもの：search は playgoals の既定の日 61,64,67,70,82,85 のうち ${searchDays.join(',')} だけ（重いため）。sim の測定のあと econ 2本と search 3seed を並べて走らせた。`);
if (!prev) console.log('前の記録がないので差は出しません。');
else {
  const before = new Map(items(prev).map((x) => [x[0], x[1]]));
  console.log(`\n前：${prev.stamp}（git ${prev.git}）\n\n| 項目 | 前 | 今 | 差 | 良くなったか |\n| --- | --- | --- | --- | --- |`);
  for (const [name, now, kind] of items(cur)) {
    const b = before.get(name);
    if (b == null) { console.log(`| ${name} | — | ${now} | — | — |`); continue; }
    const d = r3(now - b);
    let good = '—';
    if (kind === 'low') good = d < 0 ? '○' : d > 0 ? '×' : '＝';
    else if (kind === 'range') { const inB = b >= lo && b <= hi, inN = now >= lo && now <= hi; good = inN ? (inB ? '○（範囲内）' : '○') : (inB ? '×（範囲外に）' : '×（範囲外）'); }
    console.log(`| ${name} | ${b} | ${now} | ${d > 0 ? '+' : ''}${d} | ${good} |`);
  }
}
