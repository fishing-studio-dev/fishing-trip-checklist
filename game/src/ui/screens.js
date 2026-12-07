// HTML for the menu screens. Pure functions of state -> markup.
import { PORT, OFFSHORE, TRIAL, EQUIPMENT, BOATS, ECONOMY, METHODS, SPECIES, PEERS, CREW, GUIDES, DIFFICULTY, SEASONALITY, ECHO, ORDERS, skillForLevel, trollSkillForLevel, longlineSkillForLevel, fits, LONGLINE_LINES } from '../core/data.js';
import { xpProgress, cycleEstimate, trollCycleEstimate, levelFromXp } from '../core/progress.js';
import { purchasePreview, boatOffers, planBoatPurchase } from '../core/economy.js';
import { itemPrice, boatPrice, tradeInOf, extraLinePrice, sellPrice, marketBoard, difficultyOf, costsOf } from '../core/market.js';
import { forecastText, fmtClock, fmtClockNight, tideCurve, tideOfDay } from '../core/sea.js';
import { calendarOf, dayTimes, SEASON_DAYS, YEAR_DAYS } from '../core/calendar.js';
import { ordersOffered, activeOrders } from '../core/orders.js';
import { yearSummary } from '../core/review.js';
import { MARK_KINDS, markTitle, savedToday } from '../core/marks.js';
import { almanacOf } from '../core/almanac.js';
import { reportLine, KIND_LABEL } from '../core/reports.js';
import { similarLogs, todaysReports, timeBandLabel, logTags, opRate, gearOfType, logGearItems, methodGear } from '../core/knowledge.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${Math.round(n).toLocaleString('ja-JP')}${ECONOMY.currency}`;
const sec = (s) => `${Math.round(s)}秒`;
const unitOf = (methodId) => SPECIES[METHODS[methodId || 'handline'].target].unit;

function saveLine(st) {
  if (!st) return '<span class="note">まだ保存していません</span>';
  if (st.ok) return `<span class="save-ok">保存済み</span><span class="note">（${esc(new Date(st.at).toLocaleString('ja-JP'))}・${esc(st.reason || '')}）</span>`;
  return `<span class="save-bad">保存できませんでした：${esc(st.error)}</span> <button type="button" class="mini" data-act="retrySave">再試行</button>`;
}

function itemOf(profile, slotId) {
  const inst = profile.boat.slots[slotId];
  return inst ? EQUIPMENT[inst.itemId] : null;
}

const LABEL_CLASS = {
  今朝の確認情報あり: 'good',
  昨日の情報あり: 'good',
  自分の実績あり: 'good',
  似た条件の記録あり: 'good',
  前は釣れなかった: 'warn',
  情報が古い: 'warn',
  反応なしの報告あり: 'warn',
  まだ話が少ない: '',
  初めての場所: '',
  装備が必要: 'warn',
};
const labelHtml = (l) => `<span class="tag ${LABEL_CLASS[l] || ''}">${esc(l)}</span>`;

/**
 * タイドグラフ（第3期後半）: the tide's height through the trip (line) and the
 * stream's strength (bars, labelled with where it runs), with high and low water
 * and, at sea, a marker at the present time.
 */
export function tideGraphSvg(cond, t0, t1, now = null, at = null, nowLabel = '今') {
  const pts = tideCurve(cond, t0, t1, 600, at && at.x, at && at.y);
  const W = 320;
  const H = 130;
  const x = (t) => 28 + ((t - t0) / (t1 - t0)) * (W - 40);
  const hMax = 2.6;
  const y = (h) => 90 - (h / hMax) * 70;
  const line = pts.map((p) => `${x(p.t).toFixed(1)},${y(p.h).toFixed(1)}`).join(' ');
  const bars = pts
    .filter((_, i) => i % 2 === 0)
    .map((p) => `<rect x="${(x(p.t) - 3).toFixed(1)}" y="${(118 - p.speed * 60).toFixed(1)}" width="6" height="${(p.speed * 60).toFixed(1)}" fill="#7fd3ff" opacity=".55"/>`)
    .join('');
  // high and low water: where the height turns
  const turns = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1].h;
    const b = pts[i].h;
    const c = pts[i + 1].h;
    if ((b >= a && b > c) || (b <= a && b < c)) turns.push({ ...pts[i], hi: b > a });
  }
  const turnLabels = turns.map((p) => `<text x="${x(p.t).toFixed(1)}" y="${(y(p.h) + (p.hi ? -6 : 14)).toFixed(1)}" fill="#e8f3ff" font-size="10" text-anchor="middle">${p.hi ? '満潮' : '干潮'} ${fmtClockNight(p.t)}</text>`).join('');
  const hours = [];
  for (let h = Math.ceil(t0 / 7200) * 2; h * 3600 <= t1; h += 2) hours.push(`<text x="${x(h * 3600).toFixed(1)}" y="128" fill="#9fb3c8" font-size="9" text-anchor="middle">${h % 24}時</text>`);
  const nowMark = now != null && now >= t0 && now <= t1 ? `<line x1="${x(now).toFixed(1)}" y1="12" x2="${x(now).toFixed(1)}" y2="118" stroke="#ffd84d" stroke-width="1.5"/><text x="${x(now).toFixed(1)}" y="10" fill="#ffd84d" font-size="10" text-anchor="middle">${nowLabel}</text>` : '';
  return `<svg class="tidegraph" viewBox="0 0 ${W} ${H}" role="img" aria-label="タイドグラフ（潮位と潮流）"><rect width="${W}" height="${H}" rx="6" fill="#0d2238"/>
  <text x="6" y="12" fill="#9fb3c8" font-size="9">潮位</text><text x="6" y="116" fill="#7fd3ff" font-size="9">潮流</text>
  ${bars}<polyline points="${line}" fill="none" stroke="#ffffff" stroke-width="2"/>${turnLabels}${hours.join('')}${nowMark}</svg>`;
}

/**
 * 海の上の小さな潮のグラフ（PLAN_R15 段1）: the day's tide in a strip for the bar at the top of the sea screen.
 * Bars: the stream's speed; line: the height; ticks every 3 hours; a yellow line for the present time (no text).
 * Split in two so the caller can keep the curve and swap only the "now" line.
 */
const SPARK_W = 190;
const sparkX = (t, t0, t1) => 2 + ((t - t0) / (t1 - t0)) * (SPARK_W - 4);
export function tideSparkBody(cond, t0, t1, at = null) {
  const pts = tideCurve(cond, t0, t1, 900, at && at.x, at && at.y);
  const x = (t) => sparkX(t, t0, t1);
  const y = (h) => 26 - (h / 2.6) * 20;
  const bars = pts.map((p) => {
    const hgt = Math.min(20, p.speed * 40);
    return `<rect x="${(x(p.t) - 1.5).toFixed(1)}" y="${(34 - hgt).toFixed(1)}" width="3" height="${hgt.toFixed(1)}" fill="#7fd3ff" opacity=".55"/>`;
  }).join('');
  const line = pts.map((p) => `${x(p.t).toFixed(1)},${y(p.h).toFixed(1)}`).join(' ');
  const ticks = [];
  for (let h = Math.ceil(t0 / 10800) * 3; h * 3600 <= t1; h += 3) ticks.push(`<text x="${x(h * 3600).toFixed(1)}" y="39.5" fill="#9fb3c8" font-size="8" text-anchor="middle">${h % 24}</text>`);
  return `${bars}<polyline points="${line}" fill="none" stroke="#ffffff" stroke-width="1.5"/>${ticks.join('')}`;
}
export function tideSparkNow(t0, t1, now) {
  if (now == null || now < t0 || now > t1) return '';
  const nx = sparkX(now, t0, t1).toFixed(1);
  return `<line x1="${nx}" y1="2" x2="${nx}" y2="34" stroke="#ffd84d" stroke-width="1.5"/>`;
}
export function tideSparkWrap(inner) {
  return `<svg viewBox="0 0 ${SPARK_W} 40" width="${SPARK_W}" height="40" role="img" aria-label="今日の潮（線：潮位、棒：潮流、黄色：今）"><rect width="${SPARK_W}" height="40" rx="4" fill="#0d2238"/>${inner}</svg>`;
}
export function tideSparkSvg(cond, t0, t1, now = null, at = null) {
  return tideSparkWrap(tideSparkBody(cond, t0, t1, at) + tideSparkNow(t0, t1, now));
}

/** 全画面（ユーザー要望）: the label follows the state (main.js keeps it current). */
export function fullscreenButton() {
  const on = typeof document !== 'undefined' && !!(document.fullscreenElement || document.webkitFullscreenElement);
  return `<button type="button" class="btn" data-act="fullscreen">${on ? '全画面を終える' : '全画面'}</button>`;
}

/** 港の海図の［表示］ボタンの文字（航行区域のある船だけ）。 */
export function briefViewLabel(view) {
  return `表示：${view === 'bay' ? '湾内' : view === 'coast' ? '岸沿い' : '港前'}`;
}

export function titleScreen({ storageNote, fullMap = false }) {
  return `<div class="sheet">
  <h1>漁師ゲーム <span class="tag">試作</span></h1>
  <p class="lead">玄界灘を思わせる海で、小さな和船から始める漁師暮らし。仲間の話・自分の日誌・今日の海況から狙いを決め、魚探を頼りに群れとポイントを探す。釣る作業は自動で、腕（手際）と装備で同じ時間により多く獲れるようになる。決まったゴールはなく、季節を何年でも続けられます（季節の長さは新しく始めるときに選べます。今までは1年60日・季節ごとに15日）。</p>
  <div class="grid">
    <div class="card"><h2>できること</h2><ul>
      <li>8つの漁法：一本釣り・根魚釣り・泳がせ釣り・落とし込み・ジギング・曳縄・延縄（最大3本）・イカ釣り</li>
      <li>${Object.values(SPECIES).filter((s) => !s.bait).length}種の魚。季節・水温・潮・時間帯で食い方が変わり、魚探の映り方にも魚ごとの癖がある</li>
      <li>漁師仲間（漁法ごとに1人）の話と自分の日誌から「今日の海図」を作る</li>
      <li>毎日の相場（高い魚を狙って稼ぐ）、仲間や料理屋からの注文、図鑑と大物記録、1年ごとの振り返り</li>
      <li>船の買い替え（新艇・中古）、装備の付け替え、甲板員を乗せる、海の上での途中保存</li>
      <li>始めるときに難易度（お金の厳しさ）を選ぶ。海と魚はどれも同じ</li>
    </ul></div>
    <div class="card"><h2>はじめての人へ</h2><ul>
      <li>港の「手引き」で、画面の見方・漁法ごとのやり方・魚探の読み方を図つきで見られます（海の上の「？」からも開けます）</li>
      <li>はじめは小型和船と手巻きリールの一本釣りだけ。稼いで装備を足していきます</li>
      <li>天気が悪くても出漁はできます。休むかどうかは自分で決めます</li>
    </ul></div>
  </div>
  ${storageNote ? `<p class="save-bad">${esc(storageNote)}</p>` : ''}
  <p class="note">進行はこのブラウザに保存されます（端末・ブラウザごとに別の進行）。スマホでは画面下のボタンで操作します。横持ちにも対応しています。</p>
  <div class="actions"><button type="button" class="btn primary" data-act="newGame">新しく始める</button>
  <button type="button" class="btn" data-act="openSave">セーブを読み込む</button>${fullscreenButton()}</div>
  ${playtestCard(null, fullMap)}
</div>`;
}

/** 表示の軽さ: the picture quality (auto / light / lightest) and a small readout of the frame work, for a phone that stutters. */
export function perfCard(app) {
  const pf = app.perf || { quality: 'auto', show: false };
  const q = (id, label) => `<button type="button" class="btn small${pf.quality === id ? ' primary' : ''}" data-act="perfQuality" data-q="${id}">${label}</button>`;
  return `<div class="card perf"><h2>表示の軽さ</h2>
    <p class="note">動きがカクつくときは、画質を下げると軽くなります（今すぐ効きます）。「軽い」「いちばん軽い」では、海の絵の動きを半分にして、さらに軽くします。「性能表示」を入にすると、海の上で画面の左上にコマ数などの数字が出ます（重いときの報告に使えます）。いちばん下の2行は、長いコマ（50ms 超）をいちばん長引かせた部分の回数と、直近10秒で各部分（海の計算・海図・魚探・ソナー・景色・帯）がいちばん長くかかった時間です。</p>
    <div class="actions">${q('auto', '自動')}${q('light', '軽い')}${q('lowest', 'いちばん軽い')}<button type="button" class="btn small${pf.show ? ' primary' : ''}" data-act="perfShow">性能表示：${pf.show ? '入' : '切'}</button></div>
    <p class="note">魚群アラーム：魚探に、底から2m以上浮いた強い反応が3回続けて映ると、音とメッセージで知らせます。</p>
    <div class="actions"><button type="button" class="btn small${app.fishAlarm !== false ? ' primary' : ''}" data-act="fishAlarm">魚群アラーム：${app.fishAlarm !== false ? '入' : '切'}</button></div>
    <p class="note">海図を少し先まで見せる：入にすると、海図の真ん中が船より進む向きに少し寄ります（既定は切＝船が真ん中）。</p>
    <div class="actions"><button type="button" class="btn small${app.chartAhead ? ' primary' : ''}" data-act="chartAhead">海図の先読み：${app.chartAhead ? '入' : '切'}</button></div>
    <p class="note">海の上の窓の場所・大きさは、海の上のボタン「配置」（PC）で変えられます。変えたものは探す・釣る・海図を大きく、それぞれに覚えられます。</p>
    <div class="actions"><button type="button" class="btn small" data-act="layoutResetAll">海の上の配置をすべて既定に戻す</button></div>
    <p class="note">並べ方の自動切り替え（PC）：操業を始めると窓の大きさが「釣る」用に、止めると「探す」用に替わります（窓の並び順は変わりません）。</p>
    <div class="actions"><button type="button" class="btn small${app.autoLayout !== false ? ' primary' : ''}" data-act="autoLayout">並べ方の自動切り替え：${app.autoLayout !== false ? '入' : '切'}</button></div></div>`;
}

/** 日付を選ぶ（試遊）: choose any day of the calendar; the player's own progress is kept aside. */
export function datePickCard(app) {
  const c = calendarOf(app.profile.day + 1);
  const trial = app.profile.day + 1 === TRIAL.day;
  return `<div class="card datepick"><h2>日付を選ぶ（試遊）</h2>
    <p class="note">いまは<b>${esc(c.label)}</b>（${app.profile.day + 1}日目）${trial ? '＝<b>1日試遊（絶好調の日）</b>' : ''}。好きな日付へ切り替えて、季節ごとの海・魚・潮を確かめられます。${app.inPlaytest ? '' : '今の進行は別に残し、あとで「自分の進行に戻す」で戻せます。'}</p>
    <div class="actions"><button type="button" class="btn" data-act="datePick">日付を選ぶ</button><button type="button" class="btn" data-act="trialDay">1日試遊（絶好調の日）</button>${app.inPlaytest ? '<button type="button" class="btn" data-act="playtestRestore">自分の進行に戻す</button>' : ''}</div></div>`;
}

/** The playtest save's funds in words (e.g. 「200万G」). */
export const playtestFundsLabel = () => `${(ECONOMY.playtestFunds / 10000).toLocaleString('ja-JP')}万${ECONOMY.currency}`;

/**
 * The playtest save: one button to try the boat purchase with ECONOMY.playtestFunds, and
 * one button back to the player's own progress (kept aside, never deleted).
 */
export function playtestCard(app, fullMap = !!(app && app.fullMap)) {
  if (app && app.inPlaytest) {
    return `<div class="card playtest"><h2>試遊用セーブで遊んでいます</h2>
    <p class="note">切り替える前の自分の進行は別に残してあります。いつでも戻せます（試遊用セーブでの進行は消えます）。</p>
    <div class="actions"><button type="button" class="btn" data-act="playtestRestore">自分の進行に戻す</button></div>${fullMapBlock(fullMap)}</div>`;
  }
  return `<div class="card playtest"><h2>試遊用：資金${playtestFundsLabel()}で試す</h2>
    <p class="note">船の買い替えや高い装備（ソナー・サイドビュー魚探など）をすぐ試せる進行（小型和船・曳縄具付き・資金${money(ECONOMY.playtestFunds)}）に切り替えます。${app ? '今の進行は別に残し、あとで「自分の進行に戻す」で戻せます。' : ''}</p>
    <div class="actions"><button type="button" class="btn" data-act="playtestLoad">試遊用セーブ（資金${playtestFundsLabel()}）で遊ぶ</button></div>${fullMapBlock(fullMap)}</div>`;
}

