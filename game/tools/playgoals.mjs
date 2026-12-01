// 試遊AIの目標（PLAN_R6 段4）A〜F を1回で測る。
// Usage: node tools/playgoals.mjs [seed=77] [days=61,64,67,70,82,85]
// 数字を変えて試すとき：PLAYBOT_TUNE='{"FRINGE":{"share":0.5},"SATELLITES":{"maxD":2000}}' node tools/playgoals.mjs 77
// （data.js の FRINGE・SATELLITES・OPEN_SEA・OFFSHORE・MOODS_FAR の中身を、この実行の間だけ書き換える）
const C = new URL('../src/core/', import.meta.url).href;
const D = await import(C + 'data.js');
if (process.env.PLAYBOT_TUNE) {
  const t = JSON.parse(process.env.PLAYBOT_TUNE);
  for (const [k, v] of Object.entries(t)) {
    if (Array.isArray(D[k])) v.forEach((o, i) => Object.assign(D[k][i], o));
    else Object.assign(D[k], v);
  }
}
const { AREAS, searchArea, fishArea } = await import('./playbot.mjs');
const seed = Number(process.argv[2] || 77);
const days = (process.argv[3] || '61,64,67,70,82,85').split(',').map(Number);
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
const rows = [];
for (const at of AREAS) {
  const s = days.map((d) => searchArea(seed, d, at, { searchMin: 30, fishMin: 0 }));
  const f = days.map((d) => fishArea(seed, d, at));
  rows.push({
    id: at.id,
    A: med(s.map((r) => r.anyShare)) * 100,
    B: med(s.map((r) => r.first['小'] ?? 30)),
    C: med(s.map((r) => r.first['中'] ?? 30)),
    D: f.reduce((a, r) => a + r.searchMin, 0) / f.length,
    kg: f.reduce((a, r) => a + r.kg, 0) / f.length,
    kgMax: Math.max(...f.map((r) => r.kg)),
    good: f.reduce((a, r) => a + r.good, 0) / Math.max(0.01, f.reduce((a, r) => a + r.hours, 0)), // いい反応（魚群アラーム）の回数／時間
    big: f.reduce((a, r) => a + r.big, 0) / f.length, // 大物の数／日（120分）
    n: f.reduce((a, r) => a + r.n, 0) / f.length,
  });
}
const near = rows[0];
const off = rows.filter((r) => ['北の島より北', '沖・24km', '遠・沖の大島の東'].includes(r.id));
const rest = rows.slice(1);
console.log(`seed ${seed}  tune ${process.env.PLAYBOT_TUNE || '—'}`);
for (const r of rows) console.log(r.id.padEnd(14), `A ${r.A.toFixed(1)}%  B ${r.B.toFixed(0)}分  C ${r.C.toFixed(0)}分  D 探す${r.D.toFixed(0)}分  釣果 ${r.n.toFixed(0)}本 ${r.kg.toFixed(1)}kg（最大 ${r.kgMax.toFixed(1)}kg）  いい反応 ${r.good.toFixed(1)}回/時間  大物 ${r.big.toFixed(2)}本/2時間`);
const E = off.reduce((a, r) => a + r.kg, 0) / off.length / Math.max(0.01, near.kg);
const F = Math.max(...off.map((r) => r.kgMax)) / Math.max(0.01, near.kgMax);
console.log(`A 近海以外の最小 ${Math.min(...rest.map((r) => r.A)).toFixed(1)}%（目標≧6）  B 近海以外の最大 ${Math.max(...rest.map((r) => r.B)).toFixed(0)}分（≦3）  C 最大 ${Math.max(...rest.map((r) => r.C)).toFixed(0)}分（≦10）  D 平均 ${(rest.reduce((a, r) => a + r.D, 0) / rest.length).toFixed(0)}分（≦45）  E ${E.toFixed(2)}（≧1.3）  F ${F.toFixed(2)}（≧2.5）`);
