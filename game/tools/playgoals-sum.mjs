// playgoals.mjs を seed ごとに回した出力（標準入力かファイル）の最後の1行 JSON を読み、3 seed をまとめた C・E・F を出す。
// Usage: for s in 77 5 123; do node tools/playgoals.mjs $s | tail -1; done | node tools/playgoals-sum.mjs
import { readFileSync } from 'node:fs';
const text = readFileSync(process.argv[2] || 0, 'utf8');
const rows = text.split('\n').filter((l) => l.startsWith('{"playgoals"')).map((l) => JSON.parse(l));
if (!rows.length) {
  console.error('JSON の行がありません（playgoals.mjs の最後の行を渡してください）');
  process.exit(1);
}
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
const q90 = (a) => { const b = a.slice().sort((x, y) => x - y); if (!b.length) return NaN; const k = 0.9 * (b.length - 1); const i = Math.floor(k); return b[i] + (b[Math.min(b.length - 1, i + 1)] - b[i]) * (k - i); };
const near = rows.flatMap((r) => r.nearDaily);
const off = rows.flatMap((r) => r.offDaily);
const Cs = rows.map((r) => med(r.C));
const E = med(off) / Math.max(0.01, med(near));
const F = q90(off) / Math.max(0.01, q90(near));
const so = q90(off) / Math.max(0.01, med(off));
const sn = q90(near) / Math.max(0.01, med(near));
const ok = (b) => (b ? '○' : '×');
console.log(`seed ${rows.map((r) => r.seed).join('・')}（近海 ${near.length}日・沖 ${off.length}日）`);
console.log(`C 近海以外の中央値：${Cs.map((c) => c.toFixed(0)).join('/')}分 → まとめ ${med(Cs).toFixed(1)}分（≦10）${ok(med(Cs) <= 10)}`);
console.log(`E 沖の日ごとの中央値 ${med(off).toFixed(1)}kg ÷ 近海 ${med(near).toFixed(1)}kg = ${E.toFixed(2)}（≧1.0）${ok(E >= 1)}`);
console.log(`F 上位10% 沖 ${q90(off).toFixed(1)}kg ÷ 近海 ${q90(near).toFixed(1)}kg = ${F.toFixed(2)}（≧1.2）${ok(F >= 1.2)}／当たり外れ 沖 ${so.toFixed(2)} 近海 ${sn.toFixed(2)}（沖≧近海）${ok(so >= sn)}`);

// PLAN_R10 段1: 釣っている時間あたりの kg
const nr = rows.flatMap((r) => r.nearRate || []);
const or = rows.flatMap((r) => r.offRate || []);
const ns = rows.flatMap((r) => r.nearStop || []);
const os = rows.flatMap((r) => r.offStop || []);
if (nr.length && or.length) {
  const E2 = med(or) / Math.max(0.01, med(nr));
  const F2 = q90(os) / Math.max(0.01, q90(ns));
  console.log(`E'' 釣っている1時間あたり kg の中央値 沖 ${med(or).toFixed(1)} ÷ 近海 ${med(nr).toFixed(1)} = ${E2.toFixed(2)}（≧1.2）${ok(E2 >= 1.2)}`);
  console.log(`F'' 止まり1回の1時間あたり kg の上位10% 沖 ${q90(os).toFixed(1)} ÷ 近海 ${q90(ns).toFixed(1)} = ${F2.toFixed(2)}（≧1.3）${ok(F2 >= 1.3)}`);
}