/**
 * 試遊用「全域の水深図」: draws the true depth of the whole sea on the chart, as if every cell had been
 * measured (nothing is saved, the player's own depth map is untouched). Remembered per browser.
 */
function fullMapBlock(on) {
  return `<h3>全域の水深図（試遊用）</h3>
    <p class="note">海図に、海全体の水深・等深線・小さな根や漁礁まで、すべて測り終えた状態で表示します。自作海底図やセーブには何も書き込まず、この表示だけを切り替えます。海の上では <b>B</b> キーでも切り替えられます。</p>
    <div class="actions"><button type="button" class="btn${on ? ' primary' : ''}" data-act="fullMap">全域の水深図：${on ? 'オン（押すとオフ）' : 'オフ（押すとオン）'}</button></div>`;
}

export function saveProblemScreen(res) {
  const what = { unreadable: 'セーブデータを読み込めませんでした。', newer: 'このセーブは新しい版で作られています。', unavailable: 'このブラウザでは保存領域を使えません。' }[res.status] || '保存データに問題があります。';
  return `<div class="sheet"><h1>セーブデータの確認</h1>
  <div class="card"><p>${esc(what)}</p><p class="note">理由：${esc(res.error || '')}</p>
  ${res.quarantineKey ? `<p class="note">読めなかったデータは削除せず「${esc(res.quarantineKey)}」として残しています。書き出して保管できます。</p>` : ''}
  <div class="actions">
    ${res.quarantineKey ? '<button type="button" class="btn" data-act="exportQuarantine">読めなかったデータを書き出す</button>' : ''}
    <button type="button" class="btn" data-act="openSave">別のセーブファイルを読み込む</button>
    ${res.status !== 'unavailable' ? '<button type="button" class="btn warn" data-act="newGameConfirm">新しく始める（元データは残します）</button>' : '<button type="button" class="btn warn" data-act="newGame">保存なしで遊ぶ</button>'}
  </div></div></div>`;
}

function evidenceLine(e, today) {
  const r = e.origin;
  const l = reportLine(r, today);
  const relayed = e.heardFrom.length > 1 ? `（${e.heardFrom.length}人から聞いたが元は同じ話）` : '';
  return `<li class="${e.superseded ? 'old' : ''}"><b>${esc(l.who)}</b>：${esc(l.when)}「${esc(r.text)}」<span class="note">${esc(l.heard)}${esc(relayed)}${e.superseded ? '・同じ人の新しい話があるため参考のみ' : ''}</span></li>`;
}

/** 港からの道のり（PLAN_R15 段4）: the straight distance from the pier to the ground, the time at full speed and the fuel there and back. */
function tripLine(c, profile) {
  if (!c.spot) return '';
  const model = BOATS[profile.boat.model];
  const km = Math.hypot(c.spot.x - PORT.dock.x, c.spot.y - PORT.dock.y) / 1000;
  const minutes = Math.max(1, Math.round((km * 1000) / model.speeds[model.speeds.length - 1] / 60));
  const fuel = Math.round((costsOf(profile, model.fuelPerKm).fuelPerKm * 2 * km) / 100) * 100;
  return `<span class="cand-trip">港から ${km.toFixed(1)}km・片道 約${minutes}分・往復の燃料 約${fuel.toLocaleString('ja-JP')}${ECONOMY.currency}</span>`;
}

/** 「いつか行く場所」: the best grounds beyond this boat's zone, kept apart (no button to go). */
function laterBlock(cands) {
  const later = (cands && cands.later) || [];
  if (!later.length) return '';
  return `<details class="later"><summary>いつか行く場所（今の船では行けない）</summary><ul>${later.map((c) => `<li>${esc(c.area)}・${esc(SPECIES[c.species].name)}・${esc(METHODS[c.methodId].name)}（聞いた話${c.evidence.filter((e) => !e.superseded).length}件）</li>`).join('')}</ul></details>`;
}

function candidateCard(c, today, profile, storm = false, open = false) {
  const live = c.evidence.filter((e) => !e.superseded);
  const main = live.slice(0, 2).map((e) => evidenceLine(e, today)).join('');
  const neg = c.negatives.filter((e) => !e.superseded).map((e) => evidenceLine(e, today)).join('');
  const own = c.own.lines.map((l) => `<li>自分の日誌：${esc(l)}</li>`).join('');
  const notes = c.notes.map((n) => `<li>今日の海況：${esc(n)}</li>`).join('');
  const gearNames = gearOfType(profile, METHODS[c.methodId].gearType).map((id) => EQUIPMENT[id].name);
  const feas = c.feasible.ok ? `<li>装備：可能（${esc(gearNames.join('＋'))}）</li>` : `<li class="warn-text">装備：${esc(c.feasible.reason)}</li>`;
  const details = [
    ...c.evidence.slice(2).map((e) => evidenceLine(e, today)),
    ...c.rules.map((r) => `<li><b>${esc(PEERS[r.speaker].name)}</b>の経験則：「${esc(r.text)}」</li>`),
    `<li>港の掲示：${esc(c.general)}</li>`,
  ].join('');
  return `<div class="cand" data-key="${esc(c.key)}">
    <div class="cand-line"><div class="cand-head"><span class="letter">${c.letter}</span><b>${esc(c.area)}</b> — ${esc(SPECIES[c.species].name)}・${esc(METHODS[c.methodId].name)}</div>
    <button type="button" class="btn small ${c.feasible.ok ? 'primary' : ''}" data-act="departPlan" data-key="${esc(c.key)}" ${c.feasible.ok && !storm ? '' : 'disabled'}>${c.letter}を狙って出港</button></div>
    <div class="labels">${c.labels.map(labelHtml).join('')}${tripLine(c, profile)}</div>
    <details${open ? ' open' : ''}><summary>根拠と詳しい話</summary><ul class="basis">${main || '<li class="note">仲間からの具体的な話はまだない</li>'}${neg}${own}${notes}${feas}</ul><ul class="basis">${details}</ul></details>
  </div>`;
}

function peersCard(profile, today) {
  const reps = todaysReports(profile.knowledge, today);
  const by = {};
  for (const r of reps) (by[r.speaker] = by[r.speaker] || []).push(r);
  const blocks = Object.values(PEERS)
    .map((peer) => {
      const list = (by[peer.id] || [])
        .map((r) => {
          const l = reportLine(r, today);
          return `<li><span class="tag">${esc(r.kind === 'rule' ? '経験則' : KIND_LABEL[r.kind])}</span> ${r.kind === 'rule' ? '' : `<b>${esc(l.when)}</b>`}${esc(l.relay)}「${esc(r.text)}」${l.opinion ? `<div class="opinion">${esc(l.opinion)}</div>` : ''}<div class="note">${esc(l.heard)}</div></li>`;
        })
        .join('');
      return `<div class="peer"><h3>${esc(peer.name)} <span class="note">${esc(peer.label || METHODS[peer.method].name)}・${esc(peer.areas.join('/'))}</span></h3><p class="note">${esc(peer.desc)}</p><ul class="reports">${list || '<li class="note">今朝は特に話がない</li>'}</ul></div>`;
    })
    .join('');
  return `<div class="card"><h2>仲間の話（${today}日目の朝に港で聞いた）</h2>${blocks}
    <p class="note">「水揚げ」「反応なし」は本人が確かめたこと、「魚探の反応」「目撃」は見たもの（魚種は見立て）。予想・見立て・経験則は観測とは別に書いています。時刻は観測した時刻で、今の魚の位置ではありません。</p></div>`;
}

function skillCard(profile) {
  const hx = xpProgress(profile.methods.handline.xp);
  const tx = xpProgress(profile.methods.troll.xp);
  const reel = itemOf(profile, 'starboard_reel');
  const troll = itemOf(profile, 'stern_troll');
  const sk = skillForLevel(hx.level);
  const cyc = cycleEstimate(hx.level, reel.id, 30);
  const ts = trollSkillForLevel(tx.level);
  const tc = trollCycleEstimate(tx.level, troll && troll.troll ? troll.troll : undefined);
  const lx = xpProgress(profile.methods.longline.xp);
  const ls = longlineSkillForLevel(lx.level);
  const lineM = 99 * 6;
  const nx = xpProgress((profile.methods.negyo || { xp: 0 }).xp);
  const ns = skillForLevel(nx.level);
  const ox = xpProgress((profile.methods.oyogase || { xp: 0 }).xp);
  const os = skillForLevel(ox.level);
  const bar = (x) => `<div class="bar"><i style="width:${x.max ? 100 : Math.round((x.into / x.need) * 100)}%"></i></div><p class="note" style="margin:0 0 8px">${x.max ? '最大レベル' : `次のレベルまで ${x.need - x.into} 経験`}</p>`;
  return `<div class="card"><h2>漁師の腕前</h2>
    <div class="skill-grid"><div class="skill-row"><dl class="kv"><dt>${esc(METHODS.handline.name)}</dt><dd><b>Lv ${hx.level}</b></dd></dl>${bar(hx)}
    <details class="skill-d"><summary>手際の数字</summary><dl class="kv"><dt>餌付け・準備</dt><dd>${sk.rebait.toFixed(1)}秒</dd><dt>取り込み</dt><dd>${sk.unhook.toFixed(1)}秒/尾</dd><dt>巻上げ</dt><dd>${cyc.retrieveSpeed.toFixed(2)}m/秒</dd><dt>手返し目安</dt><dd>${sec(cyc.total)}/回</dd></dl></details></div>
    <div class="skill-row"><dl class="kv" style="margin-top:10px"><dt>${esc(METHODS.troll.name)}</dt><dd><b>Lv ${tx.level}</b></dd></dl>${bar(tx)}
    <details class="skill-d"><summary>手際の数字</summary><dl class="kv"><dt>仕掛けの投入</dt><dd>${ts.deploy.toFixed(0)}秒</dd><dt>やり取り</dt><dd>${ts.fight.toFixed(0)}秒</dd><dt>手繰り</dt><dd>${ts.haul.toFixed(2)}m/秒</dd><dt>1本あたりの手返し</dt><dd>${sec(tc.total)}</dd></dl></details></div>
    <div class="skill-row"><dl class="kv" style="margin-top:10px"><dt>${esc(METHODS.longline.name)}</dt><dd><b>Lv ${lx.level}</b></dd></dl>${bar(lx)}
    <details class="skill-d"><summary>手際の数字</summary><dl class="kv"><dt>投縄（約${lineM}m）</dt><dd>${sec(lineM / ls.setSpeed)}</dd><dt>揚げ縄（魚なし）</dt><dd>${sec(lineM / ls.haul)}</dd><dt>取り込み</dt><dd>${ls.unhook.toFixed(0)}秒/枚</dd></dl></details></div>
    <div class="skill-row"><dl class="kv" style="margin-top:10px"><dt>${esc(METHODS.negyo.name)}</dt><dd><b>Lv ${nx.level}</b></dd></dl>${bar(nx)}
    <details class="skill-d"><summary>手際の数字</summary><dl class="kv"><dt>根掛かり（Lv1を100として）</dt><dd>${Math.round(ns.snagMul * 100)}</dd><dt>仕掛けの付け直し</dt><dd>${ns.rerig.toFixed(0)}秒</dd><dt>餌付け・準備</dt><dd>${ns.rebait.toFixed(1)}秒</dd></dl></details></div>
    <div class="skill-row"><dl class="kv" style="margin-top:10px"><dt>${esc(METHODS.oyogase.name)}</dt><dd><b>Lv ${ox.level}</b></dd></dl>${bar(ox)}
    <details class="skill-d"><summary>手際の数字</summary><dl class="kv"><dt>やり取り（6kgの青物）</dt><dd>${os.fight.toFixed(0)}秒</dd><dt>活きアジを付ける</dt><dd>${os.rebait.toFixed(1)}秒</dd></dl></details></div></div>
    <p class="note">手返し目安：一本釣りは水深30mで3本針すべてに掛かったとき、曳縄は1本掛かってから仕掛けを出し直すまで。延縄は張る・揚げるのが速いほど、同じ時間に多く浸けられます。魚が少ない場所では腕前の差は小さくなります。</p></div>`;
}

/** Hire a deckhand for today's trip (optional; the fisher can always go alone). */
function nightChoice(app) {
  const lamp = Object.values(app.profile.boat.slots).find((x) => x && EQUIPMENT[x.itemId].type === 'lights');
  if (!lamp) return '';
  return `<div class="crew-choice"><label><input type="checkbox" id="nightTrip" ${app.nightTrip ? 'checked' : ''}>
    今日は夕方から出る（イカ釣り・${fmtClock(dayTimes(app.profile.day + 1).night.depart)}出港、${fmtClockNight(dayTimes(app.profile.day + 1).night.end)}までに帰港）</label>
    <p class="note">${esc(EQUIPMENT[lamp.itemId].name)}で、暗くなるとイカが船の下に寄ります。イカの候補（D）を選んで出港しても夕方になります。朝の無線は聞けません。</p></div>`;
}

function crewChoice(app) {
  const can = app.profile.funds >= CREW.wage;
  return `<div class="crew-choice"><label><input type="checkbox" id="hireCrew" ${app.hireCrew && can ? 'checked' : ''} ${can ? '' : 'disabled'}>
    今日は${esc(CREW.label)}を乗せる（日当${money(CREW.wage)}・帰港時に精算）</label>
    <p class="note">手が2人になります。2本の竿・TR-2の4本の取り込みで順番待ちが減り、延縄では${esc(CREW.label)}が魚を外す間も揚げ続けます。1人でも漁はすべてできます。${can ? '' : `（資金が${money(CREW.wage)}以上あるときに雇えます）`}</p></div>`;
}

function boatCard(profile, phone = false) {
  const model = BOATS[profile.boat.model];
  const slots = model.slots.map((sl) => `<div><dt>${esc(sl.label)}</dt><dd>${esc(itemOf(profile, sl.id) ? itemOf(profile, sl.id).name : '（空き）')}</dd></div>`).join('');
  const next = [];
  if (!gearOfType(profile, 'reel').includes('reel_electric')) next.push(EQUIPMENT.reel_electric);
  if (!gearOfType(profile, 'troll').length) next.push(EQUIPMENT.troll_tr1);
  if (!gearOfType(profile, 'longline').length) next.push(EQUIPMENT.longline_ll1);
  else if (!gearOfType(profile, 'hauler').length) next.push(EQUIPMENT.hauler_lh1);
  const goal = next.map((it) => `<p class="note">次の設備：${esc(it.name)}（${money(itemPrice(profile, it))}）${profile.funds >= itemPrice(profile, it) ? '<span class="tag good">購入可能</span>' : ` まであと${money(itemPrice(profile, it) - profile.funds)}`}</p>`).join('');
  const cheapest = boatOffers(profile).map((o) => boatPrice(profile, o) - tradeInOf(profile, model.id)).sort((a, b) => a - b)[0];
  const boatGoal = cheapest != null ? `<p class="note">船の買い替え：下取り後 ${money(cheapest)} から${profile.funds >= cheapest ? '<span class="tag good">検討できる</span>' : ''}</p>` : '';
  return `<div class="card boat"><h2>船・装備</h2>
    <dl class="kv"><div><dt>船名</dt><dd>${esc(profile.boat.name)}</dd></div><div><dt>船体</dt><dd>${esc(model.name)}（${model.length}m）</dd></div><div><dt>魚倉</dt><dd>${model.holdKg}kg</dd></div><div><dt>全速</dt><dd>${(model.speeds[model.steps.full] * 1.944).toFixed(0)}ノット</dd></div><div class="wide"><dt>行ける範囲</dt><dd>${esc(model.range ? model.range.label : '')}</dd></div>${slots}</dl>
    ${phone && (goal || boatGoal) ? `<details class="goals"><summary>次の設備・船の買い替え</summary>${goal}${boatGoal}</details>` : `${goal}${boatGoal}`}<div class="actions"><button type="button" class="btn" data-act="equip">装備</button><button type="button" class="btn" data-act="market">船の買い替え</button></div></div>`;
}

/** 潮回りの帯: the next `n` days' tide names (大潮・中潮・小潮・長潮・若潮), today highlighted. */
export function tideCalendarHtml(day, n = SEASON_DAYS) {
  const cells = [];
  for (let i = 0; i < n; i++) {
    const d = day + i;
    const [name, amp] = tideOfDay(d);
    const cal = calendarOf(d);
    cells.push(`<li class="tide-day${i === 0 ? ' today' : ''} tide-${amp >= 1 ? 'big' : amp >= 0.6 ? 'mid' : 'low'}"><span class="d">${esc(cal.dateLabel)}</span><b>${esc(name)}</b>${i === 0 ? '<span class="tag">今日</span>' : ''}</li>`);
  }
  return `<ul class="tide-cal">${cells.join('')}</ul><p class="note">${SEASON_DAYS === 15 ? '潮回りは月の満ち欠けで15日周期。' : `潮回りは${SEASON_DAYS}日で一回りします（季節の長さに合わせた並び）。`}大潮は潮がよく動き、小潮・長潮・若潮は動きが小さい日です（潮汐表の時刻と潮回りは正確）。</p>`;
}

/** The season at a glance (public knowledge: the calendar, the water, what is in season), with tabs: 季節・潮回り・タイドグラフ. */
function seasonCard(app, today) {
  const a = almanacOf(app.profile.worldSeed, today);
  const fc = app.forecast;
  const tab = ['season', 'tides', 'graph'].includes(app.seasonTab) ? app.seasonTab : 'season';
  const fresh = a.calendar.firstOfSeason ? `<p class="season-new">${esc(a.calendar.seasonName)}になりました。${esc(a.turnNote)}</p>` : '';
  const tabBtn = (id, label) => `<button type="button" class="tab${tab === id ? ' on' : ''}" role="tab" aria-selected="${tab === id}" data-act="seasonTab" data-v="${id}">${label}</button>`;
  let body;
  if (tab === 'tides') body = tideCalendarHtml(today, SEASON_DAYS);
  else if (tab === 'graph') {
    body = fc && fc.sun ? `${tideGraphSvg(fc, app.nightTrip ? fc.sun.night.depart : fc.sun.depart, app.nightTrip ? fc.sun.night.end : fc.sun.end, app.nightTrip ? fc.sun.night.depart : fc.sun.depart, null, '出港')}<p class="note">今日の出港から帰港までの潮の高さ（線）と流れの強さ（棒）。</p>` : '<p class="note">予報がありません。</p>';
  } else {
    body = `${fresh}
    <dl class="kv"><dt>水温</dt><dd>${fc ? `${fc.waterTemp.toFixed(1)}℃前後（${esc(fc.season ? fc.season.label : '')}）` : '—'}</dd>
    <dt>日の出・日の入り</dt><dd>${fmtClock(a.sun.sunrise)}・${fmtClock(a.sun.sunset)}</dd>
    <dt>旬の魚</dt><dd>${a.inSeason.length ? a.inSeason.map((f) => esc(f.name)).join('・') : '—'}</dd>
    ${a.arriving.length ? `<dt>これから増える</dt><dd>${a.arriving.map((f) => esc(f.name)).join('・')}</dd>` : ''}
    ${a.leaving.length ? `<dt>そろそろ終わり</dt><dd>${a.leaving.map((f) => esc(f.name)).join('・')}</dd>` : ''}</dl>
    <p class="note">旬は一般的な目安です。その年の水温や日によって外れることがあります。</p>`;
  }
  return `<div class="card season season-${a.calendar.season}" id="seasonCard"><h2>${esc(a.calendar.seasonName)}　<small>${esc(a.calendar.dateLabel)}・${a.calendar.year}年目 ${esc(a.calendar.seasonName)}の${a.calendar.dayOfSeason}日目（全${SEASON_DAYS}日）</small></h2>
    <div class="tabs" role="tablist">${tabBtn('season', '季節')}${tabBtn('tides', '潮回り')}${tabBtn('graph', 'タイドグラフ')}</div>
    ${body}</div>`;
}

/** 相場と注文（R19・R02）: yesterday's prices on the board, today's orders, the ones taken. */
function marketCard(app, today) {
  const p = app.profile;
  const diff = difficultyOf(p);
  const board = marketBoard(p, Math.max(1, today - 1));
  const rows = board
    .slice()
    .sort((a, b) => b.vsUsual - a.vsUsual)
    .map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${money(r.price)}/kg</td><td class="num ${r.vsUsual >= 8 ? 'up' : r.vsUsual <= -8 ? 'down' : ''}">${r.vsUsual > 0 ? '+' : ''}${r.vsUsual}%</td></tr>`)
    .join('');
  const taken = activeOrders(p, today);
  const takenHtml = taken.length
    ? `<ul class="orders">${taken.map((o) => `<li><b>${esc(SPECIES[o.species].name)} ${o.kg}kg</b>（済 ${o.filledKg}kg）・${esc(o.from)}・上乗せ${Math.round(o.bonus * 100)}%・${o.lastDay === today ? '今日まで' : `${calendarOf(o.lastDay).dateLabel}（${o.lastDay - today + 1}日）まで`} <button type="button" class="mini" data-act="orderDrop" data-id="${esc(o.id)}">取り消す</button></li>`).join('')}</ul>`
    : '<p class="note">受けている注文はありません。</p>';
  const offers = ordersOffered(p.worldSeed, today).filter((o) => !taken.some((t) => t.id === o.id));
  const full = taken.length >= ORDERS.maxActive;
  const offerHtml = offers.length
    ? `<ul class="orders">${offers.map((o) => `<li>${esc(o.from)}：<b>${esc(SPECIES[o.species].name)} ${o.kg}kg</b>・上乗せ${Math.round(o.bonus * 100)}%・${o.lastDay === today ? '今日の水揚げまで' : `${o.lastDay - today + 1}日以内`} <button type="button" class="mini" data-act="orderTake" data-id="${esc(o.id)}" ${full ? 'disabled' : ''}>受ける</button></li>`).join('')}</ul>`
    : '<p class="note">今日の注文はありません。</p>';
  return `<div class="card"><h2>相場と注文 <small class="tag">難易度：${esc(diff.name)}</small></h2>
    <h3>注文（今朝の掲示板）</h3>${offerHtml}<h3>受けている注文</h3>${takenHtml}
    <p class="note">注文の魚は、水揚げのとき注文の量まで上乗せの値段で買い取られます（ほかの分は相場どおり）。間に合わなくても罰はありません。同時に${ORDERS.maxActive}件まで。</p>
    <details><summary>昨日の相場（中くらいの大きさ・1kg）</summary><div class="table-wrap"><table class="data market"><tr><th>魚</th><th class="num">値段</th><th class="num">いつもと比べて</th></tr>${rows}</table></div>
    <p class="note">旬で量の多い魚は安く、少ない魚や時化の翌日は高め。日ごとに少しずつ動きます（今日の値段は水揚げのときに決まる）。値段は市場全体の水揚げで決まり、自分の船の量ではほとんど動きません。</p></details></div>`;
}

/** 図鑑と大物記録（R02）: every fish, caught or not, with what is known of it. */
export function zukanScreen(app) {
  const p = app.profile;
  const rec = p.records || {};
  const fish = Object.keys(SPECIES).filter((sp) => !SPECIES[sp].bait);
  const months = ['4', '5', '6', '7', '8', '9', '10', '11', '12', '1', '2', '3'];
  const seasonText = (sp) => {
    const m = (SEASONALITY[sp] || { months: [] }).months;
    const top = m.map((v, i) => [v, months[i]]).filter(([v]) => v >= 0.85).map(([, mo]) => `${mo}月`);
    return top.length ? top.join('・') : '—';
  };
  const methodsOf = (sp) => Object.values(METHODS).filter((m) => (m.targets || [m.target]).includes(sp)).map((m) => m.name).join('・');
  const echoText = { school: '群れの雲・帯', single: '1尾ずつの「へ」の字', none: '魚探に映らない' };
  const cards = fish
    .map((sp) => {
      const r = rec[sp];
      const e = ECHO[sp];
      if (!r) {
        return `<div class="card zukan unknown"><h2>？？？</h2><dl class="kv"><dt>旬</dt><dd>${esc(seasonText(sp))}</dd><dt>漁法</dt><dd>${esc(methodsOf(sp))}</dd></dl><p class="note">まだ獲ったことがない魚。</p></div>`;
      }
      const max = r.max ? `${r.max.w.toFixed(2)}kg（${calendarOf(r.max.day).dateLabel}・${esc(r.max.area || '')}）` : '—';
      return `<div class="card zukan"><h2>${esc(SPECIES[sp].name)}</h2><dl class="kv">
        <dt>はじめて</dt><dd>${r.firstDay ? `${r.firstDay}日目` : '—'}${r.firstArea ? `・${esc(r.firstArea)}` : ''}</dd>
        <dt>獲った数</dt><dd>${r.count}${esc(SPECIES[sp].unit)}・${r.kg.toFixed(1)}kg</dd>
        <dt>いちばん大きい</dt><dd>${max}</dd>
        <dt>旬</dt><dd>${esc(seasonText(sp))}</dd><dt>漁法</dt><dd>${esc(methodsOf(sp))}</dd><dt>魚探</dt><dd>${esc(echoText[e ? e.kind : 'school'])}</dd></dl></div>`;
    })
    .join('');
  const got = fish.filter((sp) => rec[sp]).length;
  return `<div class="sheet wide"><h1>図鑑と大物記録 <span class="tag">${got}/${fish.length}種</span></h1>
    <p class="lead">獲った魚と、それぞれのいちばん大きい1尾。まだの魚も、旬と漁法だけは分かっています。</p>
    <div class="actions"><button type="button" class="btn" data-act="toPort">港へ戻る</button></div>
    <div class="zukan-grid">${cards}</div></div>`;
}

/** 1年の振り返り（R02）: the year in numbers, next to the year before. */
export function yearReviewHtml(profile, year) {
  const y = yearSummary(profile, year);
  const prev = year > 1 ? yearSummary(profile, year - 1) : null;
  const cmp = (a, b) => (b == null ? '' : `<span class="note">（前の年 ${money(b)}・${a >= b ? '+' : ''}${money(a - b)}）</span>`);
  const seasons = y.seasons.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${s.voyages}日</td><td class="num">${money(s.sales)}</td><td class="num">${money(s.net)}</td><td>${s.top ? esc(s.top.name) : '—'}</td></tr>`).join('');
  const top = y.topSpecies.map((t) => `<li>${esc(t.name)}：${t.n}${esc(SPECIES[t.species].unit)}・${t.kg}kg・${money(t.sales)}</li>`).join('');
  return `<div class="card quote"><h2>${year}年目の振り返り</h2>
    <dl class="kv"><dt>出漁</dt><dd>${y.voyages}日</dd><dt>売上</dt><dd>${money(y.sales)} ${cmp(y.sales, prev && prev.sales)}</dd><dt>経費</dt><dd>${money(y.costs)}</dd><dt>純益</dt><dd><b>${money(y.net)}</b> ${cmp(y.net, prev && prev.net)}</dd><dt>水揚げ</dt><dd>${y.kg}kg・${y.kinds}種</dd>
    ${y.bestDay ? `<dt>いちばん良かった日</dt><dd>${y.bestDay.day}日目（${esc(y.bestDay.label)}）純益 ${money(y.bestDay.net)}</dd>` : ''}
    ${y.biggest ? `<dt>この年の大物</dt><dd>${esc(y.biggest.name)} ${y.biggest.w.toFixed(2)}kg（${y.biggest.day}日目）</dd>` : ''}</dl>
    <h3>季節ごと</h3><div class="table-wrap"><table class="data"><tr><th>季節</th><th class="num">出漁</th><th class="num">売上</th><th class="num">純益</th><th>いちばん稼いだ魚</th></tr>${seasons}</table></div>
    ${top ? `<h3>よく獲れた魚</h3><ul>${top}</ul>` : ''}
    <p class="note">ゲームに終わりはありません。${year + 1}年目の春が始まります。</p>
    <div class="actions"><button type="button" class="btn primary" data-act="closeModal">閉じる</button></div></div>`;
}

/** A small tide curve for the strip at the top of 今日の漁: the height through the trip (line) and the stream (bars), no labels. */
export function tideMiniSvg(cond, t0, t1) {
  const pts = tideCurve(cond, t0, t1, 900);
  const W = 160;
  const H = 36;
  const x = (t) => 2 + ((t - t0) / (t1 - t0)) * (W - 4);
  const y = (h) => H - 4 - (h / 2.6) * (H - 10);
  const line = pts.map((p) => `${x(p.t).toFixed(1)},${y(p.h).toFixed(1)}`).join(' ');
  const bars = pts.filter((_, i) => i % 2 === 0).map((p) => `<rect x="${(x(p.t) - 1.5).toFixed(1)}" y="${(H - 2 - p.speed * 14).toFixed(1)}" width="3" height="${(p.speed * 14).toFixed(1)}" fill="#7fd3ff" opacity=".5"/>`).join('');
  return `<svg class="tide-mini" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="今日の潮の形（出港から帰港まで）"><rect width="${W}" height="${H}" rx="4" fill="#0d2238"/>${bars}<polyline points="${line}" fill="none" stroke="#fff" stroke-width="1.6"/></svg>`;
}

/** 今日の漁の上の帯: weather, how easily the boat is pushed, the tide, its curve over the trip, sun and water, on one line. */
function todayStrip(app, today) {
  const fc = app.forecast;
  if (!fc) return '';
  const a = almanacOf(app.profile.worldSeed, today);
  const drifty = fc.windSpeed >= 6 ? '強い' : fc.windSpeed < 3 ? '弱い' : 'ふつう';
  const t0 = app.nightTrip && fc.sun ? fc.sun.night.depart : fc.sun ? fc.sun.depart : 5 * 3600;
  const t1 = app.nightTrip && fc.sun ? fc.sun.night.end : fc.sun ? fc.sun.end : 16 * 3600;
  const rough = fc.windSpeed >= OFFSHORE.windMin;
  return `<div class="today-strip" role="group" aria-label="今日の海のようす"><span class="ts">${esc(fc.weather ? fc.weather.label : '')}</span>
    <span class="ts">流されやすさ <b class="${drifty === '強い' ? 'warn-text' : ''}">${drifty}</b>（風${fc.windSpeed.toFixed(0)}m/s）${rough ? '<small class="warn-text">沖は荒れ気味</small>' : ''}</span>
    <span class="ts">${esc(fc.tideName || '')}</span>
    <span class="ts ts-tide">${tideMiniSvg(fc, t0, t1)}</span>
    <span class="ts ts-more">日の出 ${fmtClock(a.sun.sunrise)}・日の入り ${fmtClock(a.sun.sunset)}</span>
    <span class="ts ts-more">水温 ${fc.waterTemp.toFixed(1)}℃</span></div>`;
}

export const PORT_PAGES = [
  ['today', '今日の漁'],
  ['peers', '仲間'],
  ['sea', '海と季節'],
  ['ship', '船'],
  ['market', '市場'],
  ['record', '記録'],
  ['settings', '⚙ 設定'],
];

/** The port, in pages (R9 段7): one tab shows one page; the pages not shown stay in the document (hidden) so their text and buttons exist. */
export function portScreen(app) {
  const p = app.profile;
  const today = p.day + 1;
  const cands = app.candidates || [];
  const limitedBoat = !!(BOATS[p.boat.model] && BOATS[p.boat.model].range && BOATS[p.boat.model].range.maxY != null);
  const tab = PORT_PAGES.some(([id]) => id === app.portTab) ? app.portTab : 'today';
  const page = (id, body) => `<section class="port-page" data-page="${id}" ${id === tab ? '' : 'hidden'}>${body}</section>`;
  const tabs = PORT_PAGES.map(([id, label]) => `<button type="button" class="port-tab${id === tab ? ' on' : ''}" role="tab" aria-selected="${id === tab}" data-act="portTab" data-v="${id}">${label}</button>`).join('');
  return `<div class="sheet wide port-sheet">
  <div class="port-head"><h1>港 <span class="tag">${esc(calendarOf(today).label)}・${app.nightTrip ? `夕方${fmtClock(dayTimes(today).night.depart)} 出港（イカ釣り）` : `朝${fmtClock(dayTimes(today).depart)} 出港`}</span></h1><nav class="port-tabs" role="tablist">${tabs}</nav></div>
  ${page('today', `
  ${portGoalsHtml(app, today)}
  ${todayStrip(app, today)}
  ${app.notice ? `<div class="card" style="margin-bottom:12px;border-color:var(--warn)"><p>${esc(app.notice)}</p></div>` : ''}
  ${!p.logs.length && !app.guideOff ? firstDayCard() : ''}
  <p class="lead">仲間の話・自分の日誌・今日の予報から狙いを決め、海では魚探で確かめて場所を決めます。候補は自分が聞いた・記録した情報だけから作っています。候補以外の場所へ行くのも自由です。</p>
  <div class="card full brief"><h2>今日の海図 — 狙いの候補</h2>
    <div class="brief-grid">
      <div class="brief-chart"><canvas id="portChart" width="380" height="380"></canvas>
        <p class="note">● 水揚げ ◎ 魚探の反応 △ 目撃 × 反応なし（仲間が観測した地点・時刻。今の魚の位置ではありません）　A〜D 候補${(p.marks || []).length ? '　黄色は自分の印（▲現在地 ■魚探 ◆左右 ✚ソナー）' : ''}</p>
        <div class="actions"><button type="button" class="btn small" data-act="marks">自分の印の一覧（${(p.marks || []).length}）</button>${limitedBoat ? `<button type="button" class="btn small" data-act="briefView">${briefViewLabel(app.briefView)}</button>` : ''}</div>${laterBlock(cands)}</div>
      <div class="cands">${cands.map((c, i) => candidateCard(c, today, p, !!(app.forecast && app.forecast.weather && app.forecast.weather.storm), i === 0 && !app.isPhone)).join('')}</div>
    </div>
    ${app.forecast && app.forecast.weather && app.forecast.weather.storm ? `<div class="card storm"><h2>時化のため出漁中止</h2><p>風が強く海が荒れています（${app.forecast.windSpeed.toFixed(0)}m/s前後）。仲間も今日は出ません。港で休んで明日に備えます。</p>
      <div class="actions"><button type="button" class="btn primary" data-act="restDay">今日は休む（翌朝へ）</button><button type="button" class="btn" data-act="help">手引き</button></div></div>` : `${app.isPhone ? `<details class="depart-opts"><summary>出港の設定（甲板員・夕方から）</summary>${crewChoice(app)}${nightChoice(app)}</details>` : `${crewChoice(app)}${nightChoice(app)}`}
    <div class="actions"><button type="button" class="btn" data-act="depart">狙いを決めずに出港</button><button type="button" class="btn" data-act="help">手引き</button>${fullscreenButton()}<button type="button" class="btn${cands.length ? ' quiet' : ''}" data-act="restDay">今日は休む（翌朝へ）</button></div>`}
  </div>
  `)}
  ${page('peers', `
    ${peersCard(p, today)}
  `)}
  ${page('sea', `
  ${seasonCard(app, today)}
    <div class="card"><h2>今日の海況（予報）</h2><ul>${forecastText(app.forecast).map((l) => `<li${/^(季節：|日の出 )/.test(l) ? ' class="phone-hide"' : ''}>${esc(l)}</li>`).join('')}</ul>
      <p class="note">予報には誤差があります（潮汐表の時刻と潮回りは正確）。海の上の実際の風・流れは、出港してから船の流れ方で確かめてください。船は潮と風で流されるので、一本釣りは群れの潮上から流します。</p></div>
  `)}
  ${page('ship', `
    ${skillCard(p)}
    ${boatCard(p, !!app.isPhone)}
  `)}
  ${page('market', `
    ${marketCard(app, today)}
  `)}
  ${page('record', `
    <div class="card"><h2>資金・記録</h2>
      <dl class="kv"><dt>資金</dt><dd class="big-num">${money(p.funds)}</dd><dt>出漁回数</dt><dd>${p.stats.voyages}回</dd><dt>累計漁獲</dt><dd>${p.stats.fish}尾・${p.stats.kg.toFixed(1)}kg</dd><dt>操業記録</dt><dd>${p.logs.length}件</dd></dl>
      <div class="actions"><button type="button" class="btn" data-act="log">操業日誌</button><button type="button" class="btn" data-act="ledger">収支</button><button type="button" class="btn" data-act="zukan">図鑑</button><button type="button" class="btn" data-act="openSave">セーブ管理</button></div>
      <p class="note">${saveLine(app.saveStatus)}</p></div>
  <p class="note">保存は「帰港して水揚げしたとき」「装備を買ったとき」「港で仲間の話を聞いたとき」に自動で行います。海上では数秒ごとに途中経過も保存するので、海上でページを閉じても、次に開いたときに海上から続けられます（別の端末やブラウザでは続けられず、その航海は中断扱いになります）。</p>
  `)}
  ${page('settings', `
  ${datePickCard(app)}
  ${perfCard(app)}
  `)}
</div>`;
}

/** Fish used from the hold as live bait (泳がせ): not sold. */
function baitNote(used) {
  const parts = Object.entries(used || {}).map(([sp, c]) => [sp, c.s + c.m + c.l]).filter(([, n]) => n > 0);
  return parts.length ? `<p class="note">活きエサに使った魚：${parts.map(([sp, n]) => `${esc(SPECIES[sp].name)}${n}${SPECIES[sp].unit}`).join('・')}（売上には入りません）</p>` : '';
}

/**
 * 帰港の画面の祝い（PLAN_R15 段3）: what today's landing deserves a word for, from the ledger (today's line is the last) and the receipt.
 * Returns [{ text, good }]; nothing to say gives [].
 */
export function receiptCheers(profile, r) {
  const out = [];
  const ledger = profile.ledger || [];
  const today = ledger[ledger.length - 1];
  if (today && today.day === r.day) {
    const before = ledger.slice(0, -1);
    const best = before.reduce((m, l) => Math.max(m, l.net), -Infinity);
    const c = calendarOf(today.day);
    const season = ledger.filter((l) => { const k = calendarOf(l.day); return k.year === c.year && k.seasonIndex === c.seasonIndex; });
    if (today.net > best && today.net >= 10000) out.push({ text: '自己最高の水揚げ', good: true });
    else if (season.length >= 3 && season.every((l) => l === today || l.net < today.net)) out.push({ text: '今季いちばん', good: true });
    const prev = before[before.length - 1];
    if (prev) {
      const d = today.net - prev.net;
      if (d > 0) out.push({ text: `前の日より +${money(d)}`, good: true });
      else if (d < 0) out.push({ text: `前の日より −${money(-d)}`, good: false });
    }
  }
  for (const x of r.newRecords || []) if (x.kind === 'first') out.push({ text: `初めての魚：${SPECIES[x.species].name}`, good: true });
  for (const [mId, x] of Object.entries(r.xp || {})) if (x.levelAfter > x.levelBefore && METHODS[mId]) out.push({ text: `${METHODS[mId].name} Lv${x.levelBefore}→Lv${x.levelAfter}`, good: true });
  for (const o of r.orders || []) if (o.done) out.push({ text: `注文を納めた：${o.from}`, good: true });
  return out;
}

/**
 * 今の目標（PLAN_R15 段3）: up to three lines at the top of the port's first page — the order that is due first, the next thing to buy,
 * and the 図鑑. Everything from what the player already has (nothing about the sea).
 */
export function portGoals(profile, today) {
  const out = [];
  const od = activeOrders(profile, today).slice().sort((a, b) => a.lastDay - b.lastDay)[0];
  if (od) {
    const left = od.lastDay - today;
    out.push({ id: 'order', text: `注文：${od.from}へ ${SPECIES[od.species].name} ${Math.round((od.kg - (od.filledKg || 0)) * 10) / 10}kg（${left <= 0 ? '今日まで' : `あと${left}日`}）` });
  }
  const model = BOATS[profile.boat.model];
  const owned = new Set([...Object.values(profile.boat.slots || {}), ...(profile.storage || [])].filter(Boolean).map((x) => x.itemId));
  const wants = [];
  for (const it of Object.values(EQUIPMENT)) {
    if (owned.has(it.id) || !model.slots.some((sl) => fits(it, sl))) continue;
    const price = itemPrice(profile, it);
    if (price > profile.funds) wants.push({ name: it.name, price });
  }
  for (const o of boatOffers(profile)) {
    if (BOATS[o.model].holdKg <= model.holdKg) continue;
    const pay = planBoatPurchase(profile, o.id).payable;
    if (pay > profile.funds) wants.push({ name: `${o.kind === 'used' ? '中古' : '新艇'}${BOATS[o.model].name}`, price: pay });
  }
  wants.sort((a, b) => a.price - b.price);
  if (wants.length) out.push({ id: 'buy', text: `次の買い物：${wants[0].name} まであと ${money(wants[0].price - profile.funds)}` });
  const fish = Object.keys(SPECIES).filter((sp) => !SPECIES[sp].bait);
  const got = fish.filter((sp) => (profile.records || {})[sp]).length;
  if (got < fish.length) out.push({ id: 'zukan', text: `図鑑 ${got}/${fish.length}種` });
  return out;
}

function portGoalsHtml(app, today) {
  if (app.phoneLand) return ''; // (a phone held sideways: the page is already as tall as it may be)
  let goals = portGoals(app.profile, today);
  if (!goals.length) return '';
  if (app.isPhone) goals = [goals[0]]; // (one line on a phone: the first thing there is)
  return `<div class="port-goals" id="portGoals"><span class="pg-k">今の目標</span>${goals.map((g) => `<span class="pg-line pg-${g.id}">${esc(g.text)}</span>`).join('')}</div>`;
}

export function receiptScreen(app) {
  const r = app.receipt;
  const rows = (r.lines.map((l) => `<tr><td>${esc(SPECIES[l.species].name)}／${esc(l.label)}</td><td class="num">${l.count}${SPECIES[l.species].unit}</td><td class="num">${l.kg.toFixed(2)}kg</td><td class="num">${l.unitPrice}${ECONOMY.currency}/kg</td><td class="num">${money(l.amount)}</td></tr>`).join('') || '<tr><td colspan="5" class="note">水揚げなし</td></tr>')
    + (r.orders || []).map((o) => `<tr><td>注文：${esc(o.from)}（${esc(SPECIES[o.species].name)} ${o.kg}kg・上乗せ${Math.round(o.bonus * 100)}%）${o.done ? '<span class="tag good">納め終えた</span>' : ''}</td><td></td><td class="num">${o.kg}kg</td><td></td><td class="num">+${money(o.bonusAmount)}</td></tr>`).join('');
  const recs = (r.newRecords || []).map((x) => (x.kind === 'first' ? `<li>はじめての${esc(SPECIES[x.species].name)}！（図鑑に載った）</li>` : `<li>${esc(SPECIES[x.species].name)}の大物記録 ${x.w.toFixed(2)}kg（これまで ${x.before.toFixed(2)}kg）</li>`)).join('');
  const xpBlocks = Object.entries(r.xp)
    .map(([mId, x]) => {
      const lvUp = x.levelAfter > x.levelBefore;
      const after = xpProgress(x.after);
      let growth = '';
      if (lvUp && mId === 'handline') {
        const rid = itemOf(app.profile, 'starboard_reel').id;
        const a = skillForLevel(x.levelBefore);
        const b = skillForLevel(x.levelAfter);
        growth = `<table class="data"><tr><th>項目</th><th class="num">前</th><th class="num">後</th></tr>
        <tr><td>餌付け・準備</td><td class="num">${a.rebait.toFixed(1)}秒</td><td class="num up">${b.rebait.toFixed(1)}秒</td></tr>
        <tr><td>取り込み</td><td class="num">${a.unhook.toFixed(1)}秒/尾</td><td class="num up">${b.unhook.toFixed(1)}秒/尾</td></tr>
        <tr><td>手返し目安（水深30m）</td><td class="num">${sec(cycleEstimate(x.levelBefore, rid, 30).total)}</td><td class="num up">${sec(cycleEstimate(x.levelAfter, rid, 30).total)}</td></tr></table>`;
      } else if (lvUp && mId === 'troll') {
        const a = trollSkillForLevel(x.levelBefore);
        const b = trollSkillForLevel(x.levelAfter);
        growth = `<table class="data"><tr><th>項目</th><th class="num">前</th><th class="num">後</th></tr>
        <tr><td>仕掛けの投入</td><td class="num">${a.deploy.toFixed(0)}秒</td><td class="num up">${b.deploy.toFixed(0)}秒</td></tr>
        <tr><td>やり取り</td><td class="num">${a.fight.toFixed(0)}秒</td><td class="num up">${b.fight.toFixed(0)}秒</td></tr>
        <tr><td>1本あたりの手返し</td><td class="num">${sec(trollCycleEstimate(x.levelBefore).total)}</td><td class="num up">${sec(trollCycleEstimate(x.levelAfter).total)}</td></tr></table>`;
      } else if (lvUp && mId === 'longline') {
        const a = longlineSkillForLevel(x.levelBefore);
        const b = longlineSkillForLevel(x.levelAfter);
        growth = `<table class="data"><tr><th>項目</th><th class="num">前</th><th class="num">後</th></tr>
        <tr><td>投縄（約594m）</td><td class="num">${sec(594 / a.setSpeed)}</td><td class="num up">${sec(594 / b.setSpeed)}</td></tr>
        <tr><td>揚げ縄（魚なし）</td><td class="num">${sec(594 / a.haul)}</td><td class="num up">${sec(594 / b.haul)}</td></tr>
        <tr><td>取り込み</td><td class="num">${a.unhook.toFixed(0)}秒/枚</td><td class="num up">${b.unhook.toFixed(0)}秒/枚</td></tr></table>`;
      } else if (lvUp) {
        // the other hand-line methods (根魚・泳がせ・落とし込み・ジギング・イカ…): the same handling numbers
        const a = skillForLevel(x.levelBefore);
        const b = skillForLevel(x.levelAfter);
        growth = `<table class="data"><tr><th>項目</th><th class="num">前</th><th class="num">後</th></tr>
        <tr><td>針外し</td><td class="num">${a.unhook.toFixed(1)}秒/尾</td><td class="num up">${b.unhook.toFixed(1)}秒/尾</td></tr>
        <tr><td>エサ付け</td><td class="num">${a.rebait.toFixed(1)}秒</td><td class="num up">${b.rebait.toFixed(1)}秒</td></tr>
        <tr><td>糸を出す速さ</td><td class="num">${a.dropSpeed.toFixed(2)}m/秒</td><td class="num up">${b.dropSpeed.toFixed(2)}m/秒</td></tr></table>`;
      }
      return `<h3>${esc(METHODS[mId].name)}</h3><dl class="kv"><dt>漁獲 ${x.fish}${unitOf(mId)}</dt><dd>+${x.fishXp}</dd><dt>操業時間（上限あり）</dt><dd>+${x.opXp}</dd></dl>
      <div class="bar"><i style="width:${after.max ? 100 : Math.round((after.into / after.need) * 100)}%"></i></div>
      <p class="note">${after.max ? '最大レベル' : `Lv ${after.level}・次まで ${after.need - after.into}`}</p>${lvUp ? `<p class="up">${esc(METHODS[mId].name)} Lv ${x.levelBefore} → Lv ${x.levelAfter}！ 手際が良くなりました。</p>` : ''}${growth}`;
    })
    .join('');
  const logs = app.receiptLogs || [];
  const ops = logs.map((l, i) => `<tr><td>#${i + 1}</td><td>${fmtClock(l.startT)}</td><td>${esc(METHODS[l.methodId].name)}</td><td>${esc(l.area)}</td><td class="num">${Math.round(l.durationS / 60)}分</td><td class="num">${l.count}${unitOf(l.methodId)}</td></tr>`).join('');
  let planHtml = '';
  if (r.plan) {
    const hit = logs.filter((l) => `${l.methodId}:${l.area}` === r.plan.key);
    const n = hit.reduce((a, l) => a + l.count, 0);
    planHtml = `<div class="card full"><h2>今日の狙いと結果</h2><p>狙い：<b>${esc(r.plan.label)}</b>（根拠：${esc(r.plan.basis)}）</p>
      <p>${hit.length ? `狙いどおりの場所・漁法で${hit.length}回操業し、${n}${unitOf(hit[0].methodId)}。` : '狙いの場所・漁法では操業しませんでした。'}${logs.length > hit.length ? ` ほかに${logs.length - hit.length}回の操業。` : ''}</p>
      <p class="note">この狙いと根拠は操業日誌にも残っています。</p></div>`;
  }
  // 今日の結果の札: the day in one line, first on the screen (what it brought, what it cost, the best fish)
  const nFish = (r.lines || []).reduce((a, l) => a + (l.count || 0), 0);
  const kgAll = (r.lines || []).reduce((a, l) => a + (l.kg || 0), 0);
  const best = (app.summary && app.summary.best) ? Object.entries(app.summary.best).sort((a, b) => b[1].w - a[1].w)[0] : null;
  const verdict = `<div class="card full result-card"><div class="result-line"><span class="rk">今日の結果</span><b class="rv ${r.net >= 0 ? 'good' : 'bad'}">${r.net >= 0 ? '+' : '−'}${money(Math.abs(r.net))}</b><span class="rs">売上 ${money(r.sales)}・${nFish}尾 ${kgAll.toFixed(1)}kg・資金 ${money(r.fundsAfter)}</span>${best && SPECIES[best[0]] ? `<span class="rs hit">最大 ${esc(SPECIES[best[0]].name)} ${best[1].w.toFixed(2)}kg</span>` : ''}</div></div>`;
  return `<div class="sheet"><h1>帰港・水揚げ <span class="tag">${r.day}日目</span></h1>
  <div class="grid">${verdict}</div>
  ${receiptCheers(app.profile, r).length ? `<div class="cheers" id="receiptCheers">${receiptCheers(app.profile, r).map((c) => `<span class="tag ${c.good ? 'good' : ''}">${esc(c.text)}</span>`).join('')}</div>` : ''}
  <p class="lead">魚倉の魚を一括で水揚げし、出漁経費を精算しました（自動）。${r.heardCount ? `海上で無線で聞いた話${r.heardCount}件も記録しました。` : ''}</p>
  <div class="grid">
    ${planHtml}
    ${bigCatchCard(app)}
    ${opReviewCard(app)}
    ${dayReviewCard(app)}
    ${dayMarksCard(app)}
    <div class="card full"><h2>売上</h2><div class="table-wrap"><table class="data"><tr><th>区分</th><th class="num">数</th><th class="num">重量</th><th class="num">単価</th><th class="num">金額</th></tr>${rows}
      <tr><th colspan="4">売上合計</th><th class="num">${money(r.sales)}</th></tr></table></div>${baitNote(r.baitUsed)}
      <p class="note">値段はその日の相場（旬で多い魚は安く、少ない魚・時化の翌日は高め）。</p>${recs ? `<h3>記録</h3><ul>${recs}</ul>` : ''}
      <dl class="kv" style="margin-top:8px"><dt>氷・餌（定額）</dt><dd>−${money(r.costs.base)}</dd><dt>燃料（${(r.distanceM / 1000).toFixed(1)}km）</dt><dd>−${money(r.costs.fuel)}</dd>${r.costs.crew ? `<dt>${esc(CREW.label)}の日当</dt><dd>−${money(r.costs.crew)}</dd>` : ''}${r.costs.lights ? `<dt>集魚灯の発電（${r.costs.litH}時間）</dt><dd>−${money(r.costs.lights)}</dd>` : ''}${r.costs.jigs ? `<dt>失くしたジグ（${r.costs.jigsLost}個）</dt><dd>−${money(r.costs.jigs)}</dd>` : ''}
      ${r.costs.waived ? `<dt>経費の免除</dt><dd>+${money(r.costs.waived)}</dd>` : ''}
      <dt>差引</dt><dd><b>${r.net >= 0 ? '+' : '−'}${money(Math.abs(r.net))}</b></dd><dt>資金</dt><dd>${money(r.fundsBefore)} → <b>${money(r.fundsAfter)}</b></dd></dl>
      ${r.costs.waived ? '<p class="note">資金が足りない分の経費は免除されます（不漁でも次の出港ができるように）。</p>' : ''}</div>
    <div class="card"><h2>経験</h2>${xpBlocks || '<p class="note">操業していないので経験はありません。</p>'}</div>
    <div class="card full"><h2>この航海の操業</h2>${ops ? `<div class="table-wrap"><table class="data"><tr><th>#</th><th>開始</th><th>漁法</th><th>場所</th><th class="num">時間</th><th class="num">漁獲</th></tr>${ops}</table></div>` : '<p class="note">操業していません。</p>'}
      <p class="note">航行 ${(r.distanceM / 1000).toFixed(1)}km・操業 ${Math.round(r.opSeconds / 60)}分${app.seaPlay ? `・遊んだ時間 約${app.seaPlay.realMin}分${app.seaPlay.fromT != null ? `（ゲームの ${fmtClock(app.seaPlay.fromT)}〜${fmtClockNight(app.seaPlay.toT)}）` : ''}` : ''}</p></div>
  </div>
  <p class="note">${saveLine(app.saveStatus)}</p>
  <div class="actions"><button type="button" class="btn primary" data-act="toPort">港に戻る（翌朝の話を聞く）</button><button type="button" class="btn" data-act="equip">装備・船</button><button type="button" class="btn" data-act="log">操業日誌</button><button type="button" class="btn" data-act="ledger">収支</button></div></div>`;
}

function reelCompare(level, fromId, toId) {
  const a = EQUIPMENT[fromId].reel;
  const b = EQUIPMENT[toId].reel;
  const c30a = cycleEstimate(level, fromId, 30);
  const c30b = cycleEstimate(level, toId, 30);
  const c50a = cycleEstimate(level, fromId, 50);
  const c50b = cycleEstimate(level, toId, 50);
  return `<div class="table-wrap"><table class="data wrap"><tr><th>効果</th><th class="num">現在</th><th class="num">購入後</th></tr>
  <tr><td>巻上げ速度</td><td class="num">${c30a.retrieveSpeed.toFixed(2)}m/秒</td><td class="num up">${c30b.retrieveSpeed.toFixed(2)}m/秒</td></tr>
  <tr><td>対応水深</td><td class="num">${a.maxDepth}m</td><td class="num up">${b.maxDepth}m</td></tr>
  <tr><td>手返し目安 水深30m</td><td class="num">${sec(c30a.total)}</td><td class="num up">${sec(c30b.total)}</td></tr>
  <tr><td>手返し目安 水深50m</td><td class="num">${sec(c50a.total)}</td><td class="num up">${sec(c50b.total)}</td></tr></table></div>`;
}

function trollEffect(item) {
  const t = item.troll;
  return `<div class="table-wrap"><table class="data wrap"><tr><th>効果</th><th class="num">取り付け後</th></tr>
  <tr><td>できる漁</td><td class="num up">曳縄（サワラ）</td></tr>
  <tr><td>仕掛け</td><td class="num">${t.lines}本</td></tr>
  <tr><td>潜行板の深さ</td><td class="num">${t.lureDepths.join('・')}m</td></tr>
  <tr><td>曳く速さ</td><td class="num">約${(t.towSpeed * 1.944).toFixed(0)}ノット</td></tr></table></div>`;
}

/** What an upgrade changes and where to notice it (GUIDES), as a short block. */
export function guideHtml(itemId, compact = false) {
  const g = GUIDES[itemId];
  if (!g) return '';
  const li = (xs) => xs.map((x) => `<li>${esc(x)}</li>`).join('');
  return `<div class="guide"><h3>何が変わるか</h3><ul>${li(g.changes || [])}</ul>${!compact && g.inPlay ? `<h3>遊びでの見どころ</h3><ul>${li(g.inPlay)}</ul>` : ''}${g.note ? `<p class="note">${esc(g.note)}</p>` : ''}</div>`;
}

/** Side by side: the same example water through the current and the new sounder. */
function sounderDemo(cur, item) {
  return `<div class="sdemo-wrap"><h3>同じ海を通ったときの見え方（例）</h3>
    <div class="sdemo"><figure><canvas data-sdemo="${esc(cur.id)}"></canvas><figcaption>今：${esc(cur.name)}</figcaption></figure>
    <figure><canvas data-sdemo="${esc(item.id)}"></canvas><figcaption>取り付け後：${esc(item.name)}</figcaption></figure></div>
    <p class="note">例の海（船は左から右へ毎秒1mで180秒通過）：左に底から6mのアジの群れ、中ほどに上のほうの小さな群れ、右に底へ薄く散ったマダイ。感度の高い機種では右のマダイの薄い反応と、群れの上下の形が見えるようになる。</p></div>`;
}

function haulerEffect(profile, item) {
  const lv = levelFromXp(profile.methods.longline.xp);
  const hand = longlineSkillForLevel(lv).haul;
  const m = item.hauler.haul;
  return `<div class="table-wrap"><table class="data wrap"><tr><th>効果（延縄Lv${lv}）</th><th class="num">手で揚げる</th><th class="num">取り付け後</th></tr>
  <tr><td>揚げ縄の速さ</td><td class="num">${hand.toFixed(2)}m/秒</td><td class="num up">${m.toFixed(1)}m/秒</td></tr>
  <tr><td>約594mを揚げる時間（魚なし）</td><td class="num">${sec(594 / hand)}</td><td class="num up">${sec(594 / Math.max(hand, m))}</td></tr>
  <tr><td>魚を外す</td><td class="num">手作業</td><td class="num">手作業（変わらない）</td></tr></table></div>
  ${gearOfType(profile, 'longline').length ? '' : '<p class="note">延縄具がないと使い道はありません。</p>'}`;
}

function longlineEffect(item) {
  const l = item.longline;
  return `<div class="table-wrap"><table class="data wrap"><tr><th>効果</th><th class="num">取り付け後</th></tr>
  <tr><td>できる漁</td><td class="num up">延縄（マダイ）</td></tr>
  <tr><td>針の数</td><td class="num">${l.hooks}本（${l.spacing}m間隔）</td></tr>
  <tr><td>縄の長さ</td><td class="num">約${(l.hooks - 1) * l.spacing}m</td></tr>
  <tr><td>張れる水深</td><td class="num">${METHODS.longline.minDepth}〜${l.maxDepth}m</td></tr></table></div>`;
}

/** What a sounder's depth mapping is, for the shop's table. */
function mapText(m) {
  return m === 'swath' ? '面' : m ? '線' : 'なし';
}

function sounderEffect(cur, item) {
  const a = cur.sounder;
  const b = item.sounder;
  const yn = (x) => (x ? 'あり' : 'なし');
  const up = (now, was) => (now && !was ? 'up' : '');
  return `<div class="table-wrap"><table class="data wrap fx"><tr><th>効果</th><th class="num">現在</th><th class="num">取付後</th></tr>
  <tr><td>高周波の幅</td><td class="num">${a.halfAngleDeg * 2}°</td><td class="num up">${b.halfAngleDeg * 2}°</td></tr>
  <tr><td>低周波の幅</td><td class="num">${a.low ? `${a.low.halfAngleDeg * 2}°` : 'なし'}</td><td class="num ${up(b.low, a.low)}">${b.low ? `${b.low.halfAngleDeg * 2}°` : 'なし'}</td></tr>
  <tr><td>細かさ</td><td class="num">${a.binSize}m</td><td class="num up">${b.binSize}m</td></tr>
  <tr><td>探れる深さ</td><td class="num">${a.maxRange}m</td><td class="num up">${b.maxRange}m</td></tr>
  <tr><td>感度</td><td class="num">${a.gainK >= 800 ? '高い' : '標準'}</td><td class="num ${b.gainK >= 800 && a.gainK < 800 ? 'up' : ''}">${b.gainK >= 800 ? '高い' : '標準'}</td></tr>
  <tr><td>反応の深さの数字</td><td class="num">${yn(a.readout)}</td><td class="num ${up(b.readout, a.readout)}">${yn(b.readout)}</td></tr>
  <tr><td>左右の帯</td><td class="num">${a.side ? `${a.side.range}m` : 'なし'}</td><td class="num ${up(b.side, a.side)}">${b.side ? `${b.side.range}m` : 'なし'}</td></tr>
  <tr><td>底質の帯</td><td class="num">${yn(a.bottomId)}</td><td class="num ${up(b.bottomId, a.bottomId)}">${yn(b.bottomId)}</td></tr>
  <tr><td>自作海底図</td><td class="num">${mapText(a.mapping)}</td><td class="num ${b.mapping && b.mapping !== a.mapping ? 'up' : ''}">${mapText(b.mapping)}</td></tr></table></div>
  <p class="note">幅は狭いほど真下だけを分けて映す。自作海底図の「線」は真下だけを測り（線の間が 90m 以内なら面に補う）、「面」は左右それぞれ水深と同じ幅まで一度に測る。「なし」でも、その日の航跡には水深の色が付く。</p>`;
}

function extraLineCard(p) {
  const have = 1 + (p.extraLines || 0);
  const full = have >= LONGLINE_LINES.max;
  const linePrice = extraLinePrice(p);
  const can = !full && p.funds >= linePrice;
  return `<div class="card offer"><h2>縄 ${have}本 <span class="tag">${have}/${LONGLINE_LINES.max}</span></h2>
    <p class="note">縄は1本ずつ別の場所に張れます。張り終えたら次の縄を別の場所に張り、浸けている間に他の漁もできます。揚げるときは近い縄から（または番号を選んで）揚げます。</p>
    ${full ? '<p class="note">これ以上は持てません。</p>' : `<div class="actions"><button type="button" class="btn primary" data-act="buyLine" ${can ? '' : 'disabled'}>縄を1本買い足す（${money(linePrice)}）</button>${can ? '' : `<span class="note">資金が足りません</span>`}</div>`}</div>`;
}

/** Which boat model has a slot this item fits (for "not on this boat" notes). */
function whereItFits(item) {
  const out = [];
  for (const m of Object.values(BOATS)) for (const sl of m.slots) if (fits(item, sl)) out.push(`${m.name}の${sl.label}`);
  return out;
}

export function equipScreen(app) {
  const p = app.profile;
  const model = BOATS[p.boat.model];
  const level = levelFromXp(p.methods.handline.xp);
  const fitsHere = (it) => model.slots.some((sl) => fits(it, sl));
  const slotCards = model.slots
    .map((slot) => {
      const cur = itemOf(p, slot.id);
      const offers = Object.values(EQUIPMENT).filter((it) => fits(it, slot) && (!cur || it.id !== cur.id) && it.price > 0);
      const offerHtml = offers
        .map((it) => {
          const pv = purchasePreview(p, it.id, slot.id);
          const cmp = it.type === 'reel' ? reelCompare(level, cur ? cur.id : 'reel_hand', it.id) : it.type === 'troll' ? trollEffect(it) : it.type === 'longline' ? longlineEffect(it) : it.type === 'hauler' ? haulerEffect(p, it) : it.type === 'sounder' && cur ? sounderEffect(cur, it) : '';
          const demo = it.type === 'sounder' && cur ? sounderDemo(cur, it) : '';
          return `<div class="card offer"><h2>${esc(it.name)} <span class="tag">${money(pv.price)}</span></h2><p class="note">${esc(it.desc)}</p>${cmp}${demo}${guideHtml(it.id)}
          <dl class="kv" style="margin-top:8px"><dt>支払総額</dt><dd>${money(pv.price)}</dd><dt>購入後の資金</dt><dd>${money(Math.max(0, pv.fundsAfter))}</dd><dt>外す装備</dt><dd>${cur ? `${esc(cur.name)} → 倉庫` : 'なし（空きの取付位置）'}</dd></dl>
          <div class="actions"><button type="button" class="btn primary" data-act="buy" data-item="${esc(it.id)}" data-slot="${esc(slot.id)}" ${pv.ok ? '' : 'disabled'}>購入して取り付ける</button>${pv.ok ? '' : `<span class="note">${esc(pv.reason)}</span>`}</div></div>`;
        })
        .join('');
      const stored = p.storage.filter((x) => fits(EQUIPMENT[x.itemId], slot) && (!cur || x.itemId !== cur.id));
      const storedHtml = stored.map((x) => `<div class="actions"><span>${esc(EQUIPMENT[x.itemId].name)}（倉庫）</span><button type="button" class="btn" data-act="equipStored" data-uid="${esc(x.uid)}" data-slot="${esc(slot.id)}">ここに付ける</button></div>`).join('');
      const unmount = cur && slot.optional ? `<button type="button" class="btn" data-act="unmount" data-slot="${esc(slot.id)}">外して倉庫へ</button>` : '';
      // 延縄の縄（R07）: lines bought beyond the one that comes with the gear
      const lines = cur && cur.type === 'longline' ? extraLineCard(p) : '';
      return `<div class="card"><h2>${esc(slot.label)}</h2><p><b>${esc(cur ? cur.name : '（空き）')}</b></p><p class="note">${esc(cur ? cur.desc : 'この位置に対応する装備を取り付けられます。')}</p>
        ${unmount ? `<div class="actions">${unmount}</div>` : ''}${lines}${storedHtml}${offerHtml}</div>`;
    })
    .join('');
  const storage = p.storage.length
    ? `<div class="card full"><h2>倉庫</h2><div class="table-wrap"><table class="data wrap"><tr><th>装備</th><th>付けられる位置（この船）</th><th class="num">売値</th><th></th></tr>${p.storage
        .map((x) => {
          const it = EQUIPMENT[x.itemId];
          const where = model.slots.filter((sl) => fits(it, sl)).map((sl) => sl.label);
          return `<tr><td>${esc(it.name)}</td><td>${where.length ? esc(where.join('・')) : `<span class="tag warn">この船には付けられる位置がない</span> <span class="note">${esc(whereItFits(it).join('・'))}なら可</span>`}</td><td class="num">${money(sellPrice(p, it))}</td><td><button type="button" class="mini" data-act="sell" data-uid="${esc(x.uid)}">売る</button></td></tr>`;
        })
        .join('')}</table></div><p class="note">倉庫の装備はなくなりません。売ると記載の金額が資金に入り、倉庫から消えます。</p></div>`
    : '';
  const others = Object.values(EQUIPMENT).filter((it) => it.price > 0 && !fitsHere(it));
  const otherHtml = others.length
    ? `<div class="card full"><h2>この船には付けられない装備</h2><ul>${others.map((it) => `<li><b>${esc(it.name)}</b>（${money(itemPrice(p, it))}）：${esc(whereItFits(it).join('・'))}に付けられる。${esc(it.desc)}</li>`).join('')}</ul>
      <div class="actions"><button type="button" class="btn" data-act="market">船の買い替えを見る</button></div></div>`
    : '';
  return `<div class="sheet"><h1>装備</h1>
  <p class="lead">${esc(p.boat.name)}（${esc(model.name)}）。装備は船体に決められた取付位置へ付けます。外した装備は倉庫に残り、別の位置へ付け直したり売ったりできます。資金：<b>${money(p.funds)}</b></p>
  <div class="grid">${slotCards}${storage}${otherHtml}</div>
  <p class="note">${saveLine(app.saveStatus)}</p>
  <div class="actions"><button type="button" class="btn primary" data-act="toPort">港に戻る</button><button type="button" class="btn" data-act="market">船の買い替え</button></div></div>`;
}

function boatSpecRows(cur, next) {
  const row = (label, a, b, better) => `<tr><td>${label}</td><td class="num">${a}</td><td class="num ${better ? 'up' : ''}">${b}</td></tr>`;
  const reelSlots = (m) => m.slots.filter((sl) => sl.accepts.includes('reel')).length;
  const has = (m, mount) => (m.slots.some((sl) => sl.accepts.includes(mount)) ? '可' : '不可');
  const kt = (m) => `${(m.speeds[m.steps.full] * 1.944).toFixed(0)}ノット`;
  return `<div class="table-wrap"><table class="data wrap spec"><tr><th>性能（表示どおり）</th><th class="num">今の船</th><th class="num">この船</th></tr>
    ${row('全長', `${cur.length}m`, `${next.length}m`, false)}
    ${row('魚倉', `${cur.holdKg}kg`, `${next.holdKg}kg`, next.holdKg > cur.holdKg)}
    ${row('全速', kt(cur), kt(next), next.speeds[next.steps.full] > cur.speeds[cur.steps.full])}
    ${row('燃料', `${cur.fuelPerKm}G/km`, `${next.fuelPerKm}G/km`, next.fuelPerKm < cur.fuelPerKm)}
    ${row('一本釣りの竿受け', `${reelSlots(cur)}か所`, `${reelSlots(next)}か所`, reelSlots(next) > reelSlots(cur))}
    ${row('大型の魚探（ES-2・SV-1）', has(cur, 'sounder_l'), has(next, 'sounder_l'), has(next, 'sounder_l') === '可' && has(cur, 'sounder_l') !== '可')}
    ${row('アウトリガー（TR-2）', has(cur, 'troll_l'), has(next, 'troll_l'), has(next, 'troll_l') === '可' && has(cur, 'troll_l') !== '可')}
    ${row('行ける範囲', esc(cur.range.label), esc(next.range.label), cur.range.maxY != null && next.range.maxY == null)}
    ${row('風での流されやすさ', `${Math.round(cur.windage * 1000) / 10}%`, `${Math.round(next.windage * 1000) / 10}%`, next.windage < cur.windage)}</table></div>`;
}

export function marketScreen(app) {
  const p = app.profile;
  const cur = BOATS[p.boat.model];
  const cards = boatOffers(p)
    .map((o) => {
      const m = BOATS[o.model];
      const plan = planBoatPurchase(p, o.id);
      const inc = Object.entries(o.included).map(([slotId, itemId]) => `${m.slots.find((x) => x.id === slotId).label}：${EQUIPMENT[itemId].name}`);
      return `<div class="card"><h2>${esc(o.title)} <span class="tag ${o.kind === 'new' ? 'good' : ''}">${o.kind === 'new' ? '新艇' : '中古'}</span></h2>
        <p class="note">${esc(o.note)}</p>
        ${boatSpecRows(cur, m)}
        <p class="note">付属の装備：${inc.length ? esc(inc.join('、')) : 'なし（今の装備を移す）'}</p>
        <dl class="kv"><dt>本体価格</dt><dd>${money(plan.price)}</dd><dt>下取り（今の${esc(cur.name)}）</dt><dd>−${money(plan.tradeIn)}</dd><dt>差引の支払い</dt><dd><b>${money(plan.payable)}</b></dd></dl>
        <div class="actions"><button type="button" class="btn ${plan.ok ? 'primary' : ''}" data-act="boatQuote" data-offer="${esc(o.id)}">見積もりと装備の行き先を見る</button>${plan.ok ? '' : `<span class="note">${esc(plan.reason)}</span>`}</div></div>`;
    })
    .join('');
  return `<div class="sheet"><h1>船の買い替え</h1>
  <p class="lead">使う船は一隻だけです。買い替えると今の船は下取りに出し、付けていた装備は新しい船の合う位置へ移すか、倉庫に入れます。中古船も性能は表示どおりで、隠れた故障はありません（安い代わりに前の持ち主の装備付き）。資金：<b>${money(p.funds)}</b></p>
  <div class="card" style="margin-bottom:12px"><h2>今の船：${esc(p.boat.name)}（${esc(cur.name)}）</h2>
    <p class="note">${cur.slots.map((sl) => `${sl.label}：${itemOf(p, sl.id) ? itemOf(p, sl.id).name : '空き'}`).map(esc).join('／')}</p></div>
  <div style="margin-bottom:12px">${playtestCard(app)}</div>
  <div class="grid">${cards}</div>
  <div class="actions"><button type="button" class="btn primary" data-act="toPort">港に戻る</button><button type="button" class="btn" data-act="equip">装備</button></div></div>`;
}

/** Full quote: what is paid and where every item goes, before confirming. */
export function boatQuoteModal(profile, offerId) {
  const plan = planBoatPurchase(profile, offerId);
  const m = BOATS[plan.offer.model];
  const moves = plan.moves
    .map((mv) => `<tr><td>${esc(EQUIPMENT[mv.itemId].name)}</td><td>${esc(mv.from)}</td><td>${mv.to ? esc(mv.toLabel) : `<span class="tag warn">倉庫</span> <span class="note">${esc(mv.why)}</span>`}</td></tr>`)
    .join('');
  const extra = [
    ...plan.included.map((x) => `<tr><td>${esc(EQUIPMENT[x.itemId].name)}</td><td>付属（${esc(plan.offer.kind === 'used' ? '前の持ち主の装備' : '新艇')}）</td><td>新しい船の${esc(x.label)}</td></tr>`),
    ...plan.standard.map((x) => `<tr><td>${esc(EQUIPMENT[x.itemId].name)}</td><td>標準装備（合う魚探がないため）</td><td>新しい船の${esc(m.slots.find((s) => s.id === x.slotId).label)}</td></tr>`),
  ].join('');
  return `<div class="card quote"><h2>見積もり：${esc(plan.offer.title)}</h2>
    <dl class="kv"><dt>本体価格</dt><dd>${money(plan.price)}</dd><dt>下取り（今の船）</dt><dd>−${money(plan.tradeIn)}</dd><dt>支払総額</dt><dd><b>${money(plan.payable)}</b></dd><dt>購入後の資金</dt><dd><b>${money(plan.fundsAfter)}</b></dd></dl>
    <h3>装備の行き先</h3>
    <div class="table-wrap"><table class="data wrap"><tr><th>装備</th><th>今</th><th>買い替え後</th></tr>${moves}${extra}</table></div>
    <p class="note">倉庫に入った装備はなくならず、あとで付け直したり売ったりできます。船名「${esc(profile.boat.name)}」は新しい船に引き継ぎます。</p>
    <div class="actions"><button type="button" class="btn primary" data-act="buyBoatConfirm" data-offer="${esc(offerId)}" ${plan.ok ? '' : 'disabled'}>この内容で買い替える</button><button type="button" class="btn" data-act="closeModal">やめる</button>${plan.ok ? '' : `<span class="note">${esc(plan.reason)}</span>`}</div></div>`;
}

const END_TEXT = { player: '終了', redrift: '流し直し', return: '帰港', day_end: '時間切れ', hold_full: '魚倉満杯', move: '移動', haul: '揚げ縄へ' };

export function logScreen(app) {
  const p = app.profile;
  const f = app.logFilter || { method: '', area: '' };
  const areas = [...new Set(p.logs.map((l) => l.area))];
  const gearSig = (boat, items) => `${boat}:${items.join('+')}`;
  const nowSig = (m) => gearSig(p.boat.model, methodGear(p, m));
  const logs = p.logs.filter((l) => (!f.method || (l.methodId || 'handline') === f.method) && (!f.area || l.area === f.area)).slice().reverse();
  const rows = logs
    .map((l) => {
      const m = l.methodId || 'handline';
      const g = logTags(l);
      const thenItems = logGearItems({ ...l, methodId: m });
      const thenBoat = l.gear.boat || 'skiff_1';
      const lvNow = levelFromXp(p.methods[m].xp);
      const marks = [];
      if (gearSig(thenBoat, thenItems) !== nowSig(m)) marks.push('船・装備が今と違う');
      if (Math.abs(lvNow - l.level) >= 2) marks.push(`当時Lv${l.level}`);
      return `<tr><td>${l.day}日目</td><td>${fmtClock(l.startT)}–${fmtClock(l.endT)}<div class="note">${esc(timeBandLabel(g.timeBand))}</div></td><td>${esc(METHODS[m].name)}</td><td>${esc(l.area)}</td><td class="num">${Math.round(l.durationS / 60)}分</td>
      <td class="num">${l.count === 0 ? '<span class="tag">この時間に漁獲なし</span>' : `${l.count}${unitOf(m)}`}${l.bySpecies ? `<div class="note">${esc(Object.entries(l.bySpecies).map(([sp, c]) => `${SPECIES[sp].name}${c.s + c.m + c.l}`).join('・'))}${l.snags ? `・根掛かり${l.snags}` : ''}${l.baits ? `・活きエサ${l.baits}尾` : ''}</div>` : ''}</td><td class="num">${l.kg.toFixed(1)}kg</td><td class="num">${opRate(l).toFixed(0)}${unitOf(m)}/時</td>
      <td class="num">${l.tana.min != null ? `${l.tana.min.toFixed(0)}–${l.tana.max.toFixed(0)}m` : '—'}${l.longline ? `<div class="note">浸け${l.longline.soakMin}分</div>` : ''}</td><td class="num">${Math.round(l.sounder.echoRatio * 100)}%</td><td>${esc(l.conditions.tideName)}・風${esc(g.windBand)}・潮${l.conditions.current.speed.toFixed(2)}m/s</td>
      <td>Lv${l.level}・${esc(BOATS[thenBoat] ? BOATS[thenBoat].name : thenBoat)}・${esc(thenItems.map((id) => (EQUIPMENT[id] ? EQUIPMENT[id].name : id)).join('＋') || '—')}${l.crew ? `＋${esc(CREW.label)}` : ''}${marks.map((x) => `<span class="tag warn">${esc(x)}</span>`).join('')}</td><td>${l.plan ? esc(l.plan.label) : '—'}</td><td>${esc(END_TEXT[l.endReason] || l.endReason)}</td></tr>`;
    })
    .join('');
  let summary = '';
  if (f.method && f.area) {
    const s = similarLogs(p.logs, { methodId: f.method, area: f.area, forecast: app.forecast, profile: p });
    summary = `<div class="card" style="margin-bottom:10px"><h2>${esc(f.area)}・${esc(METHODS[f.method].name)}の記録（今日の予報：${esc(s.tags.tideClass)}・風${esc(s.tags.windBand)}と比べて）</h2><ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`;
  }
  const opt = (v, cur, label) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  const reps = p.knowledge.reports.slice().reverse().slice(0, 40);
  const repRows = reps
    .map((r) => {
      const l = reportLine(r, p.day + 1);
      return `<tr><td>${esc(l.who)}</td><td>${esc(l.when)}</td><td>${esc(l.heard)}</td><td>${esc(l.relay)}${esc(r.text)}${l.opinion ? `<div class="note">${esc(l.opinion)}</div>` : ''}</td></tr>`;
    })
    .join('');
  const intr = p.interruptedVoyages.length ? `<p class="note">海上で中断され記録されなかった航海：${p.interruptedVoyages.map((v) => `${v.day}日目`).join('、')}</p>` : '';
  return `<div class="sheet wide"><h1>操業日誌</h1>
  <p class="lead">操業を終えるたびに自動で記録されます（帰港・精算時に保存）。不漁も、装備やレベルも残ります。魚探反応＝操業中に魚探で群れの反応が出ていた割合。</p>
  <div class="actions" style="margin:0 0 10px"><label>漁法 <select data-filter="method">${opt('', f.method, 'すべて')}${Object.values(METHODS).map((m) => opt(m.id, f.method, m.name)).join('')}</select></label>
    <label>場所 <select data-filter="area">${opt('', f.area, 'すべて')}${areas.map((a) => opt(a, f.area, a)).join('')}</select></label>
    <span class="note">漁法と場所を選ぶと、今日の条件に似た記録をまとめます。</span></div>
  ${summary}
  ${logs.length ? `<div class="card table-wrap"><table class="data"><tr><th>日</th><th>時刻</th><th>漁法</th><th>場所</th><th class="num">時間</th><th class="num">漁獲</th><th class="num">重量</th><th class="num">時間あたり</th><th class="num">タナ/深さ</th><th class="num">魚探反応</th><th>海況</th><th>腕前・装備</th><th>狙い</th><th>終了</th></tr>${rows}</table></div>` : '<div class="card"><p class="note">該当する記録がありません。</p></div>'}
  ${intr}
  <div class="card" style="margin-top:12px"><h2>聞いた話の記録（新しい順・最大40件）</h2>${repRows ? `<div class="table-wrap"><table class="data"><tr><th>誰から</th><th>観測</th><th>聞いた</th><th>内容</th></tr>${repRows}</table></div>` : '<p class="note">まだありません。</p>'}</div>
  <div class="actions"><button type="button" class="btn primary" data-act="toPort">港に戻る</button></div></div>`;
}

export function saveScreen(app) {
  const p = app.profile;
  const exportBtn = app.hosted
    ? '<button type="button" class="btn" data-act="copySave">セーブをコピー（文字列）</button>'
    : '<button type="button" class="btn" data-act="export">セーブを書き出す（JSON）</button><button type="button" class="btn" data-act="copySave">文字列としてコピー</button>';
  return `<div class="sheet"><h1>セーブ管理</h1>
  <div class="grid"><div class="card"><h2>現在のセーブ</h2>
    ${p ? `<dl class="kv"><dt>日数</dt><dd>${p.day}日目まで</dd><dt>資金</dt><dd>${money(p.funds)}</dd><dt>一本釣り</dt><dd>Lv ${levelFromXp(p.methods.handline.xp)}</dd><dt>曳縄</dt><dd>Lv ${levelFromXp(p.methods.troll.xp)}</dd><dt>延縄</dt><dd>Lv ${levelFromXp(p.methods.longline.xp)}</dd><dt>根魚釣り</dt><dd>Lv ${levelFromXp((p.methods.negyo || { xp: 0 }).xp)}</dd><dt>泳がせ釣り</dt><dd>Lv ${levelFromXp((p.methods.oyogase || { xp: 0 }).xp)}</dd><dt>イカ釣り</dt><dd>Lv ${levelFromXp((p.methods.ika || { xp: 0 }).xp)}</dd><dt>操業記録</dt><dd>${p.logs.length}件</dd><dt>聞いた話</dt><dd>${p.knowledge.reports.length}件</dd><dt>保存回数</dt><dd>${app.revision}</dd></dl>` : '<p class="note">プロフィールがありません。</p>'}
    <p class="note">${saveLine(app.saveStatus)}</p>
    <p class="note">このブラウザの保存領域（localStorage）に保存しています。直前のセーブを1つバックアップとして残します。以前の版（M0）のセーブを読み込んだときは、元のデータも別に残しています。ブラウザのデータ消去で消えるため、大事な進行は書き出して保管してください。</p>
    ${app.hosted ? '<p class="note">この公開ページではファイルのダウンロードができないため、セーブは文字列としてコピーして保管してください（メモアプリなどに貼り付け）。</p>' : ''}
    <div class="actions">${p ? exportBtn : ''}</div></div>
  <div class="card"><h2>セーブを読み込む</h2><p class="note">書き出したJSONファイルを読み込みます（M0のセーブも可）。内容を確認してから置き換え、現在のセーブはバックアップに残します。</p>
    <input type="file" id="importFile" accept="application/json,.json">
    <p class="note" style="margin-top:12px">または、コピーしておいたセーブの文字列を貼り付けて読み込む：</p>
    <textarea class="paste" id="pasteArea" placeholder="ここに貼り付け"></textarea>
    <div class="actions"><button type="button" class="btn" data-act="importPaste">貼り付けた内容を読み込む</button></div>
    <p id="importResult" class="note"></p></div>
  ${p ? newGameCard(app) + playtestCard(app) : ''}</div>
  <div class="actions"><button type="button" class="btn primary" data-act="${p ? 'toPort' : 'toTitle'}">戻る</button></div></div>`;
}

/** セーブ管理: start a new game while the own progress is kept aside (to try the season lengths). */
export function newGameCard(app) {
  return `<div class="card new-game"><h2>新しく始める（季節の長さを試す）</h2>
    <p class="note">難易度と季節の長さ（15日・6日・5日）を選んで、はじめから始めます。${app && app.inPlaytest ? '' : '今の自分の進行は別に残し、「自分の進行に戻す」でいつでも戻せます（新しく始めた進行は戻したときに消えます）。'}</p>
    <div class="actions"><button type="button" class="btn" data-act="newGameTrial">新しく始める</button></div></div>`;
}

/** 難易度（R05）: chosen once when a new game starts; only the money differs. */
export function difficultyModal(force = false, trial = false) {
  const opts = Object.values(DIFFICULTY)
    .map((d) => `<div class="card offer diff-${d.id}"><h2>${esc(d.name)}</h2><p class="note">${esc(d.desc)}</p>
      <dl class="kv"><dt>始めの資金</dt><dd>${money(d.startFunds)}</dd><dt>魚の値段</dt><dd>${Math.round(d.price * 100)}%</dd><dt>経費</dt><dd>${Math.round(d.cost * 100)}%</dd><dt>装備・船</dt><dd>${Math.round(d.gear * 100)}%</dd></dl>
      <div class="actions"><button type="button" class="btn ${d.id === 'normal' ? 'primary' : ''}" data-act="startDiff" data-diff="${d.id}"${force ? ' data-force="1"' : ''}${trial ? ' data-trial="1"' : ''}>「${esc(d.name)}」で始める</button></div></div>`)
    .join('');
  return `<div class="card quote"><h2>難易度を選ぶ</h2><p>海・魚・天気はどれも同じで、違うのはお金（魚の値段・経費・装備の値段・始めの資金）だけです。あとから変えることはできません。</p>
    <div class="diff-grid">${opts}</div>
    <div class="card season-pick"><h2>季節の長さ（試し中）</h2>
      <label class="season-opt"><input type="radio" name="seasonDays" value="15" checked> 15日（今まで・1年60日）</label>
      <label class="season-opt"><input type="radio" name="seasonDays" value="6"> 6日（1年24日）</label>
      <label class="season-opt"><input type="radio" name="seasonDays" value="5"> 5日（1年20日）</label>
      <p class="note">短いほど季節が早く巡ります。いま試しているところで、あとで1つに決めます。</p></div>
    <div class="actions"><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`;
}

/** Port, before the very first voyage: what the day looks like, in three lines. */
export function firstDayCard() {
  return `<details class="card first-day"><summary><b>はじめての出港</b>（3つの手順）</summary><ol>
    <li><b>港</b>：下の候補（A〜C）は、仲間の話と自分の記録から作った「今日の狙い」です。どれかの「狙って出港」か「狙いを決めずに出港」を押します。</li>
    <li><b>海</b>：魚探で群れの反応を探し、潮上で止まって「操業開始」。釣る作業は自動です。海でも案内が出ます。</li>
    <li><b>帰港</b>：港に着くと自動で水揚げ・精算して保存します。</li></ol>
    <div class="actions"><button type="button" class="btn small" data-act="help">手引きを読む</button><button type="button" class="btn small" data-act="guideOff">案内を出さない</button></div></details>`;
}

// ---------------------------------------------------------------- the player's marks (印)
const KIND_ICON = { manual: '▲', sounder: '■', side: '◆', sonar: '✚', chart: '▲' };

/**
 * The list of marks (saved and, at sea, today's): name, how it was made, when,
 * the depths read then, distance/bearing from the boat; rename, memo, delete,
 * and at sea a straight run to it. `editKey` opens the form for one row,
 * `delKey` asks before deleting one.
 */
/** 今日の大物: the big fish of the voyage (1.35 times the weight of their size, or a record), at the top of the landing screen. */
export function bigCatchCard(app) {
  const big = (app.summary && app.summary.big) || [];
  if (!big.length) return '';
  const rows = big.map((b) => `<li><b>${esc(SPECIES[b.species].name)} ${b.w.toFixed(2)}kg</b> <span class="sub">${esc(SPECIES[b.species].sizes[b.size].label)}・${fmtClock(b.t)}</span>${b.record ? ' <span class="tag good">自己記録</span>' : ''}</li>`).join('');
  return `<div class="card full" id="bigCatch"><h2>今日の大物 <span class="tag good">${big.length}</span></h2><ul class="mk-list">${rows}</ul></div>`;
}

/** 海図に出す印の種類（表示）: one check box for each. */
export function chartLayersCard(layers, cats) {
  const row = (id, label) => `<label class="mk-layer"><input type="checkbox" class="chart-layer" data-layer="${id}" ${layers[id] === false ? '' : 'checked'}> ${esc(label)}</label>`;
  return `<div class="card"><h2>海図に出す印</h2><p class="note">海図の見た目だけが変わります（印は消えません）。広い縮尺（5km幅以上）では、近い印は数字の丸にまとまり、タップするとそこへ寄って拡大します。</p>
    <div class="mk-layers">${Object.entries(cats).map(([k, l]) => row(k, `${l}の印`)).join('')}${row('today', '今日打った印')}${row('auto', '魚探の自動の印')}${row('peers', '仲間の話の場所')}</div>
    <div class="actions"><button type="button" class="btn small" data-act="chartLayersAll" data-v="1">全部出す</button><button type="button" class="btn small" data-act="chartLayersAll" data-v="0">全部消す</button><button type="button" class="btn primary" data-act="closeModal">閉じる</button></div></div>`;
}

/** 今日の操業の答え合わせ（PLAN_R15 段2）: each operation of the day with why it caught or did not (after the day; see opReviews). */
const OP_VERDICT = { good: ['当たり', 'good'], fair: ['まずまず', ''], dull: ['渋い時間', 'warn'], empty: ['魚がいない', 'warn'] };
export function opReviewCard(app) {
  const logs = app.receiptLogs || [];
  const rv = app.opReviews || [];
  if (!logs.length || !rv.length) return '';
  const row = (l, i) => {
    const r = rv[i];
    if (!r) return '';
    const [label, cls] = OP_VERDICT[r.verdict] || ['', ''];
    return `<li class="op-review-row"><div class="mk-main"><b>#${i + 1}</b> <span class="sub">${fmtClock(l.startT)} ${esc(METHODS[l.methodId].name)}・${esc(l.area)}・${Math.round(l.durationS / 60)}分・${l.count}${unitOf(l.methodId)}</span> <span class="tag ${cls}">${esc(label)}</span></div>
      <div class="mk-memo"><b>${esc(r.head)}</b></div>
      <ul class="op-review-lines">${r.lines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></li>`;
  };
  // what stays of today's operations (A6a): they join the log, which the morning's candidates read as 「自分の記録」
  const by = new Map();
  for (const l of logs) {
    const k = `${l.area}・${METHODS[l.methodId].name}`;
    by.set(k, (by.get(k) || 0) + l.count);
  }
  const kept = [...by.entries()].slice(0, 3).map(([k, n]) => `${k}：${n}尾`).join('、') + (by.size > 3 ? ' ほか' : '');
  const rows = logs.map((l, i) => row(l, i));
  const shown = rows.slice(0, 6).join('');
  const rest = rows.slice(6).join('');
  return `<div class="card full" id="opReview"><h2>今日の操業の答え合わせ</h2>
    <p class="note">帰港後に、その日の海を振り返って書いています。海の上では分からなかったことも含みます。</p>
    <ul class="mk-list op-review-list">${shown}</ul>${rest ? `<details><summary>残りの操業（${logs.length - 6}回）</summary><ul class="mk-list op-review-list">${rest}</ul></details>` : ''}
    <p class="note" id="opKept">今日の操業は日誌に残り、明日からの候補の「自分の記録」に入ります（${esc(kept)}）。</p></div>`;
}

/** 今日の海の答え合わせ: where the fish fed best anywhere on the map today, and why (after the day; see dayreview.js). */
export function dayReviewCard(app) {
  const r = app.dayReview;
  if (!r || !r.spots.length) return '';
  const saved = app.reviewSaved || [];
  const map = '<canvas id="reviewChart" class="review-map" role="img" aria-label="今日よく食った場所の地図（緑：近海、橙：遠い海、黄色の点：自分の操業場所）"></canvas>';
  const row = (p, i) => {
    const t = (x) => fmtClock(x);
    const near = p.nearestM == null ? '' : p.nearestM < 1500 ? `<span class="tag good">この近くで操業しました（${p.nearestM}m）</span>` : `<span class="note">自分の操業場所から ${p.nearestM >= 1000 ? `${(p.nearestM / 1000).toFixed(1)}km` : `${p.nearestM}m`}</span>`;
    const done = saved.includes(i);
    return `<li class="mk-row"><div class="mk-main"><b>${i + 1}. ${esc(p.name)}</b> <span class="tag">${esc(p.level)}</span> <span class="sub">${esc(p.place)}・港から${p.distKm}km・${t(p.fromT)}〜${t(p.toT)}</span> ${near}</div>
      <div class="mk-memo">${esc(p.reason)}</div>
      <div class="mk-acts"><button type="button" class="btn small" data-act="reviewMark" data-i="${i}" ${done ? 'disabled' : ''}>${done ? '印に残しました' : '印に残す'}</button></div></li>`;
  };
  const part = (zone, title, note) => {
    const rows = r.spots.map((p, i) => ({ p, i })).filter(({ p }) => p.zone === zone).map(({ p, i }) => row(p, i)).join('');
    return rows ? `<h3>${title}</h3><p class="note">${note}</p><ul class="mk-list">${rows}</ul>` : '';
  };
  return `<div class="card full" id="dayReview"><h2>今日の海の答え合わせ</h2>
    <p class="note">帰港後に、その日の海を振り返った記録です（今日の自分の釣果とは別に、海全体で魚がよく食った場所）。海の上の候補や魚探には出ていません。自然相手なので、理由が分からない日もあります。</p>
    ${map}
    ${part('near', '近海（港から6.5km以内）', '緑の丸。潮・まずめ・潮表など、通説どおりに説明できることが多い場所です。')}
    ${part('far', '遠い海', 'オレンジの丸。沖は当たり外れが大きく、潮に関係なく食う日もあります。黄色の点は今日の自分の操業場所。')}</div>`;
}

/** 今日の印: the marks of the voyage just ended, to be kept or let go (帰港後の整理). `app.markDecide`: id -> 'keep' | 'drop'. */
export function dayMarksCard(app) {
  const p = app.profile;
  const pend = p.lastDayMarks || [];
  const saved = savedToday(p);
  if (app.markDecided) return '<div class="card full" id="dayMarks"><h2>今日の印</h2><p class="note">整理しました。残した印は、港の「印」の一覧と海図に出ます。</p></div>';
  if (!pend.length && !saved.length) return '';
  const dec = app.markDecide || {};
  const rows = [
    ...saved.map((m) => ({ m, def: 'keep', tag: 'ずっと残す' })),
    ...pend.map((m) => ({ m, def: 'drop', tag: m.kind === 'auto' ? '自動の印' : '今日だけ' })),
  ]
    .map(({ m, def, tag }) => {
      const cur = dec[m.id] || def;
      const kind = (MARK_KINDS[m.kind] || { label: '印' }).label;
      const where = [m.depth != null ? `水深${Math.round(m.depth)}m` : '', m.echo != null ? `反応${Math.round(m.echo)}m` : ''].filter(Boolean).join('・');
      return `<li class="mk-row"><div class="mk-main"><b>${esc(markTitle(m))}</b> <span class="tag">${esc(tag)}</span> <span class="sub">${esc(kind)}・${fmtClock(m.t)}${where ? `・${where}` : ''}${m.memo ? `・${esc(m.memo)}` : ''}</span></div>
        <div class="mk-acts"><button type="button" class="btn small${cur === 'keep' ? ' primary' : ''}" data-act="markDay" data-id="${esc(m.id)}" data-v="keep">残す</button><button type="button" class="btn small${cur === 'drop' ? ' primary' : ''}" data-act="markDay" data-id="${esc(m.id)}" data-v="drop">消す</button></div></li>`;
    })
    .join('');
  return `<div class="card full" id="dayMarks"><h2>今日の印 <span class="tag">${saved.length + pend.length}</span></h2>
    <p class="note">帰港後の整理です。「残す」を選んだ印だけが、次の日以降も海図と港の一覧に残ります。「今日だけ」の印と自動の印は、はじめは「消す」になっています。決めずに出港すると、まだ残していない印は消えます。</p>
    <ul class="mk-list">${rows}</ul>
    <div class="actions"><button type="button" class="btn small" data-act="markDayAll" data-v="keep">全部残す</button><button type="button" class="btn small" data-act="markDayAll" data-v="drop">全部消す</button><button type="button" class="btn primary small" data-act="markDayCommit">決める</button></div></div>`;
}

/** 印を付ける: the window that asks for a name, a kind, a memo and whether the mark is for today only — nothing is made until 保存. */
export function markConfirm(pending, { kinds = {}, cats = {}, limits = {}, keep = 'today' } = {}) {
  const k = kinds[pending.kind] || { label: '印' };
  const depth = pending.bottom != null ? `水深${Math.round(pending.bottom)}m` : '';
  const echo = pending.echo != null ? `反応${Math.round(pending.echo)}m` : '';
  const where = [pending.dist != null ? `${pending.dist >= 1000 ? `${(pending.dist / 1000).toFixed(1)}km` : `${Math.round(pending.dist)}m`}先` : '', depth, echo].filter(Boolean).join('・');
  const catOpts = Object.entries(cats).map(([c, l]) => `<option value="${c}" ${c === 'other' ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `<div class="card marks-card"><h2>印を付ける</h2><p class="note">${esc(k.label)}${where ? `（${esc(where)}）` : ''}。保存を押すまで印は付きません。</p>
    <div class="mk-form"><label>名前 <input type="text" id="markName" maxlength="${limits.name || 16}" placeholder="${esc(k.short || '印')}（空のままでも）"></label>
      <label>種類 <select id="markCat">${catOpts}</select></label>
      <label>メモ <input type="text" id="markMemo" maxlength="${limits.memo || 60}" placeholder="例：朝、底から5mに反応"></label>
      <div class="mk-keep" role="radiogroup" aria-label="残し方"><label><input type="radio" name="markKeep" value="today" ${keep === 'today' ? 'checked' : ''}> 今日だけ（帰港後に整理）</label> <label><input type="radio" name="markKeep" value="always" ${keep === 'always' ? 'checked' : ''}> ずっと残す</label></div>
      <div class="actions"><button type="button" class="btn primary small" data-act="markConfirmSave">保存</button><button type="button" class="btn small" data-act="markConfirmCancel">取り消し</button></div></div></div>`;
}

export function marksList(rows, { driftFull = false, atSea = false, editKey = null, delKey = null, kinds = {}, limits = {}, cats = {}, single = false, sort = 'new', filter = 'all', select = false, picked = [], bulkAsk = false } = {}) {
  const fmtDay = (r) => (r.source === 'voyage' ? '今日' : `${r.day}日目`);
  const catSel = (r) => `<label>種類 <select id="markCat">${Object.entries(cats).map(([k, l]) => `<option value="${k}" ${r.cat === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const form = (r) => `<div class="mk-form"><label>名前 <input type="text" id="markName" maxlength="${limits.name || 16}" value="${esc(r.name)}" placeholder="${esc(r.title)}"></label>
              ${catSel(r)}
              <label>メモ <input type="text" id="markMemo" maxlength="${limits.memo || 60}" value="${esc(r.memo)}" placeholder="例：朝、底から5mに反応"></label>
              <div class="actions"><button type="button" class="btn primary small" data-act="markSave" data-key="${esc(r.key)}">保存</button><button type="button" class="btn small" data-act="${single ? 'closeModal' : 'marks'}">${single ? 'あとで' : 'やめる'}</button></div></div>`;
  if (single) {
    // 印を打ったその場で：名前と種類を入れる（空のままでもよい）
    const r = rows.find((x) => x.key === editKey);
    if (!r) return '';
    return `<div class="card marks-card"><h2>印を付けました</h2><p class="note">${esc((kinds[r.kind] || { label: '印' }).label)}・水深${r.depth != null ? `${r.depth}m` : '—'}。名前と種類を入れておくと、あとで探しやすくなります（空のままでも残ります）。</p>${form(r)}</div>`;
  }
  const pickedSet = new Set(picked);
  const body = rows.length
    ? rows
        .map((r) => {
          const kind = kinds[r.kind] ? kinds[r.kind].label : '印';
          const depths = [r.depth != null ? `水深${r.depth}m` : '', r.echo != null ? `反応${Math.round(r.echo)}m` : ''].filter(Boolean).join('・');
          const where = atSea && r.dist != null ? `<span class="mk-dist">${r.dist >= 1000 ? `${(r.dist / 1000).toFixed(1)}km` : `${Math.round(r.dist)}m`} ${r.bearing.name}</span>` : '';
          let tail = '';
          if (editKey === r.key) tail = form(r);
          else if (delKey === r.key) {
            tail = `<div class="mk-form"><p>「${esc(r.title)}」を消します。元に戻せません。</p><div class="actions"><button type="button" class="btn warn small" data-act="markDelYes" data-key="${esc(r.key)}">消す</button><button type="button" class="btn small" data-act="marks">やめる</button></div></div>`;
          }
          const pick = select ? `<input type="checkbox" class="mk-pick" data-key="${esc(r.key)}" ${pickedSet.has(r.key) ? 'checked' : ''} aria-label="選ぶ">` : '';
          return `<li class="mk-row${r.source === 'voyage' ? ' today' : ''}" data-key="${esc(r.key)}">
            <div class="mk-main">${pick}<span class="mk-icon" title="${esc(kind)}">${KIND_ICON[r.kind] || '▲'}</span><b>${esc(r.title)}</b> <span class="tag">${esc(cats[r.cat] || 'その他')}</span> <span class="sub">${esc(kind)}・${fmtDay(r)} ${fmtClock(r.t)}${depths ? `・${depths}` : ''}</span> ${where}</div>
            ${r.memo ? `<div class="mk-memo">${esc(r.memo)}</div>` : ''}
            ${r.source === 'pending' ? `<div class="mk-acts"><span class="tag">昨日の印・まだ決めていない</span><button type="button" class="btn small" data-act="markPendKeep" data-key="${esc(r.key)}">残す</button><button type="button" class="btn small" data-act="markPendDrop" data-key="${esc(r.key)}">消す</button></div>` : select ? '' : `<div class="mk-acts">${atSea ? `<button type="button" class="btn small" data-act="markGo" data-key="${esc(r.key)}" title="この印へまっすぐ移動（移動補助）">ここへ</button>${atSea && driftFull ? `<button type="button" class="btn small" data-act="markDriftGo" data-key="${esc(r.key)}" title="この印の上を流れるように、流れの上手へ行く">流しの始点へ</button>` : ''}` : ''}<button type="button" class="btn small" data-act="markShow" data-key="${esc(r.key)}">海図で見る</button><button type="button" class="btn small" data-act="markEdit" data-key="${esc(r.key)}">編集</button><button type="button" class="btn small" data-act="markDel" data-key="${esc(r.key)}">消す</button></div>`}
            ${tail}</li>`;
        })
        .join('')
    : '<li class="note">該当する印がありません。海で M（現在地）、ソナーの画面のタップ、拡大した海図の長押しで付けられます（保存を押すまで付きません）。</li>';
  const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
  const tools = `<div class="mk-tools"><label>表示 <select id="markFilter">${opt('all', 'すべて', filter)}${opt('shown', '海図に出している種類だけ', filter)}${atSea ? opt('today', '今日の印', filter) : ''}${Object.entries(cats).map(([k, l]) => opt(k, l, filter)).join('')}</select></label>
    <label>並べ方 <select id="markSort">${opt('new', '新しい順', sort)}${opt('name', '名前', sort)}${atSea ? opt('dist', '近い順', sort) : ''}${opt('cat', '種類', sort)}</select></label>
    ${select ? `<button type="button" class="btn small warn" data-act="markBulkDel" ${pickedSet.size ? '' : 'disabled'}>選んだ印を消す（${pickedSet.size}）</button><button type="button" class="btn small" data-act="markSelect">選ぶのをやめる</button>` : '<button type="button" class="btn small" data-act="markSelect">選んで消す</button>'}</div>
    ${bulkAsk ? `<div class="mk-form"><p>選んだ${pickedSet.size}個の印を消します。元に戻せません。</p><div class="actions"><button type="button" class="btn warn small" data-act="markBulkDelYes">消す</button><button type="button" class="btn small" data-act="marks">やめる</button></div></div>` : ''}`;
  return `<div class="card marks-card"><h2>自分の印 <span class="tag">${rows.length}</span></h2>
    <p class="note">印は見たときの位置・時刻・水深の記録です（今そこに魚がいるとは限りません）。「ずっと残す」印は帰港後も残り、翌日以降の海図と港の海図にも出ます（「今日だけ」の印は帰港後に整理します）。海図の印をタップしても編集できます。${atSea ? '開いている間、海は止まっています。' : ''}</p>
    ${tools}
    <ul class="mk-list">${body}</ul>
    <div class="actions"><button type="button" class="btn" data-act="closeModal">閉じる</button></div></div>`;
}

// ---------------------------------------------------------------- 収支 (item 13)
/** Sum up ledger lines per method: days fished, sales, minutes. */
export function ledgerByMethod(lines) {
  const out = {};
  for (const l of lines) {
    for (const [m, e] of Object.entries(l.byMethod || {})) {
      const o = (out[m] = out[m] || { days: 0, sales: 0, minutes: 0, count: 0, kg: 0 });
      o.days += 1;
      o.sales += e.sales;
      o.minutes += e.minutes;
      o.count += e.count;
      o.kg += e.kg;
    }
  }
  return out;
}

/** A small bar chart of the last days' net (one series; losses go below the line). */
function netBars(lines) {
  const W = 640;
  const H = 180;
  const padL = 46;
  const padB = 22;
  const padT = 10;
  const n = lines.length;
  const vals = lines.map((l) => l.net);
  const hi = Math.max(1000, ...vals);
  const lo = Math.min(0, ...vals);
  const y = (v) => padT + ((hi - v) / (hi - lo)) * (H - padT - padB);
  const slot = (W - padL - 8) / Math.max(n, 1);
  const bw = Math.max(4, Math.min(28, slot - 4));
  // round ticks: 0, and steps of a tidy size up to the top (and down to the worst loss)
  const span = hi - lo;
  const raw = span / 3;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((st) => st >= raw) || raw;
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-6; t += step) ticks.push(t);
  const fmtTick = (t) => (Math.abs(t) >= 10000 ? `${(t / 10000).toFixed(Math.abs(t) % 10000 ? 1 : 0)}万` : `${Math.round(t).toLocaleString('ja-JP')}`);
  const grid = ticks.map((t) => `<line x1="${padL}" x2="${W - 4}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="lg-grid${t === 0 ? ' zero' : ''}"/><text x="${padL - 6}" y="${(y(t) + 4).toFixed(1)}" class="lg-axis" text-anchor="end">${fmtTick(t)}</text>`).join('');
  const bars = lines
    .map((l, i) => {
      const x = padL + i * slot + (slot - bw) / 2;
      const y0 = y(0);
      const y1 = y(l.net);
      const top = Math.min(y0, y1);
      const h = Math.max(1, Math.abs(y1 - y0));
      const r = Math.min(4, bw / 2, h);
      // rounded at the data end, square on the baseline
      const d = l.net >= 0
        ? `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y0} Z`
        : `M${x},${y0} V${top + h - r} Q${x},${top + h} ${x + r},${top + h} H${x + bw - r} Q${x + bw},${top + h} ${x + bw},${top + h - r} V${y0} Z`;
      const methods = Object.keys(l.byMethod || {}).map((m) => METHODS[m] ? METHODS[m].name : m).join('・') || '—';
      return `<g class="lg-bar${l.net < 0 ? ' loss' : ''}"><title>${l.day}日目${l.night ? '（夕方）' : ''}：純益 ${money(l.net)}（売上 ${money(l.sales)}・経費 ${money(l.costs.total)}）${esc(methods)}</title><rect x="${x - 2}" y="${padT}" width="${bw + 4}" height="${H - padT - padB}" class="lg-hit"/><path d="${d}"/>${n <= 14 ? `<text x="${x + bw / 2}" y="${H - 6}" class="lg-axis" text-anchor="middle">${l.day}</text>` : ''}</g>`;
    })
    .join('');
  return `<svg class="lg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="直近${n}日の純益">${grid}${bars}</svg>`;
}

export function ledgerScreen(app) {
  const p = app.profile;
  const lines = (p.ledger || []).slice();
  if (!lines.length) {
    return `<div class="sheet"><h1>収支</h1><div class="card"><p>まだ記録がありません。帰港すると、その日の売上・経費・純益と、漁法ごとの稼ぎがここに残ります。</p>
      <p class="note">これまでの合計：航海${p.stats.voyages}回・売上${money(p.stats.sales)}（この画面の記録は、この版から先の航海の分です）</p></div>
      <div class="actions"><button type="button" class="btn primary" data-act="toPort">港に戻る</button></div></div>`;
  }
  const last = lines.slice(-14);
  const week = lines.slice(-7);
  const sum = (arr, k) => arr.reduce((a, l) => a + l[k], 0);
  const weekNet = sum(week, 'net');
  const tiles = [
    ['直近7航海の純益', money(weekNet), `売上 ${money(sum(week, 'sales'))}・経費 ${money(week.reduce((a, l) => a + l.costs.total, 0))}`],
    ['1航海あたりの純益', money(sum(lines, 'net') / lines.length), `記録した${lines.length}航海の平均`],
    ['いまの資金', money(p.funds), `これまでの売上 ${money(p.stats.sales)}`],
  ];
  const by = ledgerByMethod(lines);
  const rows = Object.entries(by)
    .sort((a, b) => b[1].sales - a[1].sales)
    .map(([m, o]) => {
      const perHour = o.minutes ? (o.sales / o.minutes) * 60 : 0;
      return { m, o, perHour };
    });
  const maxHour = Math.max(1, ...rows.map((r) => r.perHour));
  const mrows = rows
    .map(({ m, o, perHour }) => `<tr><td>${esc(METHODS[m] ? METHODS[m].name : m)}</td><td class="num">${o.days}日</td><td class="num">${money(o.sales)}</td><td class="num">${money(o.sales / o.days)}</td>
      <td class="num lg-rate"><span class="lg-inline"><i style="width:${Math.round((perHour / maxHour) * 100)}%"></i></span>${money(perHour)}</td></tr>`)
    .join('');
  const daily = lines
    .slice()
    .reverse()
    .slice(0, 30)
    .map((l) => `<tr><td>${l.day}日目${l.night ? '<span class="tag">夕方</span>' : ''}</td><td>${esc(Object.keys(l.byMethod || {}).map((m) => (METHODS[m] ? METHODS[m].name : m)).join('・') || '—')}</td><td class="num">${money(l.sales)}</td><td class="num">${money(l.costs.fuel + (l.costs.lights || 0))}</td><td class="num">${money(l.costs.base + l.costs.crew)}</td><td class="num ${l.net < 0 ? 'neg' : ''}">${money(l.net)}</td></tr>`)
    .join('');
  const lastYear = Math.floor((p.day - 1) / YEAR_DAYS) + 1;
  const years = Array.from({ length: lastYear }, (_, i) => i + 1).filter((y) => lines.some((l) => Math.floor((l.day - 1) / YEAR_DAYS) + 1 === y));
  const yearBtns = years.length ? `<div class="actions">${years.map((y) => `<button type="button" class="btn small" data-act="yearReview" data-year="${y}">${y}年目の振り返り${y === lastYear ? '（途中まで）' : ''}</button>`).join('')}</div>` : '';
  return `<div class="sheet wide"><h1>収支</h1>${yearBtns}
  <div class="lg-tiles">${tiles.map(([k, v, sub]) => `<div class="card lg-tile"><div class="lg-k">${esc(k)}</div><div class="lg-v">${v}</div><div class="note">${esc(sub)}</div></div>`).join('')}</div>
  <div class="card full"><h2>航海ごとの純益（直近${last.length}航海）</h2>${netBars(last)}<p class="note">棒にさわる（マウスを載せる）とその日の内訳。線より下は赤字（経費が売上を上回った日）。</p></div>
  <div class="card full"><h2>漁法ごとの稼ぎ（記録した全航海）</h2><div class="table-wrap"><table class="data"><tr><th>漁法</th><th class="num">使った日</th><th class="num">売上</th><th class="num">1日あたり</th><th class="num">操業1時間あたり</th></tr>${mrows}</table></div>
    <p class="note">売上は、その漁法で獲った魚を水揚げの値段で数えたもの。泳がせのエサに使ったアジはエサ代として泳がせから、根掛かりで失くしたジグの代金はジギングから引いています。燃料などの経費は漁法に分けていません。</p></div>
  <div class="card full"><h2>航海ごと</h2><div class="table-wrap"><table class="data"><tr><th>日</th><th>漁法</th><th class="num">売上</th><th class="num">燃料</th><th class="num">出漁費・日当</th><th class="num">純益</th></tr>${daily}</table></div></div>
  <div class="actions"><button type="button" class="btn primary" data-act="toPort">港に戻る</button><button type="button" class="btn" data-act="log">操業日誌</button></div></div>`;
}
