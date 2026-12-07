// App controller: boot, screens, input, main loop.
import { TIME, BOATS, PORT, EQUIPMENT, METHODS, SIM, SPECIES, CREW, GUIDES, ECONOMY, TRIAL } from '../core/data.js';
import { createProfile, markDeparture, resolveInterruptedVoyage, restDay, profileAtDay } from '../core/profile.js';
import { settleVoyage, purchaseEquipment, purchasePreview, equipFromStorage, unmountToStorage, sellStored, buyBoat, planBoatPurchase, purchaseExtraLine } from '../core/economy.js';
import { loadSave, writeSave, exportSave, checkImport, memoryStorage, KEYS } from '../core/save.js';
import {
  createVoyage, advanceVoyage, isOperating, isTrolling, setHelm, setMethod, startOperation, stopOperation, redrift, returnToPort, returnEstimate,
  nearPort, boatSpot, summarizeVoyage, canStartOperation, addRoutePoint, clearRoute, trollRouteFrom,
  isLonglining, lineInWater, haulLongline, lineRouteFrom, runRoute, addMarkAt, cycleSonarRange, sonarCmd, baitInHold, editVoyageMark, removeVoyageMark, routeTo, liveBaitSteps, soakingLines, lineNo, setTanaPref, TANA_RANGE,
} from '../core/voyage.js';
import { sonarToWorld } from '../core/sonar.js';
import { surfaceCues } from '../core/surface.js';
import { loadGuide, saveGuide, guideView, guideNow } from './guide.js';
import { createSound, loadSoundLevel, saveSoundLevel, nextSoundLevel, SOUND_LEVELS } from './sound.js';
import { longlineLabel, baitLeft, buoys } from '../core/longline.js';
import { acquireBriefing, buildCandidates, planSummary } from '../core/knowledge.js';
import { reportLine, peerName } from '../core/reports.js';
import { trollLineLabel } from '../core/troll.js';
import { linePhaseLabel, recentPace } from '../core/fishing.js';
import { boatModel } from '../core/voyage.js';
import { packText } from '../core/pack.js';
import { presetFor, loadLayout, saveLayout, loadBoat, defaultLayout, fillLayout, unfillLayout, boxesOf, overlapsOf, packLayout, MIN_SIZE, resetLayouts, loadPhoneLayout, savePhoneLayout, resetPhoneLayout, defaultPhoneLayout, swapInto, clampShare } from './layout.js';
import { predictDrift, driftStartFor, driftVelocity, driftOffTide } from '../core/boat.js';
import { DRIFT_AID } from '../core/data.js';
import { difficultyOf } from '../core/market.js';
import { fmtClock, fmtClockNight, compass8, areaNameAt, currentAt, makeDayConditions, forecastOf, visibilityAt, depthAt } from '../core/sea.js';
import { levelFromXp } from '../core/progress.js';
import { calendarOf, dayTimes, configureCalendar, calendarDays, SEASON_DAYS, YEAR_DAYS } from '../core/calendar.js';
import { schoolCenter, tidePhase } from '../core/world.js';
import { buildStaticMap, drawChart, drawBriefingChart, drawReviewChart, chartToWorld, worldToChart, chartViewOf, chartStats, chartClusterAt, chartLayoutChanged, chartClustersOf, bathyCanvas, setChartContour, CHART_SPANS, SMALL_SPANS } from './chart.js';
import { drawSideView } from './sideView.js';
import { dayReview, opReviews } from '../core/dayreview.js';
import { saveMarkFromReview, markList, editSavedMark, removeSavedMark, removeSavedMarks, sortMarks, resolveDayMarks, savedToday, MARK_KINDS, MARK_LIMITS, MARK_CATS } from '../core/marks.js';
import { drawSonar, sonarTap } from './sonarView.js';
import { cellsFromBathy } from '../core/bathy.js';
import { createSounderView } from './sounderView.js';
import { loadSounderSet, saveSounderSet, sounderCommand } from './sounderLogic.js';
import { demoObservation } from './sounderDemo.js';
import { manualHtml, chapterFor } from './manual.js';
import { sellPrice } from '../core/market.js';
import { ordersOffered, acceptOrder, dropOrder } from '../core/orders.js';
import { reviewDue, markReviewed } from '../core/review.js';
import { ECHO_EXAMPLES, exampleObservation } from './echoExamples.js';
import * as S from './screens.js';
import { PLAYTEST_SAVE } from './playtestSave.js';
import { setCanvasDprCap } from './canvasDpr.js';
import { snapshotVoyageRaw, restoreVoyage } from '../core/voyageSnapshot.js';

const params = new URLSearchParams(location.search);
const DEV = params.get('dev') === '1';
chartStats.noCache = params.get('chartcache') === '0';
chartStats.noDev = params.get('chartdev') === '0';
// set by tools/build-artifact.mjs when the game is published as a claude.ai page
const BUILD = window.__RYOSHI_BUILD__ || { hosted: false };
const $ = (id) => document.getElementById(id);

const FULLMAP_KEY = 'ryoshi-game:pref:fullmap';
function loadFullMapPref() {
  try {
    return globalThis.localStorage.getItem(FULLMAP_KEY) === '1';
  } catch {
    return false;
  }
}
/** The close-up chart's contour step follows the sounder on the boat: a plotter sounder (ES-2 and above) has a 5 m chart. */
function setContourFor(sounderSpec) {
  setChartContour((sounderSpec && sounderSpec.chartStep) || 10);
}
/** How the own depth map is drawn for the sounder on a boat: 'map' (lines joined into a surface) or 'points' (the track's depths only). */
function depthMapMode(sounderSpec) {
  return sounderSpec && sounderSpec.mapping ? 'map' : 'points';
}
/** 港の海図を描く（表示の切り替えでは、ページ全体を描き直さずこれだけ呼ぶ）。 */
function paintBriefChart() {
  const c = $('portChart');
  const helm = app.profile.boat.slots.helm_sounder;
  setContourFor(helm ? EQUIPMENT[helm.itemId].sounder : null);
  if (c) drawBriefingChart(c, staticMap, { candidates: app.candidates, reports: chartReports(app.profile.knowledge.reports, app.profile.day + 1), boatModel: app.profile.boat.model, bathy: bathyCanvas(ownCells(), null, { all: true, mode: depthMapMode((app.profile.boat.slots.helm_sounder ? EQUIPMENT[app.profile.boat.slots.helm_sounder.itemId] : {}).sounder) }), marks: app.profile.marks, selected: app.markSel, fullMap: app.fullMap, view: app.briefView });
}

function toggleFullMap() {
  app.fullMap = !app.fullMap;
  try {
    globalThis.localStorage.setItem(FULLMAP_KEY, app.fullMap ? '1' : '0');
  } catch {
    // not remembered; still works for this session
  }
  chartAt = 0;
  toast(app.fullMap ? '全域の水深図：オン（海全体の水深を表示）' : '全域の水深図：オフ');
}

// ---------------------------------------------------------------- storage
let storageUnavailable = false;
/** The day the port is getting ready for (the next voyage's day). */
function portDay() {
  return app.profile ? app.profile.day + 1 : 1;
}
function portHours() {
  return dayTimes(portDay());
}

function pickStorage() {
  try {
    const s = window.localStorage;
    const k = 'ryoshi-game:probe';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    storageUnavailable = true;
    return memoryStorage();
  }
}
const store = pickStorage();

// the sounder's knobs (PLAN_R16B 段2): kept in this browser, never in a save; they change the picture only
const SOUNDER_SET_KEY = 'ryoshi-game:sounderSet';
function readSounderSet() {
  try {
    return loadSounderSet(globalThis.localStorage.getItem(SOUNDER_SET_KEY));
  } catch {
    return loadSounderSet(null);
  }
}

const app = {
  sounderSet: readSounderSet(),
  profile: null,
  revision: 0,
  saveStatus: null,
  screen: 'loading',
  voyage: null,
  summary: null,
  receipt: null,
  settling: false,
  notice: '',
  loadResult: null,
  speedIdx: TIME.DEFAULT_MULT_IDX, // ×2 is the standard pace (×1 real, ×4 fast)
  paused: false,
  sounderOpen: true,
  chartBig: false,
  briefView: 'home', // 港の海図の表示: 'home' 港前 / 'bay' 湾内 / 'coast' 岸沿い（保存しない）
  fullMap: loadFullMapPref(), // 試遊用: draw the true depth of the whole sea on the chart (display only)
  tanaPick: false, // 棚の「反応」: the next tap on the sounder picks the layer
  smallSpanIdx: 2, // zoom of the small chart: SMALL_SPANS[i]
  chartSpanIdx: 2, // zoom of the enlarged chart: CHART_SPANS[i] (0 = the whole sea; it opens at 6 km round the boat)
  carry: 0,
  seenMsg: 0,
  seenEvent: 0,
  lastFeed: '',
  hosted: !!BUILD.hosted,
  hireCrew: false, // today's choice at port (a deckhand for one voyage)
  nightTrip: false, // today's choice at port: leave in the evening for イカ釣り (lamp fitted)
  markSel: null, // the mark picked in the list ('s:M3' saved / 'v:5' today's), ringed on the charts
};

function commit(profile, reason) {
  app.profile = profile;
  configureCalendar(profile.seasonDays || 15); // 季節の長さ: new game, 試遊用セーブ, back to the own save, imports all pass here
  const r = writeSave(store, profile, app.revision);
  if (r.ok) {
    app.revision = r.revision;
    app.saveStatus = { ok: true, at: r.savedAt, reason };
  } else app.saveStatus = { ok: false, error: r.error, reason };
  if (storageUnavailable && r.ok) app.saveStatus = { ok: false, error: 'このブラウザでは保存領域が使えないため、ページを閉じると消えます', reason };
  return r;
}

// ---------------------------------------------------------------- 景色（2.5D）
let scene = null;
async function initScene() {
  try {
    const mod = await import('./scene2d.js');
    scene = mod.createScene($('viewSea'));
    window.addEventListener('resize', () => scene && scene.resize());
  } catch (e) {
    console.error(e);
    toast('景色の表示を初期化できませんでした（海図と魚探で遊べます）');
  }
}

// ---------------------------------------------------------------- screens
let shownScreen = null; // the screen last drawn (to keep its scroll position when it is drawn again)
/** 答え合わせの地図: drawn after the receipt is on screen (a canvas has no size before that). */
function paintReviewChart() {
  const c = $('reviewChart');
  if (!c || !app.dayReview) return;
  drawReviewChart(c, staticMap, app.dayReview, (app.receiptLogs || []).map((l) => ({ x: l.start.x, y: l.start.y })));
}

function show(screen) {
  if (screen === 'port' && shownScreen !== 'port') app.portTab = 'today'; // coming to the port opens on 「今日の漁」
  if (screen !== 'sea') app.driftStart = null;
  app.screen = screen;
  const el = $('screen');
  const hud = $('hud');
  hud.hidden = screen !== 'sea';
  if (screen === 'sea') {
    el.hidden = true;
    el.innerHTML = '';
    shownScreen = 'sea';
    updateHudStatic();
    return;
  }
  el.hidden = false;
  app.inPlaytest = readKey(KEYS.beforePlaytest) != null;
  if (screen === 'port' || screen === 'log') preparePort();
  let html = '';
  switch (screen) {
    case 'title':
      html = S.titleScreen({ fullMap: app.fullMap, storageNote: storageUnavailable ? 'このブラウザでは保存領域が使えません。遊べますが、ページを閉じると進行は消えます。' : '' });
      break;
    case 'saveProblem':
      html = S.saveProblemScreen(app.loadResult);
      break;
    case 'port':
      html = S.portScreen(app);
      break;
    case 'receipt':
      html = S.receiptScreen(app);
      break;
    case 'equip':
      html = S.equipScreen(app);
      break;
    case 'market':
      html = S.marketScreen(app);
      break;
    case 'log':
      html = S.logScreen(app);
      break;
    case 'ledger':
      html = S.ledgerScreen(app);
      break;
    case 'zukan':
      html = S.zukanScreen(app);
      break;
    case 'save':
      html = S.saveScreen(app);
      break;
    default:
      html = '';
  }
  // a screen drawn again after a button (buying, moving an item…) stays where it was scrolled; a different screen starts at the top
  const keepScroll = shownScreen === screen ? el.scrollTop : 0;
  el.innerHTML = html;
  el.scrollTop = keepScroll;
  shownScreen = screen;
  if (screen === 'port') {
    paintBriefChart();
  }
  if (screen === 'receipt') paintReviewChart();
  if (screen === 'equip') drawSounderDemos(el);
  // 1年の振り返り: on the first morning of a new year, once
  if (screen === 'port' && app.profile && !app.profile.activeVoyage) {
    const due = reviewDue(app.profile, app.profile.day + 1);
    if (due) {
      commit(markReviewed(app.profile, due), '1年の振り返りを見た');
      modal(S.yearReviewHtml(app.profile, due));
    }
  }
  if (screen === 'save') {
    const f = $('importFile');
    if (f) f.addEventListener('change', onImportFile);
  }
}

/** The same example water seen through each sounder (equipment screen). */
function drawSounderDemos(root) {
  for (const c of root.querySelectorAll('canvas[data-sdemo]')) {
    const spec = EQUIPMENT[c.dataset.sdemo].sounder;
    createSounderView(c).draw(demoObservation(spec), { readout: !!spec.readout, fit: true, freqLabel: spec.freq && spec.freq.main });
  }
}

function modal(html) {
  const m = $('modal');
  if (!html) {
    m.hidden = true;
    m.innerHTML = '';
    return;
  }
  // a window drawn again while it is open (a list after a delete, a form) keeps its scroll position
  const was = !m.hidden ? [...m.querySelectorAll('.card, .mk-list, .manual-body')].map((e) => e.scrollTop) : null;
  m.innerHTML = html;
  m.hidden = false;
  if (was) [...m.querySelectorAll('.card, .mk-list, .manual-body')].forEach((e, i) => { if (was[i]) e.scrollTop = was[i]; });
}

let toastTimer = null;
function toast(text, ms = 2600) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/**
 * 無線の窓に残すもの（R9 段5）: the peers' radio, what the lookout saw, hints, warnings, a good echo and a big fish, and the
 * departure line with today's aim. The confirmations the boat gives back ('航路の終点に着きました'…) are short notices instead.
 */
function isRadioMessage(m) {
  return m.level !== 'info' || /^(いい反応|大物|出港しました)/.test(m.text);
}

/**
 * The morning in port: hear the peers (once per day, saved), read the forecast
 * and build today's candidates from what the player now knows.
 */
function preparePort() {
  const p = app.profile;
  if (!p) return;
  const d = p.day + 1;
  if (!p.activeVoyage && p.knowledge.briefedDay < d) commit(acquireBriefing(p, d), '港で仲間の話を聞いた');
  app.forecast = forecastOf(makeDayConditions(app.profile.worldSeed, d));
  app.candidates = buildCandidates({ knowledge: app.profile.knowledge, logs: app.profile.logs, today: d, forecast: app.forecast, profile: app.profile });
}

/** Peers' observations to mark on a chart (recent ones), labelled with who and when. */
function chartReports(reports, today) {
  return reports
    .filter((r) => r.spot && r.kind !== 'rule' && !r.relayedFrom && r.obsDay >= today - 1)
    .map((r) => {
      const l = reportLine(r, today);
      return { r, label: `${peerName(r.speaker).replace('さん', '')} ${l.when.replace(/の.*$/, '')}` };
    });
}

// ---------------------------------------------------------------- actions
function newGame(difficulty = 'normal', seasonDays = 15) {
  const seed = DEV && params.get('seed') ? Number(params.get('seed')) : undefined;
  const p = createProfile({ worldSeed: seed, difficulty, seasonDays });
  app.revision = 0;
  commit(p, '新規作成');
  app.notice = '';
  show('port');
}

function depart(planKey = null) {
  if (app.profile.activeVoyage) return;
  let plan = null;
  if (planKey) {
    const c = (app.candidates || []).find((x) => x.key === planKey);
    if (c) plan = { ...planSummary(c, app.profile.day + 1), methodId: c.methodId };
  }
  const crew = app.hireCrew && app.profile.funds >= CREW.wage ? 1 : 0;
  const hasLamp = Object.values(app.profile.boat.slots).some((x) => x && EQUIPMENT[x.itemId].type === 'lights');
  const night = hasLamp && (app.nightTrip || (plan && plan.methodId === 'ika')) ? 1 : 0;
  const p = markDeparture(app.profile, new Date().toISOString(), plan, { crew, night });
  app.nightTrip = false;
  const r = commit(p, '出港を記録');
  if (!r.ok) toast('出港の記録を保存できませんでした（このまま出港します）');
  let scenario = null;
  if (DEV && params.get('scenario') === 'near') scenario = nearScenario();
  enterSea(createVoyage(app.profile, { scenario }));
  saveVoyageNow();
}

/** The player's own measured depths (from the profile), decoded once per change. */
let ownCellsCache = { tiles: null, cells: {} };
function ownCells() {
  const b = app.profile && app.profile.bathy;
  if (b && b.tiles !== ownCellsCache.tiles) ownCellsCache = { tiles: b.tiles, cells: cellsFromBathy(b) };
  return ownCellsCache.cells;
}

/** Put a voyage (new or resumed) on screen. */
function enterSea(v) {
  app.voyage = v;
  setContourFor(v.equip.sounder);
  app.guideNewcomer = !(app.profile && app.profile.logs.length); // the voyage guide is for the first voyages
  app.guideNote = null;
  $('msgs').dataset.last = '';
  app.carry = 0;
  app.seenMsg = 0;
  app.seenEvent = v.eventSeq - 1;
  app.notice = '';
  app.paused = false;
  app.lastFeed = '';
  app.feedAt = 0;
  app.seaRealS = 0; // real seconds spent at sea, unpaused (PLAN_R19 段1: to check the ~20 min day)
  app.seaFromT = v.world.time;
  show('sea');
  snapCamera = true;
}

// ---------------------------------------------------------------- saving at sea
let lastVoyageSave = 0;
/** Keep the voyage in progress in storage, so closing the page at sea loses nothing. */
function saveVoyageNow() {
  const v = app.voyage;
  if (!v || v.phase !== 'sea' || storageUnavailable) return;
  try {
    const raw = snapshotVoyageRaw(v);
    try {
      store.setItem(KEYS.voyage, raw);
    } catch {
      store.setItem(KEYS.voyage, packText(raw)); // (no room: the same snapshot, packed)
    }
    lastVoyageSave = performance.now();
  } catch {
    /* storage full or blocked: the voyage simply is not resumable */
  }
}
function clearVoyageSave() {
  try {
    store.removeItem(KEYS.voyage);
  } catch {
    /* ignore */
  }
}
window.addEventListener('pagehide', saveVoyageNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveVoyageNow();
});

/** Dev-only scenario: one dense school close to the port for quick checks. */
function nearScenario() {
  return { schools: [{ id: 'DEV1', a: { x: 1500, y: 900 }, counts: { s: 80, m: 260, l: 80 }, sigmaH: 30, sigmaZ: 3, orbitR: 0 }] };
}

/**
 * Docked: land and sell everything, pay the trip cost, gain XP and save — all
 * at once, so closing the page after arriving can't lose the catch.
 */
function arriveAndSettle() {
  if (app.settling) return;
  app.settling = true;
  app.markDecide = null; // (the marks of this voyage have not been sorted yet)
  app.markDecided = false;
  app.seaPlay = { realMin: Math.round((app.seaRealS || 0) / 60), fromT: app.seaFromT != null ? app.seaFromT : null, toT: app.voyage.world.time };
  app.summary = summarizeVoyage(app.voyage);
  const res = settleVoyage(app.profile, app.summary);
  if (!res.ok) {
    app.notice = `精算できませんでした：${res.reason}`;
    app.voyage = null;
    app.settling = false;
    show('port');
    return;
  }
  const w = commit(res.profile, '水揚げ・精算');
  if (w.ok) clearVoyageSave(); // landed and saved: the voyage in progress is no longer needed
  app.receipt = res.receipt;
  // 今日の海の答え合わせ: the day's sea read back (a pure function of seed and day; never touches the profile)
  app.reviewSaved = [];
  try {
    app.dayReview = dayReview(app.profile.worldSeed, app.summary.day, { opSpots: app.summary.logs.map((l) => ({ x: l.start.x, y: l.start.y })) });
  } catch {
    app.dayReview = null;
  }
  // 操業ごとの答え合わせ（PLAN_R15 段2）: each operation read back on its own, after the day
  try {
    app.opReviews = opReviews(app.profile.worldSeed, app.summary.day, app.summary.logs, { hours: app.summary.night ? dayTimes(app.summary.day).night : null });
  } catch {
    app.opReviews = [];
  }
  app.receiptHold = app.summary.hold;
  app.receiptLogs = app.summary.logs;
  app.voyage = null;
  app.settling = false;
  show('receipt');
}

function buy(itemId, slotId) {
  const pv = purchasePreview(app.profile, itemId, slotId);
  if (!pv.ok) {
    toast(pv.reason);
    return;
  }
  modal(`<div class="card"><h2>購入の確認</h2><p><b>${S.esc(pv.item.name)}</b> を購入して「${S.esc(pv.slot.label)}」に取り付けます。</p>${S.guideHtml(itemId, true)}
  <dl class="kv"><dt>支払総額</dt><dd>${pv.price.toLocaleString()}G</dd><dt>購入後の資金</dt><dd>${pv.fundsAfter.toLocaleString()}G</dd><dt>外す装備</dt><dd>${S.esc(pv.removed ? pv.removed.name : 'なし')} → 倉庫</dd></dl>
  <div class="actions"><button type="button" class="btn primary" data-act="buyConfirm" data-item="${S.esc(itemId)}" data-slot="${S.esc(slotId)}">購入する</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

function buyConfirm(itemId, slotId) {
  modal(null);
  const res = purchaseEquipment(app.profile, itemId, slotId);
  if (!res.ok) {
    toast(res.reason);
    return;
  }
  commit(res.profile, '装備の購入');
  show('equip');
  const g = GUIDES[itemId];
  modal(`<div class="card"><h2>${S.esc(EQUIPMENT[itemId].name)} を取り付けました</h2>
  ${g ? `<h3>次の航海での見どころ</h3><ul>${[...(g.inPlay || []), ...(g.changes || [])].map((x) => `<li>${S.esc(x)}</li>`).join('')}</ul>${g.note ? `<p class="note">${S.esc(g.note)}</p>` : ''}` : ''}
  <div class="actions"><button type="button" class="btn primary" data-act="closeModal">閉じる</button></div></div>`);
}

function unmount(slotId) {
  const res = unmountToStorage(app.profile, slotId);
  if (!res.ok) {
    toast(res.reason);
    return;
  }
  commit(res.profile, '装備を倉庫へ');
  show('equip');
}

function sell(uid) {
  const inst = app.profile.storage.find((x) => x.uid === uid);
  if (!inst) return;
  const it = EQUIPMENT[inst.itemId];
  const value = sellPrice(app.profile, it);
  modal(`<div class="card"><h2>倉庫の装備を売る</h2><p><b>${S.esc(it.name)}</b> を売ります。売ると倉庫から消えます。</p>
  <dl class="kv"><dt>受け取る金額</dt><dd>${value.toLocaleString()}G</dd><dt>売った後の資金</dt><dd>${(app.profile.funds + value).toLocaleString()}G</dd></dl>
  <div class="actions"><button type="button" class="btn warn" data-act="sellConfirm" data-uid="${S.esc(uid)}">売る</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

function sellConfirm(uid) {
  modal(null);
  const res = sellStored(app.profile, uid);
  if (!res.ok) {
    toast(res.reason);
    return;
  }
  commit(res.profile, '装備の売却');
  toast(`${EQUIPMENT[res.receipt.itemId].name} を ${res.receipt.value.toLocaleString()}G で売りました`);
  show('equip');
}

function boatQuote(offerId) {
  const plan = planBoatPurchase(app.profile, offerId);
  if (!plan.offer) {
    toast(plan.reason);
    return;
  }
  modal(S.boatQuoteModal(app.profile, offerId));
}

function buyBoatConfirm(offerId) {
  modal(null);
  const res = buyBoat(app.profile, offerId);
  if (!res.ok) {
    toast(res.reason);
    return;
  }
  const r = commit(res.profile, '船の買い替え');
  const m = BOATS[res.receipt.model];
  const stored = res.receipt.moves.filter((mv) => !mv.to).map((mv) => EQUIPMENT[mv.itemId].name);
  show('port');
  modal(`<div class="card"><h2>${S.esc(m.name)}に買い替えました</h2>
  <dl class="kv"><dt>支払総額</dt><dd>${res.receipt.payable.toLocaleString()}G（本体 ${res.receipt.price.toLocaleString()}G − 下取り ${res.receipt.tradeIn.toLocaleString()}G）</dd><dt>資金</dt><dd>${res.receipt.fundsBefore.toLocaleString()}G → <b>${res.receipt.fundsAfter.toLocaleString()}G</b></dd>
  <dt>倉庫へ</dt><dd>${S.esc(stored.length ? stored.join('、') : 'なし')}</dd><dt>保存</dt><dd>${r.ok ? '保存しました' : `保存に失敗しました（${S.esc(r.error || '')}）`}</dd></dl>
  <p class="note">次の航海からこの船で出ます。装備は「装備」画面で確認・付け替えできます。</p>
  <div class="actions"><button type="button" class="btn primary" data-act="closeModal">閉じる</button><button type="button" class="btn" data-act="equip">装備を見る</button></div></div>`);
}

function equipStored(uid, slotId) {
  const res = equipFromStorage(app.profile, uid, slotId);
  if (!res.ok) {
    toast(res.reason);
    return;
  }
  commit(res.profile, '装備の付け替え');
  show('equip');
}

/**
 * Save a text file. The published page cannot download files, so that build
 * (esbuild --define:globalThis.RYOSHI_HOSTED=true) compiles this to copyText only.
 */
function download(name, text) {
  if (globalThis.RYOSHI_HOSTED) {
    copyText(text);
    return;
  }
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

function exportCurrent() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  download(`ryoshi-save-${stamp}-day${app.profile.day}.json`, exportSave(app.profile, app.revision));
  toast('セーブを書き出しました');
}

let pendingImport = null;
let pendingImportOldSea = false;
const NEW_SEA_NOTE = '海図が新しくなりました。前の自分の水深図は保存してありますが、新しい海とは合わないので表示しません。印と日誌はそのままです。';

/** Copy the save as text (downloads are not available on the hosted page). */
/** Put text on the clipboard and show it selectable, so it can be kept even if the clipboard is refused. */
async function copyText(text) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    ok = false;
  }
  modal(`<div class="card"><h2>セーブの文字列</h2><p class="note">${ok ? 'コピーしました。' : 'コピーできなかったので、下の文字列を選択してコピーしてください。'}メモアプリなどに貼り付けて保管し、読み込むときは「セーブ管理」の貼り付け欄に戻します。</p>
  <textarea class="paste" id="copyArea" readonly></textarea>
  <div class="actions"><button type="button" class="btn primary" data-act="closeModal">閉じる</button></div></div>`);
  const area = $('copyArea');
  area.value = text;
  if (!ok) {
    area.focus();
    area.select();
  }
  toast(ok ? 'セーブをコピーしました' : '文字列を選択してコピーしてください');
}

function copySave() {
  copyText(exportSave(app.profile, app.revision));
}

function importText(text) {
  const res = checkImport(String(text || '').trim());
  const out = $('importResult');
  if (!res.ok) {
    if (out) out.textContent = `読み込めません：${res.error}`;
    return;
  }
  pendingImport = res.profile;
  pendingImportOldSea = res.migratedFrom != null && res.migratedFrom < 13;
  const p = res.profile;
  modal(`<div class="card"><h2>セーブの読み込み</h2><p>次の内容で現在の進行を置き換えます。現在のセーブはバックアップに残ります。</p>
  <dl class="kv"><dt>日数</dt><dd>${p.day}日目まで</dd><dt>資金</dt><dd>${p.funds.toLocaleString()}G</dd><dt>一本釣り</dt><dd>Lv ${levelFromXp(p.methods.handline.xp)}</dd><dt>操業記録</dt><dd>${p.logs.length}件</dd></dl>
  <div class="actions"><button type="button" class="btn primary" data-act="importConfirm">読み込む</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

function onImportFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => importText(reader.result);
  reader.readAsText(file);
}

function importConfirm() {
  modal(null);
  if (!pendingImport) return;
  let p = pendingImport;
  pendingImport = null;
  const r = resolveInterruptedVoyage(p);
  p = r.profile;
  commit(p, 'ファイルから読み込み');
  app.notice = (r.interrupted ? `読み込んだセーブには${r.interrupted.day}日目の航海中の記録がありました。海上の途中経過はこのブラウザの中にしかないため、この航海は中断扱いにしました。` : 'セーブを読み込みました。') + (pendingImportOldSea ? ` ${NEW_SEA_NOTE}` : '');
  show('port');
}

/** Open the manual at a chapter; its sounder pictures are drawn with the game's own sounder. */
function openManual(chapter) {
  app.manualChapter = chapter;
  modal(manualHtml(chapter));
  const spec = EQUIPMENT.sounder_es2.sounder;
  requestAnimationFrame(() => {
    for (const c of document.querySelectorAll('#modal canvas.echo-ex')) {
      const ex = ECHO_EXAMPLES.find((e) => e.id === c.dataset.echo);
      if (ex) createSounderView(c).draw(exampleObservation(ex, spec), { readout: true, fit: true, freqLabel: spec.freq && spec.freq.main });
    }
    const body = document.querySelector('#modal .manual-body');
    if (body) body.scrollTop = 0;
  });
}

// ---------------------------------------------------------------- sea commands
function cmd(name, arg = null) {
  const v = app.voyage;
  if (!v || app.screen !== 'sea') return;
  let r = { ok: true };
  switch (name) {
    case 'op':
      if (isOperating(v)) r = stopOperation(v, 'player');
      else if (v.method === 'longline' && canStartOperation(v).haul) haulAsk('haul');
      else r = startOperation(v);
      break;
    case 'redrift':
      r = redrift(v);
      break;
    case 'port':
      askReturn();
      break;
    case 'returnRun':
    case 'returnDirect':
      returnChoose(name === 'returnDirect');
      break;
    case 'mark':
      openMarkConfirm({ ...boatSpot(v), kind: 'manual' });
      break;
    case 'throttleUp':
      r = setHelm(v, { throttle: v.boat.throttle + 1 });
      break;
    case 'throttleDown':
      r = setHelm(v, { throttle: v.boat.throttle - 1 });
      break;
    case 'throttleSet':
      r = setHelm(v, { throttle: arg });
      closeThrottleMenu();
      break;
    case 'method': {
      const avail = availableMethods(v);
      const next = avail[(avail.indexOf(v.method) + 1) % avail.length];
      r = setMethod(v, next);
      const tip = { ika: v.world.time < 17.5 * 3600 ? '（暗くなるほど集魚灯が効く。沖の深い所で停船してSpace）' : '（沖の深い所で停船してSpace。集魚灯でイカを寄せる）', oyogase: `（魚倉の活きアジ${baitInHold(v, 'aji')}尾。根・瀬の周りやベイトの反応の下で停船してSpace）`, negyo: '（根・漁礁の真上か少し流れの上手で停船してSpace。風が強い日は「流れ」の向きで。外れたら R で流し直し）', jigging: '（ベイトや青物の反応の上、根の周りで停船してSpace。底からしゃくり上げる）', troll: '（海図 C をクリックして航路、Spaceで開始）', longline: lineInWater(v) ? '（Spaceで揚げ縄）' : '（今の向きか海図 C で張る向きを決めて、Spaceで投縄）' };
      if (r.ok) toast(`漁法：${METHODS[v.method].name}${tip[v.method] || ''}`);
      break;
    }
    case 'haul':
      haulAsk('haul');
      break;
    case 'route':
      r = runRoute(v);
      break;
    case 'clearRoute':
      r = clearRoute(v);
      if (r.ok) toast('航路を消しました');
      break;
    default:
      break;
  }
  if (r && !r.ok && r.reason) toast(r.reason);
  updateHudStatic();
}

/**
 * 揚げ縄 is asked once before it starts (it cannot be stopped midway, and an
 * accidental press would end the soak). The sea is paused while the question
 * is open; Space cannot answer it — only a tap / click on the button.
 */
// ---------------------------------------------------------------- 流され方の手助け (R9 段4)
/** 'full' | 'line' | 'chip': how much of the drift the difficulty shows (from the profile; old saves count as ふつう). */
function driftAidLevel() {
  const d = app.profile ? difficultyOf(app.profile) : null;
  return (d && d.driftAid) || 'line';
}

/** The drift of the boat with its engine stopped, now: {dir (compass word), kt, off (° from the tide's direction)}. */
/** The predicted drift line for the chart (ふつう・やさしい). Pure: tide, wind and hull only. */
function driftLinePts(v) {
  if (driftAidLevel() === 'chip' || v.phase !== 'sea') return null;
  return predictDrift(boatModel(v), v.world.cond, v.world.time, v.boat.x, v.boat.y, DRIFT_AID.lineS, 10);
}

function driftNow(v) {
  const m = boatModel(v);
  const d = driftVelocity(m, v.world.cond, v.world.time, v.boat.x, v.boat.y);
  const sp = Math.hypot(d.x, d.y);
  return { dir: sp > 0.03 ? compass8(d.x, d.y) : '—', kt: sp * 1.944, off: driftOffTide(m, v.world.cond, v.world.time, v.boat.x, v.boat.y), still: sp <= 0.03 };
}

// ---------------------------------------------------------------- the player's marks
function marksModal(opts = {}) {
  if (!app.profile) return;
  const atSea = app.screen === 'sea' && !!app.voyage;
  const mv = app.markView || (app.markView = { sort: 'new', filter: 'all', select: false, picked: [] });
  const rows = markList(app.profile, atSea ? app.voyage : null);
  const shown = opts.single ? rows : sortMarks(rows, { ...mv, layers: app.chartLayers });
  modal(S.marksList(shown, { driftFull: atSea && driftAidLevel() === 'full', atSea, kinds: MARK_KINDS, limits: MARK_LIMITS, cats: MARK_CATS, sort: mv.sort, filter: mv.filter, select: mv.select, picked: mv.picked, ...opts }));
  if (opts.editKey && $('markName')) $('markName').focus();
}

// ---- 海図に出す印の種類（表示）: kept in this browser
const LAYERS_KEY = 'ryoshi-game:chartLayers';
const LAYER_IDS = [...Object.keys(MARK_CATS), 'today', 'auto', 'peers'];
function loadLayers() {
  const out = Object.fromEntries(LAYER_IDS.map((k) => [k, true]));
  try {
    const o = JSON.parse(window.localStorage.getItem(LAYERS_KEY) || '{}');
    for (const k of LAYER_IDS) if (o[k] === false) out[k] = false;
  } catch {
    /* all shown */
  }
  return out;
}
function saveLayers() {
  try {
    window.localStorage.setItem(LAYERS_KEY, JSON.stringify(app.chartLayers));
  } catch {
    /* not kept */
  }
}
app.chartLayers = loadLayers();
function chartLayersModal() {
  modal(S.chartLayersCard(app.chartLayers, MARK_CATS));
}

// ---- 印を付ける: nothing is made until the player saves it in the window (a stray touch makes no mark)
const MARK_KEEP_KEY = 'ryoshi-game:markKeep';
function loadMarkKeep() {
  try {
    return window.localStorage.getItem(MARK_KEEP_KEY) === 'always' ? 'always' : 'today';
  } catch {
    return 'today';
  }
}
let pendingMark = null;
let pendingMarkAt = 0;
/** Ask about a mark at (x, y): `p` = {x, y, kind, echo, bottom}. The sea stands still while the window is open. */
function openMarkConfirm(p) {
  const v = app.voyage;
  if (!v || app.screen !== 'sea' || !p) return;
  // (a long press on the chart can come as two events — the press timer and the context menu: one window only)
  if (p.kind === 'chart') {
    if (performance.now() - pendingMarkAt < 800) return;
    pendingMarkAt = performance.now();
  }
  pendingMark = { ...p, dist: Math.hypot(p.x - v.boat.x, p.y - v.boat.y) };
  modal(S.markConfirm(pendingMark, { kinds: MARK_KINDS, cats: MARK_CATS, limits: MARK_LIMITS, keep: loadMarkKeep() }));
  if ($('markName')) $('markName').focus({ preventScroll: true });
}
function markConfirmSave() {
  const v = app.voyage;
  const p = pendingMark;
  pendingMark = null;
  // (read the window before it is closed)
  const keepEl = document.querySelector('input[name=markKeep]:checked');
  const keep = keepEl && keepEl.value === 'always' ? 'always' : 'today';
  const val = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');
  const fields = { name: val('markName'), memo: val('markMemo'), cat: val('markCat') || 'other' };
  modal(null);
  if (!v || !p) return;
  try {
    window.localStorage.setItem(MARK_KEEP_KEY, keep);
  } catch {
    /* not kept */
  }
  const m = addMarkAt(v, p.x, p.y, p.kind, { echo: p.echo, bottom: p.bottom, ...fields, keep });
  app.markSel = `v:${m.id}`;
  toast(keep === 'always' ? '印を保存しました（ずっと残す）' : '印を保存しました（今日だけ・帰港後に整理）');
  updateHudStatic();
}
function markConfirmCancel() {
  pendingMark = null;
  modal(null);
  toast('印を取り消しました');
}

/** 選んで消す: the picked saved marks (and today's) go at once, after one question. */
function bulkDeleteMarks() {
  const mv = app.markView;
  const v = app.screen === 'sea' ? app.voyage : null;
  const saved = mv.picked.filter((k) => k.startsWith('s:')).map((k) => k.slice(2));
  for (const k of mv.picked.filter((x) => x.startsWith('v:'))) removeVoyageMark(v, Number(k.slice(2)));
  if (saved.length) {
    const r = removeSavedMarks(app.profile, saved);
    commit(r.profile, `印を${saved.length}個消した`);
  }
  toast(`印を${mv.picked.length}個消しました`);
  mv.picked = [];
  mv.select = false;
  if (app.screen === 'port') show('port');
  marksModal();
}

/** The 今日の印 card of the landing screen drawn again in place (the page keeps its scroll). */
function refreshDayMarks() {
  const el = $('dayMarks');
  if (el) el.outerHTML = S.dayMarksCard(app);
}

function markAction(act, key) {
  const atSea = app.screen === 'sea' && !!app.voyage;
  const v = atSea ? app.voyage : null;
  const row = markList(app.profile, v).find((r) => r.key === key);
  if (!row) {
    marksModal();
    toast('その印は見つかりません');
    return;
  }
  const refreshPort = () => app.screen === 'port' && show('port');
  switch (act) {
    case 'markEdit':
      marksModal({ editKey: key });
      break;
    case 'markSave': {
      const name = $('markName') ? $('markName').value : undefined;
      const memo = $('markMemo') ? $('markMemo').value : undefined;
      const cat = $('markCat') ? $('markCat').value : undefined;
      const single = !document.querySelector('#modal .mk-list');
      if (row.source === 'voyage') editVoyageMark(v, row.id, { name, memo, cat });
      else {
        const r = editSavedMark(app.profile, row.id, { name, memo, cat });
        if (r.ok) commit(r.profile, '印を編集した');
      }
      refreshPort();
      if (single) modal(null);
      else marksModal();
      toast('印を保存しました');
      break;
    }
    case 'markPendKeep':
    case 'markPendDrop': {
      if (row.source !== 'pending') break;
      const r = resolveDayMarks(app.profile, act === 'markPendKeep' ? { keepIds: [row.id], all: false } : { dropIds: [row.id], all: false });
      commit(r.profile, act === 'markPendKeep' ? '昨日の印を残した' : '昨日の印を消した');
      refreshPort();
      marksModal();
      toast(act === 'markPendKeep' ? `「${row.title}」を残しました` : `「${row.title}」を消しました`);
      break;
    }
    case 'markDel':
      marksModal({ delKey: key });
      break;
    case 'markDelYes': {
      if (row.source === 'voyage') removeVoyageMark(v, row.id);
      else {
        const r = removeSavedMark(app.profile, row.id);
        if (r.ok) commit(r.profile, '印を消した');
      }
      if (app.markSel === key) app.markSel = null;
      refreshPort();
      marksModal();
      toast(`「${row.title}」を消しました`);
      break;
    }
    case 'markGo': {
      const r = routeTo(v, { x: row.x, y: row.y });
      modal(null);
      app.markSel = key;
      toast(r.ok ? `「${row.title}」へ向かいます（移動補助・操船で取り消し）` : r.reason);
      updateHudStatic();
      break;
    }
    case 'markDriftGo': {
      const st = driftStartFor(boatModel(v), v.world.cond, v.world.time, { x: row.x, y: row.y }, 30);
      if (!st) {
        toast('ほとんど流れていません。印の上でそのまま止まれます。');
        break;
      }
      const r = routeTo(v, { x: st.x, y: st.y });
      modal(null);
      app.markSel = key;
      app.driftStart = r.ok ? { x: Math.round(st.x), y: Math.round(st.y), tx: row.x, ty: row.y } : null;
      toast(r.ok ? `「${row.title}」の流れの上手（${compass8(-Math.sin(st.dir), -Math.cos(st.dir))}寄り）へ向かいます。着いたら止まって流し始めます` : r.reason);
      updateHudStatic();
      break;
    }
    case 'markShow':
      app.markSel = key;
      modal(null);
      if (atSea) app.chartBig = true;
      refreshPort();
      toast(`「${row.title}」を白い丸で示しています`);
      if (atSea) updateHudStatic();
      break;
    default:
  }
}

// ---- 帰港: run home (with the instruments searching) or go straight to the dock with the run left out
const RETURN_MODE_KEY = 'ryoshi-game:returnMode';
function loadReturnMode() {
  try {
    return window.localStorage.getItem(RETURN_MODE_KEY) === 'direct' ? 'direct' : 'run';
  } catch {
    return 'run';
  }
}
function askReturn() {
  const v = app.voyage;
  if (!v || app.screen !== 'sea' || v.phase !== 'sea') return;
  const est = returnEstimate(v);
  const mins = Math.max(1, Math.round(est.seconds / 60));
  const pref = loadReturnMode();
  const fishing = isOperating(v) || lineInWater(v);
  modal(`<div class="card"><h2>帰港</h2><p>港までおよそ ${(est.distM / 1000).toFixed(1)}km・約${mins}分（ゲームの時間）です。${fishing ? '仕掛けを上げてから向かいます。' : ''}</p>
  <div class="actions"><button type="button" class="btn${pref === 'run' ? ' primary' : ''}" data-act="returnRun">走って帰る<br><span class="note">魚探・ソナーで探しながら</span></button><button type="button" class="btn${pref === 'direct' ? ' primary' : ''}" data-act="returnDirect">すぐ港へ<br><span class="note">${mins}分たったことにして港へ（燃料は同じ）</span></button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}
function returnChoose(direct) {
  const v = app.voyage;
  modal(null);
  if (!v || v.phase !== 'sea') return;
  try {
    window.localStorage.setItem(RETURN_MODE_KEY, direct ? 'direct' : 'run');
  } catch {
    /* not kept */
  }
  app.returnDirectWanted = direct;
  // going home with the line in the water hauls it first: ask once
  if (soakingLines(v).length && !(v.autopilot && v.autopilot.kind === 'return')) {
    haulAsk('port');
    return;
  }
  const r = returnToPort(v, false, { direct });
  if (r && !r.ok && r.reason) toast(r.reason);
  updateHudStatic();
}

function haulAsk(then) {
  const v = app.voyage;
  const soak = v ? soakingLines(v) : [];
  if (!soak.length) {
    const r = haulLongline(v);
    if (!r.ok) toast(r.reason);
    return;
  }
  const what = then === 'port' ? (soak.length > 1 ? `縄${soak.length}本を近い順に揚げてから帰港します` : '縄を揚げてから帰港します') : '縄を揚げます';
  const rows = soak
    .map(({ line, buoy }) => {
      const n = lineNo(v, line);
      const soakMin = Math.floor((v.world.time - line.setEndT) / 60);
      const bait = Math.round(baitLeft(line, v.world.time) * 100);
      const btn = then === 'port' ? '' : `<button type="button" class="btn ${buoy === soak[0].buoy ? 'primary' : ''}" data-act="haulConfirm" data-then="haul" data-line="${n}">${n}番を揚げる</button>`;
      return `<tr><td>${n}番</td><td class="num">${soakMin}分</td><td class="num">${bait}%</td><td class="num">${Math.round(buoy.dist)}m</td><td>${btn}</td></tr>`;
    })
    .join('');
  modal(`<div class="card"><h2>${what}。よろしいですか？</h2>
  <div class="table-wrap"><table class="data"><tr><th>縄</th><th class="num">浸けた時間</th><th class="num">餌の残り（目安）</th><th class="num">近いブイまで</th><th></th></tr>${rows}</table></div>
  <p class="note">揚げ縄は途中でやめられません（最後まで揚げます）。ブイから離れていれば移動補助で向かいます。まだ浸けておくなら「やめる」。</p>
  <div class="actions">${then === 'port' ? '<button type="button" class="btn primary" data-act="haulConfirm" data-then="port">揚げて帰港する</button>' : ''}<button type="button" class="btn" data-act="closeModal">やめる（浸けておく）</button></div></div>`);
}

function haulConfirm(then, which = null) {
  modal(null);
  const v = app.voyage;
  if (!v) return;
  const r = then === 'port' ? returnToPort(v, false, { direct: !!app.returnDirectWanted }) : haulLongline(v, null, which);
  if (r && !r.ok && r.reason) toast(r.reason);
  updateHudStatic();
}

/** Methods whose gear is on board, in the order T cycles through them. */
function availableMethods(v) {
  return ['handline', 'negyo', 'oyogase', ...(v.equip.rod ? ['jigging'] : []), ...(v.equip.lights ? ['ika'] : []), ...(v.equip.troll ? ['troll'] : []), ...(v.equip.longline ? ['longline'] : []), 'otoshikomi'];
}

/** Click on the big chart while trolling / longline is selected: add a route point there. */
function onChartClick(ev) {
  const v = app.voyage;
  if (!v || app.screen !== 'sea') return;
  if (!app.chartBig) {
    toggle('chart');
    return;
  }
  if (isLonglining(v)) {
    toast(v.op.kind === 'set' ? '投縄中です' : '揚げ縄中です');
    return;
  }
  const c = $('chart');
  const rect = c.getBoundingClientRect();
  // a tap on a numbered circle (marks that sit close together on a wide view) zooms in there
  const cl = chartClusterAt(c, ev.clientX - rect.left, ev.clientY - rect.top);
  if (cl) {
    app.chartPan = { x: cl.x - v.boat.x, y: cl.y - v.boat.y }; // the view is centred on the marks until 「船に戻る」
    app.chartSpanIdx = 3;
    toast(`印${cl.n}個のあたりへ寄りました（海図：幅${(CHART_SPANS[3] / 1000).toFixed(1)}km）`);
    chartAt = 0;
    return;
  }
  const w = chartToWorld(c, v, true, ev.clientX - rect.left, ev.clientY - rect.top, CHART_SPANS[app.chartSpanIdx]);
  // a tap on one of the player's marks opens it (name, kind, memo); elsewhere it adds a route point
  const w2 = chartToWorld(c, v, true, ev.clientX - rect.left + 14, ev.clientY - rect.top, CHART_SPANS[app.chartSpanIdx]);
  const near = Math.abs(w2.x - w.x);
  const hit = markList(app.profile, v)
    .map((m) => ({ m, d: Math.hypot(m.x - w.x, m.y - w.y) }))
    .filter((o) => o.d <= near)
    .sort((a, b) => a.d - b.d)[0];
  if (hit) {
    app.markSel = hit.m.key;
    marksModal({ editKey: hit.m.key });
    return;
  }
  const r = addRoutePoint(v, w);
  const what = isTrolling(v) ? '（曳縄の航路を変更）' : v.method === 'troll' ? '（曳縄の航路。G で移動だけもできる）' : v.method === 'longline' && !lineInWater(v) ? '（縄を張る向き。G で移動だけもできる）' : '（G でこの航路に沿って移動）';
  toast(r.ok ? `経由点${v.plannedRoute.length}を追加${what}` : r.reason);
}

function toggle(name) {
  if (name === 'sounder') {
    app.sounderOpen = !app.sounderOpen;
  } else if (name === 'sideview') {
    app.sideOpen = !app.sideOpen;
  } else if (name === 'sonar') {
    app.sonarOpen = !app.sonarOpen;
  } else if (name === 'sonarRange') {
    if (app.voyage && app.voyage.sonar) toast(`ソナーの距離 ${cycleSonarRange(app.voyage)}m`);
  } else if (name === 'chart') {
    app.chartBig = !app.chartBig;
  } else if (name === 'more') {
    app.moreOpen = !app.moreOpen;
  } else if (name === 'seaView') {
    app.seaView = !app.seaView;
    toast(app.seaView ? '海を見る（計器は小さく）' : '計器を並べる（海図・魚探・ソナー）');
  } else if (name === 'pause') {
    app.paused = !app.paused;
  } else if (name === 'speed') {
    app.speedIdx = (app.speedIdx + 1) % TIME.USER_MULT.length;
  }
  updateHudStatic();
}

// ---------------------------------------------------------------- input
const held = { left: false, right: false };
let lastRudderInput = 0;
let lastRudderTry = 0;
document.addEventListener('keydown', (e) => {
  if (e.target && (e.target.id === 'markName' || e.target.id === 'markMemo') && e.key === 'Enter') {
    const save = document.querySelector('[data-act=markSave]');
    if (save) save.click();
    return;
  }
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (!$('modal').hidden) {
    if (e.key === 'Escape') modal(null);
    return;
  }
  if (app.screen !== 'sea') return;
  const k = e.key.toLowerCase();
  if (k === 'a' || e.key === 'ArrowLeft') held.left = true;
  else if (k === 'd' || e.key === 'ArrowRight') held.right = true;
  if (e.repeat) {
    if (['arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    return;
  }
  switch (k) {
    case 'w':
    case 'arrowup':
      cmd('throttleUp');
      break;
    case 's':
    case 'arrowdown':
      cmd('throttleDown');
      break;
    case ' ':
      cmd('op');
      break;
    case 'r':
      cmd('redrift');
      break;
    case 'h':
      cmd('port');
      break;
    case 'm':
      cmd('mark');
      break;
    case 't':
      cmd('method');
      break;
    case 'x':
      cmd('clearRoute');
      break;
    case 'l':
      cmd('haul');
      break;
    case 'b':
      if (app.voyage && app.screen === 'sea') toggleFullMap();
      break;
    case '[':
    case ']':
    case '「':
    case '」':
    case 'q':
    case 'e':
      // 棚を1m浅く／深く: [ ] (「」 with a Japanese IME on) or Q E
      if (app.voyage && app.screen === 'sea') {
        tanaCmd('tanaStep', { dataset: { d: k === ']' || k === '」' || k === 'e' ? '1' : '-1' } });
        updateHudStatic();
      }
      break;
    case 'o':
      if (app.voyage && app.voyage.sonar) toggle('sonar');
      break;
    case ',':
    case '.':
    case 'y':
    case 'u':
    case 'j':
      // the sonar's controls: , . = range, Y U = tilt (shallower / deeper), J = step
      if (app.voyage && app.voyage.sonar) sonarControl({ ',': 'rangeDown', '.': 'rangeUp', y: 'tiltUp', u: 'tiltDown', j: 'step' }[k]);
      break;
    case '4':
    case '5':
    case '6':
    case '7':
    case '8':
    case '9':
    case '0':
      // the sounder's knobs: 4 5 = gain (down / up), 6 = zoom, 7 = frequency, 8 9 = range (shorter / longer), 0 = automatic range
      if (app.voyage) sounderControl({ 4: 'gainDown', 5: 'gainUp', 6: 'zoom', 7: 'freq', 8: 'rangeDown', 9: 'rangeUp', 0: 'rangeAuto' }[k]);
      break;
    case 'n':
      cycleSound();
      break;
    case 'k':
      marksModal();
      break;
    case 'g':
      cmd('route');
      break;
    case 'f':
      toggle('sounder');
      break;
    case 'c':
      toggle('chart');
      break;
    case 'p':
    case 'escape':
      toggle('pause');
      break;
    case '1':
    case '2':
    case '3':
      app.speedIdx = Number(k) - 1;
      updateHudStatic();
      break;
    default:
      return;
  }
  e.preventDefault();
});
document.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'a' || e.key === 'ArrowLeft') held.left = false;
  else if (k === 'd' || e.key === 'ArrowRight') held.right = false;
});
window.addEventListener('blur', () => {
  for (const key of Object.keys(held)) held[key] = false;
});

document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-hold]');
  if (!b) return;
  held[b.dataset.hold] = true;
  try {
    b.setPointerCapture?.(e.pointerId); // keep receiving pointerup even if the finger slides off
  } catch {
    /* not capturable (synthetic event) — release still works via pointerup/cancel */
  }
  e.preventDefault();
});
const releaseHold = (e) => {
  const b = e.target.closest && e.target.closest('[data-hold]');
  if (b) held[b.dataset.hold] = false;
};
document.addEventListener('pointerup', releaseHold);
// long-press on a control must not open the phone's text/context menu
document.addEventListener('contextmenu', (e) => {
  if (e.target.closest && e.target.closest('.ctl, #viewSea, #chart')) e.preventDefault();
});
document.addEventListener('pointercancel', releaseHold);
// a press that ends away from its button (the finger slid off, the event went to something else) must not leave the rudder held
for (const evName of ['pointerup', 'pointercancel']) {
  window.addEventListener(evName, () => {
    for (const k of ['left', 'right']) held[k] = false;
  }, true);
}
document.addEventListener('visibilitychange', () => {
  for (const k of Object.keys(held)) held[k] = false;
});

$('chart').addEventListener('click', (ev) => {
  if (panMoved) {
    panMoved = false; // the drag that slid the view is not also a route point
    return;
  }
  if (lpFired) {
    lpFired = false; // the press that made the mark window is not also a route point
    return;
  }
  onChartClick(ev);
  chartAt = 0; // show the new point at once
});
// 長押しで印: pressing the big chart for 0.6 s (a finger that moves 8 px or more is a drag, not a press) asks about a mark there;
// on a PC a right click does the same. The ordinary tap is still a route point.
let lpTimer = null;
let lpStart = null;
let lpFired = false;
let lpRing = null;
function lpClear() {
  if (lpTimer) clearTimeout(lpTimer);
  lpTimer = null;
  lpStart = null;
  if (lpRing) lpRing.remove();
  lpRing = null;
}
function chartMarkAt(clientX, clientY) {
  const v = app.voyage;
  if (!v || app.screen !== 'sea' || !app.chartBig || !$('modal').hidden) return;
  const c = $('chart');
  const rect = c.getBoundingClientRect();
  const w = chartToWorld(c, v, true, clientX - rect.left, clientY - rect.top, CHART_SPANS[app.chartSpanIdx]);
  if (!w) return;
  openMarkConfirm({ x: w.x, y: w.y, kind: 'chart', echo: null, bottom: null });
}
$('chart').addEventListener('pointerdown', (ev) => {
  lpClear();
  lpFired = false;
  if (!app.chartBig || app.screen !== 'sea' || ev.button > 0) return;
  const x = ev.clientX;
  const y = ev.clientY;
  lpStart = { x, y };
  lpRing = document.createElement('div');
  lpRing.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border:2px solid rgba(255,225,77,.9);border-radius:50%;pointer-events:none;z-index:50;`;
  document.body.appendChild(lpRing);
  if (lpRing.animate) lpRing.animate([{ transform: 'scale(1.6)', opacity: 0.2 }, { transform: 'scale(0.7)', opacity: 1 }], { duration: 600, easing: 'ease-out' });
  lpTimer = setTimeout(() => {
    lpTimer = null;
    lpFired = true;
    if (lpRing) lpRing.remove();
    lpRing = null;
    if (navigator.vibrate) navigator.vibrate(30);
    chartMarkAt(x, y);
  }, 600);
});
// 拡大海図のドラッグ: a finger or the mouse moving 8 px or more slides the view (the 「船に戻る」 button brings the boat back to the middle)
let panDrag = null;
let panMoved = false;
$('chart').addEventListener('pointerdown', (ev) => {
  panMoved = false;
  const v = app.voyage;
  const view = app.chartBig && CHART_SPANS[app.chartSpanIdx] && v ? chartViewOf($('chart')) : null;
  panDrag = view && ev.button <= 0 ? { x: ev.clientX, y: ev.clientY, pan: app.chartPan ? { ...app.chartPan } : { x: 0, y: 0 }, scale: view.scale, id: ev.pointerId } : null;
});
$('chart').addEventListener('pointermove', (ev) => {
  if (lpStart && Math.hypot(ev.clientX - lpStart.x, ev.clientY - lpStart.y) >= 8) lpClear();
  if (!panDrag || ev.pointerId !== panDrag.id) return;
  const dx = ev.clientX - panDrag.x;
  const dy = ev.clientY - panDrag.y;
  if (!panMoved && Math.hypot(dx, dy) < 8) return;
  if (!panMoved) {
    panMoved = true;
    lpClear();
  }
  app.chartPan = { x: panDrag.pan.x - dx / panDrag.scale, y: panDrag.pan.y + dy / panDrag.scale };
  chartAt = 0;
});
for (const evName of ['pointerup', 'pointercancel']) $('chart').addEventListener(evName, () => { panDrag = null; });
for (const evName of ['pointerup', 'pointercancel', 'pointerleave']) $('chart').addEventListener(evName, lpClear);
$('chart').addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (lpStart) lpFired = true; // (a touch long press that arrives as a context menu: no route point after it)
  lpClear();
  chartMarkAt(ev.clientX, ev.clientY);
});
// tap the sounder picture: only for 棚の「反応」 (it never makes a mark: a stray touch on the picture must do nothing)
$('sounder').addEventListener('click', (ev) => {
  const v = app.voyage;
  if (!v || app.screen !== 'sea') return;
  if (!(app.tanaPick && TANA_METHODS.includes(v.method))) return;
  const r = $('sounder').getBoundingClientRect();
  const h = sounderView.hit(v.obs, ev.clientX - r.left, ev.clientY - r.top);
  if (!h) return;
  // 棚の「反応」: the layer under the finger
  app.tanaPick = false;
  if (h.depth >= h.col.bottom - 0.3) {
    toast('海底ではなく、反応の深さを押してください');
    return;
  }
  const p = setTanaPref(v, v.method, { mode: 'echo', value: Math.round(h.depth) });
  toast(`棚：反応 ${p.value.toFixed(0)}m に合わせます`);
  updateHudStatic();
});
/** A sounder knob (a key, a button, the wheel): only the picture's settings change; it is drawn again at once. */
function sounderControl(cmdName) {
  const v = app.voyage;
  if (!v || app.screen !== 'sea') return;
  const spec = v.equip.sounder;
  const ctx = { autoRange: sounderView.autoRange(), maxRange: spec.maxRange, hasLow: !!spec.low };
  app.sounderSet = sounderCommand(app.sounderSet, cmdName, ctx);
  try {
    globalThis.localStorage.setItem(SOUNDER_SET_KEY, saveSounderSet(app.sounderSet));
  } catch {
    // not remembered; still works for this session
  }
  sounderAt = 0;
  updateHudStatic();
}
// the wheel over the pictures: over the sounder it turns the gain (up = more), over the sonar the tilt (down = deeper);
// the page does not scroll
$('sounder').addEventListener('wheel', (ev) => {
  if (!ev.deltaY) return;
  ev.preventDefault();
  sounderControl(ev.deltaY < 0 ? 'gainUp' : 'gainDown');
}, { passive: false });
$('sonar').addEventListener('wheel', (ev) => {
  if (!ev.deltaY) return;
  ev.preventDefault();
  sonarControl(ev.deltaY > 0 ? 'tiltDown' : 'tiltUp');
}, { passive: false });
/** A sonar control (a key, a button): the picture is drawn again at once and the labels follow. */
function sonarControl(cmdName) {
  const v = app.voyage;
  if (!v || !v.sonar || app.screen !== 'sea') return;
  sonarCmd(v, cmdName);
  sonarAt = 0;
  updateHudStatic();
}
// the tilt keys go on while pressed: at once, then after 0.4 s every 0.08 s (let go, or slide off the key, to stop)
let sonarRep = null;
function sonarRepStop() {
  if (!sonarRep) return;
  clearTimeout(sonarRep.t);
  window.clearInterval(sonarRep.i);
  sonarRep = null;
}
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest('[data-act=sonarCmd][data-rep]');
  if (!b || b.disabled) return;
  sonarRepStop();
  const c = b.dataset.cmd;
  sonarControl(c);
  sonarRep = { t: setTimeout(() => { sonarRep.i = window.setInterval(() => sonarControl(c), 80); }, 400), i: null };
});
for (const evName of ['pointerup', 'pointercancel']) window.addEventListener(evName, sonarRepStop, true);
document.addEventListener('pointerout', (e) => {
  if (sonarRep && e.target.closest && e.target.closest('[data-rep]') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-rep]') === e.target.closest('[data-rep]'))) sonarRepStop();
});
document.addEventListener('visibilitychange', sonarRepStop);
// the mouse over the sonar picture: its reading is shown under the pointer (a PC; a finger has none)
$('sonar').addEventListener('mousemove', (ev) => {
  const r = $('sonar').getBoundingClientRect();
  app.sonarCursor = { x: ev.clientX - r.left, y: ev.clientY - r.top };
  sonarAt = 0;
});
$('sonar').addEventListener('mouseleave', () => {
  app.sonarCursor = null;
  sonarAt = 0;
});
// tap the sonar picture: ask about a mark at that echo
$('sonar').addEventListener('click', (ev) => {
  const v = app.voyage;
  if (!v || !v.sonar || app.screen !== 'sea') return;
  const r = $('sonar').getBoundingClientRect();
  const hit = sonarTap($('sonar'), v.sonar, ev.clientX - r.left, ev.clientY - r.top);
  if (!hit) return;
  const p = sonarToWorld(v.boat, hit.rel, hit.dist, v.sonar.tilt);
  openMarkConfirm({ x: p.x, y: p.y, kind: 'sonar', echo: null, bottom: null });
});
document.addEventListener('change', (e) => {
  if (e.target && e.target.classList && e.target.classList.contains('chart-layer')) {
    app.chartLayers[e.target.dataset.layer] = e.target.checked;
    saveLayers();
    chartAt = 0; // draw the chart again at once
    return;
  }
  // 印の一覧: filter, sort and the picks for 選んで消す
  if (e.target && (e.target.id === 'markFilter' || e.target.id === 'markSort')) {
    app.markView = { ...(app.markView || { select: false, picked: [] }), [e.target.id === 'markFilter' ? 'filter' : 'sort']: e.target.value };
    marksModal();
    return;
  }
  if (e.target && e.target.classList && e.target.classList.contains('mk-pick')) {
    const mv = app.markView;
    const k = e.target.dataset.key;
    mv.picked = e.target.checked ? [...new Set([...mv.picked, k])] : mv.picked.filter((x) => x !== k);
    marksModal();
    return;
  }
  if (e.target && e.target.id === 'hireCrew') {
    app.hireCrew = e.target.checked;
    return;
  }
  if (e.target && e.target.id === 'nightTrip') {
    app.nightTrip = e.target.checked;
    show('port');
    return;
  }
  const sel = e.target.closest && e.target.closest('[data-filter]');
  if (!sel || app.screen !== 'log') return;
  app.logFilter = { ...(app.logFilter || { method: '', area: '' }), [sel.dataset.filter]: sel.value };
  show('log');
});

document.addEventListener('click', (e) => {
  // the 「その他」 menu folds away when anything outside it is pressed
  if (app.moreOpen && !e.target.closest('#sysGroup, #btnMore')) {
    app.moreOpen = false;
    const hudEl = $('hud');
    if (hudEl) hudEl.classList.remove('more-open');
  }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.act;
  // 横持ちの「その他」: a button that changes the view or opens something folds it away
  // (it would cover the deck bar); the ones pressed again and again (speed, sound) keep it open
  if (app.moreOpen && b.closest('#sysGroup') && act !== 'more') {
    app.moreOpen = false;
    $('hud').classList.remove('more-open'); // at once, not on the next frame
  }
  switch (act) {
    case 'newGame':
      // 難易度（R05）: chosen once, at the start
      modal(S.difficultyModal());
      break;
    case 'newGameTrial':
      modal(S.difficultyModal(false, true));
      break;
    case 'startDiff': {
      const pick = document.querySelector('input[name=seasonDays]:checked'); // read before the modal is closed
      modal(null);
      if (b.dataset.force) preserveRawMain();
      if (b.dataset.trial && app.profile && !keepOwnProgress()) break; // from セーブ管理: the own progress is kept aside first
      newGame(b.dataset.diff, pick ? Number(pick.value) : 15);
      if (b.dataset.trial) {
        app.notice = '新しく始めました。前の自分の進行は別に残してあります（「セーブ管理」の「自分の進行に戻す」で戻せます）。';
        show('port');
      }
      break;
    }
    case 'newGameConfirm':
      modal(`<div class="card"><h2>新しく始める</h2><p>新しい進行で始めます。読めなかった元のデータは削除せず残します。</p><div class="actions"><button type="button" class="btn warn" data-act="newGameForce">新しく始める</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
      break;
    case 'newGameForce':
      // over an unreadable save: the raw data is kept aside first (never deleted)
      modal(S.difficultyModal(true));
      break;
    case 'depart':
      depart();
      break;
    case 'restDay': {
      if (!app.profile || app.profile.activeVoyage) break;
      commit(restDay(app.profile), '港で休んだ');
      app.notice = `${app.profile.day}日目は港で休みました（自分で決めた休み）。`;
      show('port');
      toast('港で休みました（翌朝）');
      break;
    }
    case 'departPlan':
      depart(b.dataset.key);
      break;
    case 'toPort':
      app.notice = '';
      show('port');
      break;
    case 'toTitle':
      show(app.loadResult && app.loadResult.status !== 'none' && app.loadResult.status !== 'ok' ? 'saveProblem' : 'title');
      break;
    case 'equip':
      modal(null);
      show('equip');
      break;
    case 'log':
      show('log');
      break;
    case 'ledger':
      show('ledger');
      break;
    case 'zukan':
      show('zukan');
      break;
    case 'yearReview':
      modal(S.yearReviewHtml(app.profile, Number(b.dataset.year)));
      break;
    case 'orderTake': {
      const today = app.profile.day + 1;
      const offer = ordersOffered(app.profile.worldSeed, today).find((o) => o.id === b.dataset.id);
      const r = offer ? acceptOrder(app.profile, offer, today) : { ok: false, reason: '注文が見つかりません。' };
      if (!r.ok) toast(r.reason);
      else {
        commit(r.profile, '注文を受けた');
        toast(`注文を受けました：${SPECIES[offer.species].name} ${offer.kg}kg`);
        show('port');
      }
      break;
    }
    case 'orderDrop': {
      const r = dropOrder(app.profile, b.dataset.id);
      if (!r.ok) toast(r.reason);
      else {
        commit(r.profile, '注文を取り消した');
        show('port');
      }
      break;
    }
    case 'openSave':
      show('save');
      break;
    case 'export':
      exportCurrent();
      break;
    case 'copySave':
      copySave();
      break;
    case 'importPaste':
      importText($('pasteArea') ? $('pasteArea').value : '');
      break;
    case 'exportQuarantine': {
      const key = app.loadResult && app.loadResult.quarantineKey;
      const raw = key ? store.getItem(key) : null;
      if (raw) download('ryoshi-save-unreadable.json', raw);
      break;
    }
    case 'importConfirm':
      importConfirm();
      break;
    case 'buy':
      buy(b.dataset.item, b.dataset.slot);
      break;
    case 'buyConfirm':
      buyConfirm(b.dataset.item, b.dataset.slot);
      break;
    case 'buyLine': {
      const res = purchaseExtraLine(app.profile);
      if (!res.ok) toast(res.reason);
      else {
        commit(res.profile, '延縄の縄の買い足し');
        toast(`縄を買い足しました（${res.receipt.lines}本）`);
        show('equip');
      }
      break;
    }
    case 'equipStored':
      equipStored(b.dataset.uid, b.dataset.slot);
      break;
    case 'unmount':
      unmount(b.dataset.slot);
      break;
    case 'sell':
      sell(b.dataset.uid);
      break;
    case 'sellConfirm':
      sellConfirm(b.dataset.uid);
      break;
    case 'market':
      modal(null);
      show('market');
      break;
    case 'perfQuality':
      app.perf.quality = b.dataset.q;
      savePerf();
      pixelStep = Math.max(PIXEL_STEPS.findIndex((r) => r <= Math.min(window.devicePixelRatio || 1, 2)), app.perf.quality === 'auto' ? 0 : pixelStep);
      applyPerf();
      show('port');
      break;
    case 'perfShow':
      app.perf.show = !app.perf.show;
      savePerf();
      $('perfBox').hidden = !app.perf.show;
      show('port');
      break;
    case 'fishAlarm':
      app.fishAlarm = !app.fishAlarm;
      try {
        window.localStorage.setItem(ALARM_KEY, app.fishAlarm ? 'on' : 'off');
      } catch {
        /* not kept */
      }
      if (app.voyage) app.voyage.alarmOn = app.fishAlarm;
      if (app.screen === 'port') show('port');
      toast(`魚群アラーム：${app.fishAlarm ? '入' : '切'}`);
      break;
    case 'holdDetail':
      app.holdDetail = !app.holdDetail;
      dynAt = 0;
      break;
    case 'driftHelp': {
      const v0 = app.voyage;
      if (!v0) break;
      const dn = driftNow(v0);
      toast(dn.off >= DRIFT_AID.warnDeg ? `風で潮と違う向き（約${Math.round(dn.off)}°）に流されます。止まる場所は「流れ」の向きで決めましょう。` : `エンジンを止めると${dn.dir}へ${dn.kt.toFixed(1)}ktで流れます（潮と風の合計）。根の上流に止めて流します。`);
      break;
    }
    case 'chartHome':
      app.chartPan = null;
      chartAt = 0;
      break;
    case 'autoLayout':
      app.autoLayout = app.autoLayout === false;
      try {
        window.localStorage.setItem('ryoshi-game:autoLayout', app.autoLayout ? 'on' : 'off');
      } catch {
        /* not kept */
      }
      layoutDirty = true;
      if (app.screen === 'port') show('port');
      toast(`並べ方の自動切り替え：${app.autoLayout ? '入' : '切'}`);
      break;
    case 'chartAhead':
      app.chartAhead = !app.chartAhead;
      try {
        window.localStorage.setItem('ryoshi-game:chartAhead', app.chartAhead ? '1' : '0');
      } catch {
        /* not kept */
      }
      if (app.screen === 'port') show('port');
      toast(`海図を少し先まで見せる：${app.chartAhead ? '入' : '切'}`);
      break;
    case 'chartLayers':
      chartLayersModal();
      break;
    case 'chartLayersAll':
      for (const k of LAYER_IDS) app.chartLayers[k] = b.dataset.v === '1';
      saveLayers();
      chartAt = 0;
      chartLayersModal();
      break;
    case 'markConfirmSave':
      markConfirmSave();
      break;
    case 'markConfirmCancel':
      markConfirmCancel();
      break;
    case 'datePick':
      datePick();
      break;
    case 'datePickConfirm':
      datePickConfirm();
      break;
    case 'trialDay':
      trialDayGo();
      break;
    case 'trialDayConfirm':
      trialDayConfirm();
      break;
    case 'playtestLoad':
      playtestLoad();
      break;
    case 'playtestLoadConfirm':
      playtestLoadConfirm();
      break;
    case 'playtestRestore':
      playtestRestore();
      break;
    case 'playtestRestoreConfirm':
      playtestRestoreConfirm();
      break;
    case 'boatQuote':
      boatQuote(b.dataset.offer);
      break;
    case 'buyBoatConfirm':
      buyBoatConfirm(b.dataset.offer);
      break;
    case 'retrySave':
      if (app.profile) commit(app.profile, '再試行');
      show(app.screen);
      break;
    case 'help': {
      // 手引き（R10）: opens at the chapter that fits what the player is doing
      const v = app.voyage;
      openManual(app.screen === 'sea' && v ? chapterFor({ atSea: true, method: v.method }) : app.manualChapter || chapterFor({ atSea: false }));
      break;
    }
    case 'manual':
      openManual(b.dataset.chapter);
      break;
    case 'sound':
      cycleSound();
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'watch':
      app.watch = !app.watch;
      if (app.watch) app.chartBig = false;
      layoutDirty = true;
      updateHudStatic();
      break;
    case 'layoutEdit':
      startLayoutEdit();
      break;
    case 'layoutCancel':
      if (phoneEdit) endPhoneEdit();
      else endLayoutEdit();
      break;
    case 'layoutBoatCenter':
      if (!layoutEdit) break;
      layoutEdit.boat = null;
      layoutDirty = true;
      layoutHud();
      toast('船を画面の真ん中に戻しました（保存を押すと決まります）');
      break;
    case 'layoutReset': {
      if (phoneEdit) {
        resetPhoneLayout(phoneEdit.kind);
        phoneEdit.lay = defaultPhoneLayout(phoneEdit.kind);
        layoutDirty = true;
        layoutHud();
        toast('既定の並べ方に戻しました（保存を押すと決まります）');
        break;
      }
      if (!layoutEdit) break;
      try {
        window.localStorage.removeItem(`ryoshi-game:layout:pc:${layoutEdit.preset}`);
      } catch {
        /* storage may be blocked */
      }
      layoutEdit.base = defaultLayout('pc', layoutEdit.preset);
      layoutEdit.panels = fillLayout(layoutEdit.base, layoutEdit.present);
      layoutEdit.boat = null;
      layoutDirty = true;
      layoutHud();
      toast('既定の並べ方に戻しました（保存を押すと決まります）');
      break;
    }
    case 'layoutSave': {
      if (phoneEdit) {
        const kind = phoneEdit.kind;
        savePhoneLayout(kind, phoneEdit.lay);
        endPhoneEdit();
        toast('窓の配置を保存しました');
        break;
      }
      if (!layoutEdit) break;
      if (overlapsOf(layoutEdit.panels).length) {
        modal(`<div class="card"><h2>重なっている窓があります</h2><p>窓どうしが重なっています。重ならないように並べ直しますか？（［このまま］を選んでも、あとから触った窓が手前に出ます）</p><div class="actions"><button type="button" class="btn primary" data-act="layoutPack">並べ直す</button><button type="button" class="btn" data-act="layoutKeep">このまま</button><button type="button" class="btn" data-act="closeModal">戻る</button></div></div>`);
      } else commitLayoutEdit(layoutEdit.panels);
      break;
    }
    case 'layoutPack':
      if (layoutEdit) {
        const packed = packLayout(layoutEdit.panels);
        modal(null);
        commitLayoutEdit(packed);
      }
      break;
    case 'layoutKeep':
      if (layoutEdit) {
        modal(null);
        commitLayoutEdit(layoutEdit.panels);
      }
      break;
    case 'layoutResetAll':
      resetLayouts();
      toast('海の上の窓の配置を、すべて既定に戻しました');
      break;
    case 'portTab':
      app.portTab = b.dataset.v;
      if (app.screen === 'port') show('port');
      break;
    case 'seasonTab':
      app.seasonTab = b.dataset.v;
      try {
        window.localStorage.setItem('ryoshi-game:seasonTab', app.seasonTab);
      } catch {
        /* storage may be blocked */
      }
      if (app.screen === 'port') show('port');
      break;
    case 'briefView': {
      // 港の海図の表示を 港前 → 湾内 → 岸沿い と切り替える（ページ全体は描き直さない）
      app.briefView = app.briefView === 'home' ? 'bay' : app.briefView === 'bay' ? 'coast' : 'home';
      b.textContent = S.briefViewLabel(app.briefView);
      paintBriefChart();
      break;
    }
    case 'fullMap':
      toggleFullMap();
      if (app.screen === 'port' || app.screen === 'title') show(app.screen);
      break;
    case 'tanaMode':
    case 'tanaStep':
    case 'tanaDrop':
      tanaCmd(act, b);
      updateHudStatic();
      break;
    case 'tideGraph': {
      // タイドグラフ: the tide through this trip, with the present time
      const tv = app.voyage;
      if (!tv) break;
      const [t0, t1] = tripSpan(tv);
      modal(`<div class="card"><h2>タイドグラフ（${tv.day}日目）</h2>${S.tideGraphSvg(tv.world.cond, t0, t1, tv.world.time, tv.boat)}
        <p class="note">白い線が潮位、青い棒が潮流の速さ。潮流は満潮と干潮の間で速く、満潮・干潮の前後で止まる（潮止まり）。今は ${S.esc(tideLabel(tv))}。</p>
        <div class="actions"><button type="button" class="btn" data-act="closeModal">閉じる</button></div></div>`);
      break;
    }
    case 'guideOk': {
      // this note is understood: do not show it again
      const n = app.guideNote;
      if (n && n.kind === 'step' && !guide.done.includes(n.id)) guide.done.push(n.id);
      if (n && n.kind === 'tip' && !guide.tips.includes(n.id)) guide.tips.push(n.id);
      saveGuide(guideStore(), guide);
      app.guideNote = null;
      $('guide').hidden = true;
      break;
    }
    case 'guideOff':
      guide.off = true;
      app.guideOff = true;
      saveGuide(guideStore(), guide);
      $('guide').hidden = true;
      toast('案内を出さないようにしました（操作説明からもう一度出せます）');
      if (app.screen === 'port') show('port');
      break;
    case 'guideReset':
      guide = { off: false, done: [], tips: [] };
      app.guideOff = false;
      app.guideNewcomer = true;
      saveGuide(guideStore(), guide);
      modal(null);
      toast('はじめての案内をもう一度出します');
      if (app.screen === 'port') show('port');
      break;
    case 'closeModal':
      modal(null);
      break;
    case 'haulConfirm':
      haulConfirm(b.dataset.then, b.dataset.line ? Number(b.dataset.line) : null);
      break;
    case 'chartAll':
      app.chartSpanIdx = 0;
      break;
    case 'chartSmallIn':
    case 'chartSmallOut':
      smallChartZoom(act === 'chartSmallIn' ? -1 : 1);
      break;
    case 'chartZoomIn':
      app.chartSpanIdx = Math.min(CHART_SPANS.length - 1, app.chartSpanIdx + 1);
      toast(`海図：船のまわり約${(CHART_SPANS[app.chartSpanIdx] / 1000).toFixed(1)}km`);
      break;
    case 'chartZoomOut':
      app.chartSpanIdx = Math.max(0, app.chartSpanIdx - 1);
      toast(app.chartSpanIdx ? `海図：船のまわり約${(CHART_SPANS[app.chartSpanIdx] / 1000).toFixed(1)}km` : '海図：海域全体');
      break;
    case 'marks':
      if (app.markView) app.markView.picked = app.markView.select ? app.markView.picked : [];
      marksModal();
      break;
    case 'markSelect':
      app.markView = { ...(app.markView || { sort: 'new', filter: 'all' }), select: !(app.markView && app.markView.select), picked: [] };
      marksModal();
      break;
    case 'markBulkDel':
      marksModal({ bulkAsk: true });
      break;
    case 'markBulkDelYes':
      bulkDeleteMarks();
      break;
    case 'markEdit':
    case 'markSave':
    case 'markDel':
    case 'markDelYes':
    case 'markGo':
    case 'markShow':
    case 'markPendKeep':
    case 'markPendDrop':
      markAction(act, b.dataset.key);
      break;
    case 'reviewMark': {
      const i = Number(b.dataset.i);
      const sp = app.dayReview && app.dayReview.spots[i];
      if (!sp || (app.reviewSaved || []).includes(i)) break;
      const r = saveMarkFromReview(app.profile, { x: sp.x, y: sp.y, name: `${app.dayReview.day}日目の当たり`, memo: `${sp.name}・${fmtClock(sp.fromT)}〜${fmtClock(sp.toT)}`, cat: 'gyogun', day: app.dayReview.day, t: sp.fromT });
      commit(r.profile, '振り返りの場所を印に残した');
      app.reviewSaved = [...(app.reviewSaved || []), i];
      const el = $('dayReview');
      if (el) {
        el.outerHTML = S.dayReviewCard(app);
        paintReviewChart();
      }
      toast(`「${sp.place}」を印に残しました`);
      break;
    }
    case 'markDay':
      app.markDecide = { ...(app.markDecide || {}), [b.dataset.id]: b.dataset.v };
      refreshDayMarks();
      break;
    case 'markDayAll': {
      const all = {};
      for (const m of [...savedToday(app.profile), ...(app.profile.lastDayMarks || [])]) all[m.id] = b.dataset.v;
      app.markDecide = all;
      refreshDayMarks();
      break;
    }
    case 'markDayCommit': {
      const dec = app.markDecide || {};
      const keepIds = (app.profile.lastDayMarks || []).filter((m) => dec[m.id] === 'keep').map((m) => m.id);
      const dropSavedIds = savedToday(app.profile).filter((m) => dec[m.id] === 'drop').map((m) => m.id);
      const r = resolveDayMarks(app.profile, { keepIds, dropSavedIds });
      commit(r.profile, '印を整理した');
      app.markDecided = true;
      app.markDecide = null;
      refreshDayMarks();
      toast(`印を整理しました（残した印 ${savedToday(app.profile).length}）`);
      break;
    }
    case 'sounderCmd':
      sounderControl(b.dataset.cmd);
      break;
    case 'sonarCmd':
      // a press on a tilt key already moved it on pointerdown (and goes on while held); a keyboard activation has no pointer
      if (b.dataset.rep && e.detail > 0) break;
      sonarControl(b.dataset.cmd);
      break;
    case 'sounder':
    case 'sonar':
    case 'sonarRange':
    case 'sideview':
    case 'chart':
    case 'pause':
    case 'speed':
    case 'seaView':
    case 'more':
      toggle(act);
      break;
    case 'throttleMenu':
      toggleThrottleMenu();
      break;
    default:
      cmd(act, b.dataset.step != null ? Number(b.dataset.step) : null);
  }
});

/** Before starting over on top of a save that couldn't be read, keep a copy. */
function readKey(key) {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- 全画面（ユーザー要望）
// The browser's own bars (address bar, tabs) hidden while playing. Where a page
// may not do this (iPhone Safari, an app's built-in browser, a frame without
// the permission), say what works instead. The layout follows the new size by
// itself (layoutHud reads the window size every frame).
const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const fullscreenEnabled = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

async function toggleFullscreen() {
  try {
    if (fullscreenElement()) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    const el = document.documentElement;
    const request = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!fullscreenEnabled() || !request) {
      fullscreenHelp();
      return;
    }
    await request.call(el, { navigationUI: 'hide' });
  } catch {
    fullscreenHelp();
  }
}

function fullscreenHelp() {
  modal(`<div class="card"><h2>全画面にできません</h2>
  <p>このブラウザ（または開いている場所）では、ページから全画面にすることができません。</p>
  <ul><li>iPhone・iPad の Safari：共有ボタン →「ホーム画面に追加」。ホーム画面のアイコンから開くと、アドレスバーなしで広く使えます（このページを直接開いている場合）。</li>
  <li>ほかのアプリの中で開いているとき：Safari や Chrome で開き直すと、全画面にできることがあります。</li>
  <li>横持ちにすると、海図・魚探・ソナーが横に並びます。</li></ul>
  <div class="actions"><button type="button" class="btn" data-act="closeModal">閉じる</button></div></div>`);
}

function updateFullscreenButtons() {
  const on = !!fullscreenElement();
  for (const b of document.querySelectorAll('[data-act=fullscreen]')) {
    b.textContent = on ? (b.id === 'btnFull' ? '全画面終了' : '全画面を終える') : '全画面';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
document.addEventListener('fullscreenchange', updateFullscreenButtons);
document.addEventListener('webkitfullscreenchange', updateFullscreenButtons);

/** The small chart's zoom (the buttons and the mouse wheel): dir -1 = closer in, +1 = further out. */
function smallChartZoom(dir) {
  const next = Math.max(0, Math.min(SMALL_SPANS.length - 1, app.smallSpanIdx + dir));
  if (next === app.smallSpanIdx) return;
  app.smallSpanIdx = next;
  chartAt = 0; // draw at once
  toast(`海図：幅${(SMALL_SPANS[next] / 1000).toFixed(1)}km`);
}
$('chart').addEventListener(
  'wheel',
  (ev) => {
    if (app.chartBig || app.screen !== 'sea') return;
    ev.preventDefault();
    smallChartZoom(ev.deltaY < 0 ? -1 : 1);
  },
  { passive: false },
);

// ---------------------------------------------------------------- playtest save
function playtestLoad() {
  const own = app.profile && !app.inPlaytest;
  modal(`<div class="card"><h2>試遊用セーブで遊ぶ</h2><p>資金${ECONOMY.playtestFunds.toLocaleString('ja-JP')}Gの試遊用の進行（小型和船・曳縄具付き、M1まで遊んだ状態）に切り替えます。</p>
  ${own ? '<p class="note">今の自分の進行は別に残します。「船の買い替え」や「セーブ管理」の「自分の進行に戻す」でいつでも戻せます。</p>' : ''}
  <div class="actions"><button type="button" class="btn primary" data-act="playtestLoadConfirm">切り替える</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

/** Keeps the player's own progress aside before a playtest / trial switch (once: a second switch keeps the original). */
function keepOwnProgress() {
  const raw = readKey(KEYS.main);
  if (raw != null && readKey(KEYS.beforePlaytest) == null) {
    try {
      store.setItem(KEYS.beforePlaytest, raw);
    } catch {
      toast('今の進行を残せなかったため、切り替えを中止しました');
      return false;
    }
    if (readKey(KEYS.beforePlaytest) !== raw) {
      toast('今の進行を残せなかったため、切り替えを中止しました');
      return false;
    }
  }
  return true;
}

function playtestLoadConfirm() {
  modal(null);
  const res = checkImport(PLAYTEST_SAVE);
  if (!res.ok) {
    toast(`試遊用セーブを読めませんでした：${res.error}`);
    return;
  }
  if (!keepOwnProgress()) return;
  commit(resolveInterruptedVoyage(res.profile).profile, '試遊用セーブに切り替え');
  app.notice = `試遊用セーブ（資金${ECONOMY.playtestFunds.toLocaleString('ja-JP')}G）に切り替えました。港の「船の買い替え」から試せます。`;
  show('market');
  toast(`試遊用セーブ（資金${ECONOMY.playtestFunds.toLocaleString('ja-JP')}G）に切り替えました`);
}

// ---------------------------------------------------------------- 日付を選ぶ（試遊）
function datePick() {
  if (!app.profile || app.profile.activeVoyage) return;
  const c = calendarOf(app.profile.day + 1);
  const yr = (c.year);
  const opt = (v, label, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${label}</option>`;
  modal(`<div class="card"><h2>日付を選ぶ</h2><p>1年は${YEAR_DAYS}日（春・夏・秋・冬が${SEASON_DAYS}日ずつ）。選んだ日の朝の港から始めます。海・魚・潮は、その日の暦で決まります。</p>
  <div class="actions" style="gap:8px;flex-wrap:wrap">
    <label>年 <select id="dpYear">${Array.from({ length: 20 }, (_, i) => opt(i + 1, `${i + 1}年目`, i + 1 === yr)).join('')}</select></label>
    <label>季節 <select id="dpSeason">${['春（4〜6月）', '夏（7〜9月）', '秋（10〜12月）', '冬（1〜3月）'].map((n, i) => opt(i, n, i === c.seasonIndex)).join('')}</select></label>
    <label>季節の何日目 <select id="dpDay">${Array.from({ length: SEASON_DAYS }, (_, i) => opt(i + 1, `${i + 1}日目`, i + 1 === c.dayOfSeason)).join('')}</select></label>
  </div>
  ${app.inPlaytest ? '' : '<p class="note">今の自分の進行は別に残します。「自分の進行に戻す」でいつでも戻せます（選んだ日で進めた分はなくなります）。</p>'}
  <div class="actions"><button type="button" class="btn primary" data-act="datePickConfirm">この日にする</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

function datePickConfirm() {
  const y = Number($('dpYear').value);
  const s = Number($('dpSeason').value);
  const d = Number($('dpDay').value);
  if (![y, s, d].every(Number.isFinite)) return;
  const day = (y - 1) * YEAR_DAYS + s * SEASON_DAYS + d;
  modal(null);
  enterDay(day, `${calendarOf(day).label}（${day}日目）に切り替えました。自分の進行は別に残してあります（「自分の進行に戻す」で戻せます）。`);
}

/** 1日試遊: the made-up day on which every ground is at its best (TRIAL in data.js). */
function trialDayGo() {
  if (!app.profile || app.profile.activeVoyage) return;
  modal(`<div class="card"><h2>1日試遊（絶好調の日）</h2><p>マップ全体の漁場が、それぞれいちばん調子のいい日の群れをそろえた、特別な1日です。天気は晴れで凪、近海も沖も当たりの日。どこへ行っても魚がいるので、漁法や魚探の使い方を試せます。</p>
  <p class="note">${app.inPlaytest ? '' : '今の自分の進行は別に残します。「自分の進行に戻す」でいつでも戻せます。'}この1日の稼ぎは、自分の進行には入りません。</p>
  <div class="actions"><button type="button" class="btn primary" data-act="trialDayConfirm">この日にする</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

function trialDayConfirm() {
  modal(null);
  enterDay(TRIAL.day, '1日試遊（絶好調の日）です。マップ全体の漁場が最高の状態にそろっています。自分の進行は別に残してあります（「自分の進行に戻す」で戻せます）。');
}

/** Switch to the morning of `day`, keeping the player's own progress aside (once: a second switch keeps the original). */
function enterDay(day, notice) {
  const raw = readKey(KEYS.main);
  if (raw != null && readKey(KEYS.beforePlaytest) == null) {
    try {
      store.setItem(KEYS.beforePlaytest, raw);
    } catch {
      toast('今の進行を残せなかったため、切り替えを中止しました');
      return;
    }
    if (readKey(KEYS.beforePlaytest) !== raw) {
      toast('今の進行を残せなかったため、切り替えを中止しました');
      return;
    }
  }
  commit(profileAtDay(app.profile, day), '日付を選んだ');
  app.notice = notice;
  show('port');
}

function playtestRestore() {
  modal(`<div class="card"><h2>自分の進行に戻す</h2><p>試遊用セーブに切り替える前の、自分の進行に戻します。試遊用セーブで進めた分はなくなります。</p>
  <div class="actions"><button type="button" class="btn primary" data-act="playtestRestoreConfirm">戻す</button><button type="button" class="btn" data-act="closeModal">やめる</button></div></div>`);
}

function playtestRestoreConfirm() {
  modal(null);
  const raw = readKey(KEYS.beforePlaytest);
  const res = checkImport(raw);
  if (!res.ok) {
    toast(`残しておいた進行を読めませんでした：${res.error}（データはそのまま残しています）`);
    return;
  }
  const w = commit(resolveInterruptedVoyage(res.profile).profile, '自分の進行に戻す');
  // the kept copy is cleared only once it is safely back in the main save
  if (w.ok && !storageUnavailable) {
    try {
      store.removeItem(KEYS.beforePlaytest);
    } catch {
      /* keep it */
    }
  }
  app.notice = '自分の進行に戻しました。';
  show('port');
}

function preserveRawMain() {
  try {
    const raw = store.getItem(KEYS.main);
    if (raw != null) store.setItem(`${KEYS.quarantinePrefix}${Date.now()}`, raw);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- HUD
const staticMap = buildStaticMap();
const sounderView = createSounderView($('sounder'));
let snapCamera = true;

/**
 * Keep the chips of a bar as elements and write only what changed: one chip's text, its class, or the order. (Writing the whole
 * bar with innerHTML every time made the browser build and lay out all of it again.)
 * items: [{id, k, v (html), cls, tag, act, title, text}]
 */
function renderChips(el, items) {
  const st = el._chips || (el._chips = { map: new Map(), order: '' });
  const seen = new Set();
  for (const it of items) {
    seen.add(it.id);
    let c = st.map.get(it.id);
    if (!c) {
      const node = document.createElement(it.tag || 'span');
      if (it.tag === 'button') node.type = 'button';
      if (it.act) node.dataset.act = it.act;
      if (it.title) node.title = it.title;
      let kEl = null;
      let bEl = null;
      if (it.text == null && it.html == null) {
        kEl = document.createElement('span');
        kEl.className = 'k';
        bEl = document.createElement('b');
        node.append(kEl, bEl);
      }
      c = { node, kEl, bEl, k: null, v: null, cls: null, text: null };
      st.map.set(it.id, c);
    }
    const cls = `chip ${it.cls || ''}`;
    if (c.cls !== cls) {
      c.node.className = cls;
      c.cls = cls;
    }
    if (it.html != null) {
      if (c.v !== it.html) {
        c.node.innerHTML = it.html;
        c.v = it.html;
      }
    } else if (it.text != null) {
      if (c.text !== it.text) {
        c.node.textContent = it.text;
        c.text = it.text;
      }
    } else {
      if (c.k !== it.k) {
        c.kEl.textContent = it.k;
        c.k = it.k;
      }
      if (c.v !== it.v) {
        c.bEl.innerHTML = it.v;
        c.v = it.v;
      }
    }
  }
  for (const [id, c] of st.map) if (!seen.has(id)) {
    c.node.remove();
    st.map.delete(id);
  }
  const order = items.map((x) => x.id).join('|');
  if (order !== st.order) {
    st.order = order;
    el.replaceChildren(...items.map((x) => st.map.get(x.id).node));
  }
}

// ---- 前進・後進のレバー（R15）: drag the knob or tap a notch; up is ahead, down is astern ----
/** 縦持ちの「段」の一覧（PLAN_R11 段1）: opens above the 段 button, a tap on a step sets the lever there (the same throttleSet), a press outside closes it. */
function closeThrottleMenu() {
  const m = $('throttleMenu');
  if (m) m.hidden = true;
}
function toggleThrottleMenu() {
  const m = $('throttleMenu');
  const v = app.voyage;
  if (!v || !m) return;
  if (!m.hidden) {
    closeThrottleMenu();
    return;
  }
  const model = BOATS[v.modelId];
  const n = model.throttleNames.length;
  m.innerHTML = model.throttleNames
    .map((name, i) => ({ name, i }))
    .reverse()
    .map(({ name, i }) => `<button type="button" role="menuitem" class="${i === v.boat.throttle ? 'on' : ''}${i === model.steps.stop ? ' neutral' : ''}" data-act="throttleSet" data-step="${i}">${i === model.steps.stop ? '中立' : name}</button>`)
    .join('');
  m.hidden = false;
  const r = $('throttleName').getBoundingClientRect();
  const h = m.getBoundingClientRect().height || n * 44;
  m.style.left = `${Math.max(4, Math.min(window.innerWidth - m.getBoundingClientRect().width - 4, r.left + r.width / 2 - m.getBoundingClientRect().width / 2))}px`;
  m.style.top = `${Math.max(4, r.top - h - 6)}px`;
}
document.addEventListener('pointerdown', (ev) => {
  const m = $('throttleMenu');
  if (m && !m.hidden && !ev.target.closest('#throttleMenu') && !ev.target.closest('#throttleName')) closeThrottleMenu();
}, true);

let leverModel = null;
function buildLever(model) {
  if (leverModel === model.id) return;
  leverModel = model.id;
  leverShown = null;
  const n = model.throttleNames.length;
  // top = full ahead … neutral … astern at the bottom
  $('leverNotches').innerHTML = model.throttleNames
    .map((name, i) => ({ name, i }))
    .reverse()
    .map(({ name, i }) => `<button type="button" class="lever-notch${i === model.steps.stop ? ' neutral' : ''}${i < model.steps.stop ? ' astern' : ''}" data-act="throttleSet" data-step="${i}" style="top:${((n - 1 - i) / (n - 1)) * 100}%"><span>${i === model.steps.stop ? '中立' : name}</span></button>`)
    .join('');
}
let leverShown = null;
function updateLever(v, model) {
  buildLever(model);
  const n = model.throttleNames.length;
  const t = v.boat.throttle;
  if (leverShown === `${model.id}:${t}`) return; // touch the page only when it changes
  leverShown = `${model.id}:${t}`;
  $('leverKnob').style.top = `${((n - 1 - t) / (n - 1)) * 100}%`;
  $('lever').setAttribute('aria-valuenow', String(t));
  $('lever').classList.toggle('astern', t < model.steps.stop);
  $('lever').classList.toggle('ahead', t > model.steps.stop);
  for (const b of $('leverNotches').children) b.classList.toggle('on', Number(b.dataset.step) === t);
}
/** Which notch a point on the lever is nearest (for dragging). */
function leverStepAt(clientY) {
  const v = app.voyage;
  if (!v) return null;
  const model = BOATS[v.modelId];
  const r = $('lever').getBoundingClientRect();
  const n = model.throttleNames.length;
  const u = Math.max(0, Math.min(1, (clientY - r.top) / Math.max(1, r.height)));
  return n - 1 - Math.round(u * (n - 1));
}
let leverDrag = null;
$('lever').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.lever-notch')) return; // a tap on a notch is a click
  leverDrag = e.pointerId;
  try {
    $('lever').setPointerCapture(e.pointerId);
  } catch {
    /* synthetic event: no capture */
  }
  e.preventDefault();
});
$('lever').addEventListener('pointermove', (e) => {
  if (leverDrag !== e.pointerId) return;
  const v = app.voyage;
  const step = leverStepAt(e.clientY);
  if (v && step != null && step !== v.boat.throttle) {
    const r = setHelm(v, { throttle: step });
    if (!r.ok) {
      toast(r.reason);
      leverDrag = null;
    }
    updateHudStatic();
  }
});
const leverUp = (e) => {
  if (leverDrag === e.pointerId) leverDrag = null;
};
$('lever').addEventListener('pointerup', leverUp);
$('lever').addEventListener('pointercancel', leverUp);

let rudderShown = null;
/** The lever's knob and the rudder angle, as the boat has them now (also under the autopilot). */
function updateHelmGauges(v, model = BOATS[v.modelId]) {
  updateLever(v, model);
  const rud = Math.max(-1, Math.min(1, v.boat.rudder || 0));
  if (rud === rudderShown) return;
  rudderShown = rud;
  const ri = $('rudderInd');
  ri.style.left = rud < 0 ? `${50 + rud * 50}%` : '50%';
  ri.style.width = `${Math.abs(rud) * 50}%`;
}

function updateHudStatic() {
  $('btnSound').innerHTML = soundButton();
  const v = app.voyage;
  if (!v || app.screen !== 'sea') return;
  const model = BOATS[v.modelId];
  $('throttleLabel').textContent = model.throttleNames[v.boat.throttle];
  $('throttleName').textContent = v.boat.throttle === model.steps.stop ? '中立' : model.throttleNames[v.boat.throttle];
  updateHelmGauges(v, model);
  const op = $('btnOp');
  if (isLonglining(v)) {
    op.innerHTML = v.op.kind === 'set' ? '投縄中…' : '揚げ縄中…';
    op.disabled = true;
  } else if (isOperating(v)) {
    op.innerHTML = v.op.state === 'stopping' ? '回収中…' : `${hudMode().port ? '終了' : '回収・終了'}<kbd>Space</kbd>`; // (short upright, so the row of buttons stays on one line)
    op.disabled = v.op.state === 'stopping';
  } else if (v.method === 'longline') {
    op.innerHTML = lineInWater(v) ? '揚げ縄<kbd>Space</kbd>' : '投縄開始<kbd>Space</kbd>';
    op.disabled = false;
  } else {
    op.innerHTML = '操業開始<kbd>Space</kbd>';
    op.disabled = false;
  }
  const troll = v.method === 'troll' || isTrolling(v);
  const ll = v.method === 'longline' || isLonglining(v);
  $('btnRedrift').disabled = troll || ll || !(isOperating(v) || v.logs.length);
  $('btnMethod').innerHTML = `${METHODS[isOperating(v) ? v.op.methodId : v.method].name}<kbd>T</kbd>`;
  $('btnMethod').disabled = isOperating(v) || availableMethods(v).length < 2;
  $('btnClearRoute').hidden = !(troll || (ll && !lineInWater(v)) || v.plannedRoute.length);
  const routing = !!(v.autopilot && v.autopilot.kind === 'route');
  $('btnRoute').hidden = !(v.plannedRoute.length || routing) || isTrolling(v) || isLonglining(v);
  $('btnRoute').innerHTML = routing ? '航路で移動中…' : '航路で移動<kbd>G</kbd>';
  $('btnRoute').disabled = routing;
  const soaking = soakingLines(v).length > 0;
  $('btnHaul').hidden = !soaking || (v.method === 'longline' && !isOperating(v));
  $('btnHaul').innerHTML = v.autopilot && v.autopilot.kind === 'haul' ? 'ブイへ移動中…' : '揚げ縄<kbd>L</kbd>';
  $('helmGroup').hidden = false;
  const bp = $('btnPort');
  bp.innerHTML = v.autopilot && v.autopilot.kind === 'return' ? '帰港中…' : `${nearPort(v) ? '入港' : '帰港'}<kbd>H</kbd>`;
  const compact = hudMode().land; // 横持ち: short labels so the buttons fit on one line
  $('btnSpeed').textContent = compact ? `×${TIME.USER_MULT[app.speedIdx]}` : `速さ×${TIME.USER_MULT[app.speedIdx]}`;
  $('btnPause').textContent = app.paused ? '再開' : compact ? '停止' : '一時停止';
  $('btnPause').classList.toggle('active', app.paused);
  // the instrument layout (phone held sideways) always shows the sounder and the sonar: say so here too, or the panels
  // would blink off between two layout passes
  const instOn = hudMode().inst;
  $('sounderPanel').hidden = !(app.sounderOpen || instOn);
  $('sounderOpen').hidden = app.sounderOpen || instOn;
  $('chartPanel').classList.toggle('big', app.chartBig);
  $('chartFoot').hidden = !app.chartBig;
  if (!app.chartBig) $('chartTitle').textContent = app.narrowHeads && app.narrowHeads.chart ? '海図' : '海図（GPSプロッター）';
  $('chartToggle').textContent = app.chartBig ? '閉じる' : '拡大';
  $('sounderTitle').textContent = app.narrowHeads && app.narrowHeads.sounder ? '魚探' : EQUIPMENT[v.equip.sounderId].name;
  $('btnSonar').hidden = !v.sonar || instOn; // the instrument layout always shows the sonar
  $('sonarPanel').hidden = !(v.sonar && (app.sonarOpen || instOn));
  if (v.sonar) {
    $('sonarRange').textContent = `${v.sonar.range}m`;
    $('sonarTilt').textContent = `${v.sonar.tilt}°`;
    $('sonarStep').textContent = `刻${v.sonar.stepDeg}°`;
    $('sonarGain').textContent = `G${v.sonar.gainStep}`;
    $('sonarSector').textContent = v.sonar.sector >= 360 ? '全周' : v.sonar.sector >= 168 ? '半周' : '扇形';
    $('sonarTrainL').disabled = $('sonarTrainR').disabled = v.sonar.sector >= 360; // (turning the sector means something only when it is narrowed)
  }
  {
    const ss = app.sounderSet;
    $('sounderGain').textContent = `G${ss.gain}`;
    $('sounderAuto').classList.toggle('hit', ss.rangeMode === 'auto');
    $('sounderSpeed').textContent = `送×${ss.speed}`;
    $('sounderWl').classList.toggle('hit', ss.wl);
    $('sounderZoom').textContent = `拡大 ${{ off: '切', bl: '底追', bz: '底拡', mz: '部分' }[ss.zoom]}`;
    $('sounderZoom').classList.toggle('hit', ss.zoom !== 'off');
    $('sounderSpan').textContent = `幅${ss.span}`;
    $('sounderFreq').hidden = !v.equip.sounder.low; // (only a two-frequency sounder has one to turn)
    $('sounderFreq').textContent = { main: '高', low: '低', dual: '併記' }[ss.freq];
    $('sounderFreq').classList.toggle('hit', ss.freq !== 'main');
    $('sounderMzUp').disabled = $('sounderMzDown').disabled = ss.zoom !== 'mz'; // (the start of the part zoom matters only there)
  }
  const sideCap = !!v.equip.sounder.side;
  $('sideToggle').hidden = !sideCap;
  $('sideToggle').textContent = app.sideOpen ? '真下' : '左右';
  $('sideview').hidden = !(sideCap && app.sideOpen);
  $('sounder').hidden = sideCap && app.sideOpen;
}

/**
 * Place the HUD for the device and situation. While operating ("op-mode") the
 * sounder grows and the operation panel gets the free space; on phones the
 * chart is tucked away behind a button. The operation panel is fitted into
 * the free band so it never covers the controls.
 */
// The window's size is read once when it changes: reading innerWidth/innerHeight in the middle of a frame (after the HUD was
// written) makes the browser lay the page out on the spot, and the HUD asks several times a frame.
let viewW = window.innerWidth;
let viewH = window.innerHeight;
function readViewport() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  app.isPhone = viewW <= 900 || viewH <= 520; // (the same test as the CSS's phone media query)
  app.phoneLand = viewH <= 520 && viewW > viewH; // (a phone held sideways: the port page has no room for 今の目標)
}
window.addEventListener('resize', readViewport);
window.addEventListener('orientationchange', readViewport);
function hudMode() {
  const W = viewW;
  const H = viewH;
  const land = H <= 520 && W > H;
  const port = !land && W <= 900 && H >= W;
  const opMode = !!(app.voyage && isOperating(app.voyage));
  // 横持ちのスマホ（R06）: the chart, the sounder and the sonar side by side, unless the player looks at the sea
  const inst = land && !app.seaView;
  // the chart stays on screen while operating too (it shares the top row with the sounder)
  return { land, port, opMode, tuck: false, inst };
}

/** Lay the HUD out; the operation panel keeps where it was scrolled (the layout resets its size, which would send it to the top). */
function layoutHud() {
  readViewport(); // a layout pass is the one place that may ask the browser for the size
  phoneSpec = null;
  if (phoneEdit && phoneKindNow() !== phoneEdit.kind) endPhoneEdit(); // (turned the phone, or the view changed: the edit ends)
  // a narrow window head (under 220 px) writes the short names (PLAN_R11 段1); measured from the last layout, here only
  const nh = { chart: $('chartPanel').offsetWidth > 0 && $('chartPanel').offsetWidth < 220, sounder: $('sounderPanel').offsetWidth > 0 && $('sounderPanel').offsetWidth < 220 };
  if (!app.narrowHeads || app.narrowHeads.chart !== nh.chart || app.narrowHeads.sounder !== nh.sounder) {
    app.narrowHeads = nh;
    if (app.voyage && app.screen === 'sea') updateHudStatic();
  }
  const op = $('opPanel');
  const top = op.scrollTop;
  layoutHudNow();
  if (top) op.scrollTop = top;
  chartLayoutChanged();
}

function layoutHudNow() {
  const hud = $('hud');
  const op = $('opPanel');
  const msgs = $('msgs');
  const top = $('hudTop');
  const { land, port, opMode, tuck, inst } = hudMode();
  // on phones the sonar takes the chart's place while it is open
  const sonarUp = !!(app.voyage && app.voyage.sonar && app.sonarOpen);
  hud.classList.toggle('op-mode', opMode);
  hud.classList.toggle('phone-land', land);
  hud.classList.toggle('phone-port', port);
  hud.classList.toggle('inst', inst);
  if (land || port) {
    hud.classList.remove('ws');
    app.seaCenter = null;
    if (scene) scene.setCenter(null);
    $('toast').style.top = $('toast').style.bottom = '';
  }
  $('btnSeaView').hidden = !land;
  // 横持ち: the less used buttons fold away behind 「その他」
  $('btnMore').hidden = !(land || port);
  $('btnLayout').hidden = land || port ? !phoneKindNow() : false;
  $('btnWatch').hidden = land || port;
  $('btnWatch').classList.toggle('active', !!app.watch && !land && !port);
  hud.classList.toggle('more-open', (land || port) && !!app.moreOpen);
  $('btnSeaView').textContent = app.seaView ? '計器' : '海を見る';
  hud.classList.toggle('chart-mode', !!app.chartBig);
  if (!(port && opMode)) hud.classList.remove('port-fish');
  if (!app.chartBig) hud.classList.remove('chart-split');
  $('chartSmallIn').hidden = $('chartSmallOut').hidden = !!app.chartBig;
  document.body.classList.toggle('chart-open', !!app.chartBig && app.screen === 'sea');
  $('chartPanel').hidden = tuck || (sonarUp && (land || port) && !app.chartBig && !inst);
  if (inst && app.voyage) {
    // every instrument on: the sounder, and the sonar when one is fitted
    $('sounderPanel').hidden = false;
    $('sounderOpen').hidden = true;
    $('sonarPanel').hidden = !app.voyage.sonar;
  }
  for (const id of ['chartPanel', 'sounderPanel', 'sonarPanel']) {
    const el = $(id);
    el.style.left = el.style.top = el.style.width = el.style.height = el.style.right = el.style.bottom = el.style.zIndex = '';
  }
  for (const c of [$('chart'), $('sounder'), $('sideview'), $('sonar')]) c.style.width = c.style.height = '';
  $('lever').style.height = '';
  $('helmGroup').querySelector('.helm-mid').style.top = $('helmGroup').querySelector('.helm-mid').style.bottom = '';
  for (const el of [op, msgs, top]) el.style.top = el.style.bottom = el.style.maxHeight = el.style.left = el.style.width = '';
  top.style.right = top.style.transform = top.style.maxWidth = top.style.minWidth = '';
  top.classList.remove('over');
  $('sounderOpen').style.top = $('sounderOpen').style.right = '';
  $('boatHandle').hidden = !layoutEdit;
  const appR = $('app').getBoundingClientRect();
  const ctl = $('controls').getBoundingClientRect();
  $('hud').style.setProperty('--ctl-h', `${Math.round(ctl.height)}px`); // (the 「その他」 list opens just above the controls)
  const rel = (y) => y - appR.top;
  const aboveControls = appR.bottom - ctl.top + 6;
  if (!land && !port) {
    layoutWorkspacePC(appR, ctl);
    return;
  }
  // chart mode: the enlarged chart takes the space between the status chips and the controls
  const cp = $('chartPanel');
  if (app.chartBig) {
    const phone = land || port;
    const topY = phone ? 4 : rel(top.getBoundingClientRect().bottom) + 6;
    const sndEl = $('sounderPanel');
    // landscape phone: the lever keeps its column at the right edge
    const right = !phone && !sndEl.hidden ? appR.right - sndEl.getBoundingClientRect().left + 8 : land ? 112 : phone ? 4 : 8;
    cp.style.top = `${topY}px`;
    cp.style.bottom = `${aboveControls}px`;
    cp.style.left = phone ? '4px' : '8px';
    cp.style.right = `${right}px`;
    // phones: the sounder (and the sonar) stay on screen beside / under the enlarged chart (R9 5c)
    if (phone) {
      const gap = 4;
      const availW = appR.width - 4 - right;
      const availH = appR.height - 4 - aboveControls;
      const sd = $('sounderPanel');
      const sn = $('sonarPanel');
      const showSd = !sd.hidden;
      const showSn = !sn.hidden;
      const head = (el) => (el.querySelector('.panel-head') ? el.querySelector('.panel-head').getBoundingClientRect().height : 22);
      const put = (el, l, t, w, h) => {
        el.style.left = `${l}px`;
        el.style.top = `${t}px`;
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        el.style.right = el.style.bottom = 'auto';
      };
      let chartBox;
      let sdBox = null;
      let snBox = null;
      if (land) {
        const others = (showSd ? 1 : 0) + (showSn ? 1 : 0);
        const chartW = others ? Math.round(availW * 0.56) : availW;
        chartBox = [4, 4, chartW, availH];
        const restW = availW - chartW - gap;
        if (showSd && showSn) {
          const sdW = Math.round(restW * 0.58);
          sdBox = [4 + chartW + gap, 4, sdW, availH];
          snBox = [4 + chartW + gap + sdW + gap, 4, restW - sdW - gap, availH];
        } else if (showSd) sdBox = [4 + chartW + gap, 4, restW, availH];
        else if (showSn) snBox = [4 + chartW + gap, 4, restW, availH];
      } else {
        const others = showSd || showSn;
        const chartH = others ? Math.round(availH * 0.6) : availH;
        chartBox = [4, 4, availW, chartH];
        const rowTop = 4 + chartH + gap;
        const rowH = availH - chartH - gap;
        if (showSd && showSn) {
          const half = Math.round((availW - gap) / 2);
          sdBox = [4, rowTop, half, rowH];
          snBox = [4 + half + gap, rowTop, availW - half - gap, rowH];
        } else if (showSd) sdBox = [4, rowTop, availW, rowH];
        else if (showSn) snBox = [4, rowTop, availW, rowH];
      }
      put(cp, ...chartBox);
      hud.classList.toggle('chart-split', !!(sdBox || snBox));
      if (sdBox) {
        put(sd, ...sdBox);
        const h = Math.max(40, sdBox[3] - head(sd) - 12);
        for (const c of [$('sounder'), $('sideview')]) {
          c.style.width = `${sdBox[2] - 12}px`;
          c.style.height = `${h}px`;
        }
      }
      if (snBox) {
        put(sn, ...snBox);
        const side = Math.max(40, Math.min(snBox[2] - 12, snBox[3] - head(sn) - 12));
        $('sonar').style.width = `${side}px`;
        $('sonar').style.height = `${side}px`;
      }
    }
    // PC: the sonar gets its own column between the chart and the sounder column (the chart gives the room up)
    const sp = $('sonarPanel');
    if (!phone && !sp.hidden) {
      const sw = sp.getBoundingClientRect().width || 256;
      sp.style.left = 'auto';
      sp.style.right = `${right}px`;
      sp.style.top = `${topY}px`;
      cp.style.right = `${right + sw + 8}px`;
    }
  } else cp.style.top = cp.style.bottom = cp.style.left = cp.style.right = '';
  // the guide card: under the status chips (PC, landscape), just above the messages on a portrait phone
  const gd = $('guide');
  // portrait phone: while the first-time guide is up it takes the messages' place (the latest line is in the chart's footer)
  hud.classList.toggle('guide-up', !gd.hidden && port);
  if (!gd.hidden) {
    gd.style.top = gd.style.bottom = '';
    if (port) {
      gd.style.bottom = `${appR.bottom - ctl.top + 6}px`;
    } else if (land) {
      // just above the controls, never over them
      gd.style.bottom = `${aboveControls}px`;
    }
    else gd.style.top = `${rel(top.getBoundingClientRect().bottom) + 6}px`;
  }
  const snd = ($('sounderPanel').hidden ? $('sounderOpen') : $('sounderPanel')).getBoundingClientRect();
  if (!land && !port) {
    msgs.style.bottom = `${aboveControls + 4}px`; // above the helm (the lever makes it taller)
    if (opMode || !op.hidden) {
      op.style.top = `${rel(snd.bottom) + 8}px`;
      op.style.maxHeight = `${Math.max(80, ctl.top - snd.bottom - 20)}px`;
    }
    return;
  }
  if (land) {
    // the lever: its own column at the right edge (right thumb), from the top to just above the controls
    const mid = $('helmGroup').querySelector('.helm-mid');
    mid.style.top = '4px';
    mid.style.bottom = `${appR.bottom - ctl.top + 4}px`;
    $('lever').style.height = `${Math.max(90, ctl.top - appR.top - 26)}px`;
  }
  if (inst && !app.chartBig) {
    layoutInstruments(appR, ctl);
    return;
  }
  msgs.style.bottom = `${aboveControls}px`;
  if (land) {
    if (opMode) {
      // operation panel: the whole left column; messages next to it
      op.style.top = '4px';
      op.style.bottom = `${aboveControls}px`;
      op.style.maxHeight = 'none';
      const left = op.getBoundingClientRect().right - appR.left + 8;
      msgs.style.left = `${left}px`;
      msgs.style.width = `${Math.max(120, snd.left - appR.left - left - 8)}px`;
    } else {
      op.style.top = 'auto';
      op.style.bottom = `${aboveControls}px`;
      op.style.maxHeight = `${Math.max(50, ctl.top - snd.bottom - 12)}px`;
    }
    return;
  }
  // portrait phone while fishing: the sounder on top, the operation panel in the middle, the chart (and sonar) below, the chips above all
  hud.classList.toggle('port-fish', port && opMode && !app.chartBig);
  if (port && opMode && !app.chartBig) {
    layoutPortraitFish(appR, ctl);
    return;
  }
  // portrait phone: chips under the chart and sounder (op-mode) or under the panels
  if (opMode) top.style.top = `${rel(Math.max(snd.bottom, $('chartPanel').getBoundingClientRect().bottom)) + 6}px`;
  const tb = top.getBoundingClientRect();
  let msgTop = msgs.childElementCount && !hud.classList.contains('guide-up') ? msgs.getBoundingClientRect().top : ctl.top;
  if (!$('guide').hidden) msgTop = Math.min(msgTop, $('guide').getBoundingClientRect().top); // (the first-time guide is not laid over the operation panel)
  op.style.bottom = 'auto';
  op.style.top = `${rel(tb.bottom) + 6}px`;
  op.style.maxHeight = `${Math.max(60, msgTop - tb.bottom - 12)}px`;
}

/**
 * 縦持ちのスマホで操業中の並べ方（PLAN_R10 段2、UX §12.4「釣る」）: the operation panel used to be left with the few pixels the chart and the
 * sounder did not take. Now: the chips on top, then the sounder (30% of the room), the operation panel (42%) and, below, the chart
 * with the sonar beside it (28%). The messages step aside (the guide, when it is up, takes the strip above the controls).
 */
function layoutPortraitFish(appR, ctl) {
  const gap = 4;
  const top = $('hudTop');
  const op = $('opPanel');
  top.style.top = `${gap}px`;
  top.style.left = `${gap}px`;
  top.style.right = `${gap}px`;
  const topH = top.getBoundingClientRect().height;
  const gd = $('guide');
  const gdH = phoneEdit && phoneEdit.gdH != null ? phoneEdit.gdH : gd.hidden ? 0 : gd.getBoundingClientRect().height + gap; // (while editing the guide is hidden, but its room stays so the slots match the saved layout)
  const y0 = gap + topH + gap;
  const H = Math.max(120, ctl.top - appR.top - gap - y0 - gdH);
  const W = appR.width - gap * 2;
  // the player's slots and shares (PLAN_R11 段2); the defaults are the numbers of before: sounder 28%, operation 48%, chart | sonar below
  const lay = phoneEdit && phoneEdit.kind === 'portFish' ? phoneEdit.lay : loadPhoneLayout('portFish');
  const head = (el) => (el.querySelector('.panel-head') ? el.querySelector('.panel-head').getBoundingClientRect().height : 22);
  const put = (el, l, t, w, h) => {
    el.style.left = `${l}px`;
    el.style.top = `${t}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.right = el.style.bottom = 'auto';
    el.style.maxHeight = 'none';
  };
  const who = { sounder: $('sounderPanel'), op, chart: $('chartPanel'), sonar: $('sonarPanel') };
  who.chart.hidden = false;
  const fit = (name, w, h) => {
    const el = who[name];
    if (name === 'sounder') {
      for (const c of [$('sounder'), $('sideview')]) {
        c.style.width = `${w - 12}px`;
        c.style.height = `${Math.max(40, h - head(el) - 12)}px`;
      }
    } else if (name === 'chart') {
      $('chart').style.width = `${w - 12}px`;
      $('chart').style.height = `${Math.max(40, h - head(el) - 12)}px`;
    } else if (name === 'sonar') {
      const side = Math.max(40, Math.min(w - 12, h - head(el) - 12));
      $('sonar').style.width = `${side}px`;
      $('sonar').style.height = `${side}px`;
    }
  };
  const shown = (name) => !who[name].hidden;
  const spec = { kind: 'portFish', slots: [], dividers: [], geom: { appLeft: appR.left, appTop: appR.top, y0, H, W, gap } };
  let y = y0;
  const topShown = shown(lay.slots.top);
  const midShown = shown(lay.slots.mid);
  if (topShown) {
    const h = Math.max(60, Math.round(H * lay.rows[0] - gap));
    put(who[lay.slots.top], gap, y, W, h);
    fit(lay.slots.top, W, h);
    spec.slots.push({ slot: 'top', name: lay.slots.top, l: gap, t: y, w: W, h });
    y += h + gap;
    spec.dividers.push({ id: 'rows0', axis: 'y', pos: y - gap / 2, l: gap, t: y - gap / 2, w: W, h: 0 });
  }
  if (midShown) {
    const h = Math.max(60, Math.round(H * lay.rows[1] - gap));
    put(who[lay.slots.mid], gap, y, W, h);
    fit(lay.slots.mid, W, h);
    spec.slots.push({ slot: 'mid', name: lay.slots.mid, l: gap, t: y, w: W, h });
    y += h + gap;
    spec.dividers.push({ id: 'rows1', axis: 'y', pos: y - gap / 2, l: gap, t: y - gap / 2, w: W, h: 0 });
  }
  const rowH = Math.max(60, ctl.top - appR.top - gap - y - gdH);
  const blOn = shown(lay.slots.bl);
  const brOn = shown(lay.slots.br);
  const bothOn = blOn && brOn;
  const cW = bothOn ? Math.round((W - gap) * lay.split) : W;
  if (blOn) {
    put(who[lay.slots.bl], gap, y, cW, rowH);
    fit(lay.slots.bl, cW, rowH);
    spec.slots.push({ slot: 'bl', name: lay.slots.bl, l: gap, t: y, w: cW, h: rowH });
  }
  if (brOn) {
    const x = bothOn ? gap + cW + gap : gap;
    const w = bothOn ? W - cW - gap : W;
    put(who[lay.slots.br], x, y, w, rowH);
    fit(lay.slots.br, w, rowH);
    spec.slots.push({ slot: 'br', name: lay.slots.br, l: x, t: y, w, h: rowH });
  }
  if (bothOn) spec.dividers.push({ id: 'split', axis: 'x', pos: gap + cW + gap / 2, l: gap + cW + gap / 2, t: y, w: 0, h: rowH });
  // (the dividers between rows only show when the row above them is there)
  spec.geom.topShown = topShown;
  phoneSpec = spec;
  drawPhoneEdit();
}

// ---------------------------------------------------------------- 配置を変える (PC, PLAN_R9 段8)
// The sea stops; each window gets a frame and a grip. Drag a window by its title (or anywhere on the messages and the operation
// panel), resize it by the grip; positions snap to an 8 px grid and stay inside the workspace; one that is too small is held at its
// minimum. 保存 keeps it for this preset (探す／釣る／海図を大きく); a layout with windows over each other asks first.
/**
 * スマホの配置変更（PLAN_R11 段2）: only the slots can be swapped and the dividers moved (no free dragging, which would be mixed up with the
 * chart's taps and long presses). The two views the JS places by hand: 縦持ちの操業中 (portFish) and 横持ちの計器 (landInst).
 */
let phoneEdit = null; // {kind, lay, wasPaused}
let phoneSpec = null; // what the last layout placed: {kind, slots:[{slot, name, l, t, w, h}], dividers:[{id, axis, pos, l, t, w, h}], geom}
let phoneDrag = null;
const PHONE_NAMES = { chart: '海図', sounder: '魚探', sonar: 'ソナー', op: '操業' };

/** Which hand-placed phone view is on screen now (null when none is). */
function phoneKindNow() {
  const hm = hudMode();
  if (hm.port && hm.opMode && !app.chartBig) return 'portFish';
  if (hm.inst && !app.chartBig) return 'landInst';
  return null;
}

function startPhoneEdit(kind) {
  phoneEdit = { kind, lay: loadPhoneLayout(kind), wasPaused: app.paused };
  { const g = $('guide'); phoneEdit.gdH = g.hidden ? 0 : g.getBoundingClientRect().height + 4; }
  app.paused = true;
  $('hud').classList.add('phone-editing');
  document.body.classList.add('phone-edit-on');
  const bar = document.createElement('div');
  bar.id = 'editBar';
  bar.className = kind === 'landInst' ? 'edit-bar phone land' : 'edit-bar phone';
  bar.innerHTML = `<b>配置を変える</b><span class="note">仕切りをドラッグ／区画の名前で入れ替え（海は止まっています）</span>
    <button type="button" class="btn small primary" data-act="layoutSave">保存</button><button type="button" class="btn small" data-act="layoutReset">既定に戻す</button><button type="button" class="btn small" data-act="layoutCancel">やめる</button>`;
  document.body.appendChild(bar);
  layoutDirty = true;
  layoutHud();
}

function endPhoneEdit() {
  if (!phoneEdit) return;
  app.paused = phoneEdit.wasPaused;
  phoneEdit = null;
  phoneDrag = null;
  $('hud').classList.remove('phone-editing');
  document.body.classList.remove('phone-edit-on');
  const bar = $('editBar');
  if (bar) bar.remove();
  const layer = $('phoneEditLayer');
  if (layer) layer.remove();
  layoutDirty = true;
  layoutHud();
}

/** Draw the slot choosers and the dividers over what the last layout placed (only while editing). */
function drawPhoneEdit() {
  let layer = $('phoneEditLayer');
  if (!phoneEdit || !phoneSpec || phoneSpec.kind !== phoneEdit.kind) {
    if (layer) layer.remove();
    return;
  }
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'phoneEditLayer';
    $('hud').appendChild(layer);
  }
  const g = phoneSpec.geom;
  const presentNames = phoneSpec.slots.map((sl) => sl.name);
  let html = '';
  for (const sl of phoneSpec.slots) {
    const opts = presentNames
      .map((n) => `<button type="button" class="slot-opt${n === sl.name ? ' on' : ''}" data-slotpick="${sl.slot}" data-name="${n}">${PHONE_NAMES[n]}</button>`)
      .join('');
    html += `<div class="slot-edit" style="left:${sl.l}px;top:${sl.t}px;width:${sl.w}px;height:${sl.h}px"><div class="slot-pick">${sl.h >= 110 ? '<span>この区画に出す</span>' : ''}<div class="slot-opts">${opts}</div></div></div>`;
  }
  for (const d of phoneSpec.dividers) {
    if (d.axis === 'y') html += `<div class="slot-div y" data-id="${d.id}" style="left:${d.l}px;top:${d.pos - 18}px;width:${d.w}px;height:36px"><i></i></div>`;
    else html += `<div class="slot-div x" data-id="${d.id}" style="left:${d.pos - 18}px;top:${d.t}px;width:36px;height:${d.h}px"><i></i></div>`;
  }
  layer.innerHTML = html;
  const eb = $('editBar');
  if (eb && eb.classList.contains('land')) {
    const r = Math.max(0, ...[...layer.querySelectorAll('.slot-edit')].map((e) => e.getBoundingClientRect().right));
    eb.style.left = `${Math.round(r + 6)}px`;
  }
  void g;
}

document.addEventListener('pointerdown', (ev) => {
  if (!phoneEdit) return;
  const d = ev.target.closest && ev.target.closest('.slot-div');
  if (!d) return;
  ev.preventDefault();
  phoneDrag = { id: d.dataset.id };
  // the built-in column widths become the player's own at the first move (the shares of what is on screen)
  if (phoneEdit.kind === 'landInst' && !phoneEdit.lay.widths && phoneSpec) {
    const w = [0.1, 0.1, 0.1, 0.1];
    for (const c of phoneSpec.geom.present) w[c.i] = c.w / phoneSpec.geom.avail;
    phoneEdit.lay.widths = w;
  }
});
document.addEventListener('pointermove', (ev) => {
  if (!phoneDrag || !phoneEdit || !phoneSpec) return;
  const g = phoneSpec.geom;
  const lay = phoneEdit.lay;
  const id = phoneDrag.id;
  if (phoneEdit.kind === 'portFish') {
    const yy = ev.clientY - g.appTop - g.y0 + g.gap / 2;
    if (id === 'rows0') lay.rows[0] = clampShare(yy / g.H, g.H, 0.85 - lay.rows[1]);
    else if (id === 'rows1') {
      const base = g.topShown ? lay.rows[0] : 0;
      lay.rows[1] = clampShare(yy / g.H - base, g.H, 0.85 - base);
    } else if (id === 'split') lay.split = clampShare((ev.clientX - g.appLeft - g.gap * 1.5) / (g.W - g.gap), g.W - g.gap, 0.7);
  } else {
    const dv = phoneSpec.dividers.find((x) => x.id === id);
    if (!dv) return;
    const sa = phoneSpec.slots.find((x) => x.slot === String(dv.a));
    const sum = lay.widths[dv.a] + lay.widths[dv.b];
    const px = ev.clientX - g.appLeft - sa.l - g.gap / 2;
    const minShare = Math.max(0.1, 60 / g.avail);
    lay.widths[dv.a] = Math.max(minShare, Math.min(sum - minShare, px / g.avail));
    lay.widths[dv.b] = sum - lay.widths[dv.a];
  }
  layoutDirty = true;
  layoutHud();
});
for (const evName of ['pointerup', 'pointercancel']) document.addEventListener(evName, () => { phoneDrag = null; });
// choosing what a slot shows: the chosen window swaps places with the one that is there now
document.addEventListener('click', (ev) => {
  const b = phoneEdit && ev.target.closest && ev.target.closest('[data-slotpick]');
  if (!b) return;
  ev.preventDefault();
  ev.stopPropagation();
  const lay = phoneEdit.lay;
  if (phoneEdit.kind === 'portFish') lay.slots = swapInto(lay.slots, b.dataset.slotpick, b.dataset.name);
  else lay.cols = swapInto(lay.cols, Number(b.dataset.slotpick), b.dataset.name);
  layoutDirty = true;
  layoutHud();
}, true);

let layoutEdit = null; // {preset, panels: {name: [x, y, w, h] in %}, wasPaused}
const EDIT_PANELS = { chart: 'chartPanel', sonar: 'sonarPanel', sounder: 'sounderPanel', op: 'opPanel', msgs: 'msgs' };
const PANEL_NAMES = { chart: '海図', sonar: 'ソナー', sounder: '魚探', op: '操業' };

/** The PC windows on screen now (in the layout edit the messages always count, so they can be placed even when empty). */
function presentPanels(forEdit = false) {
  const p = [];
  if (!$('chartPanel').hidden) p.push('chart');
  if (!$('sonarPanel').hidden) p.push('sonar');
  if (!$('sounderPanel').hidden) p.push('sounder');
  if (!$('opPanel').hidden) p.push('op');
  if (forEdit || $('msgs').childElementCount) p.push('msgs');
  return p;
}

function startLayoutEdit() {
  const hm = hudMode();
  if (phoneEdit) return;
  if (hm.land || hm.port) {
    const kind = phoneKindNow();
    if (!kind || !app.voyage || app.screen !== 'sea') toast('配置を変えられるのは、操業中の縦持ちと、計器を並べた横持ちの画面です');
    else startPhoneEdit(kind);
    return;
  }
  if (layoutEdit || !app.voyage || app.screen !== 'sea') return;
  const preset = $('hud').dataset.preset || 'search';
  const base = loadLayout('pc', preset);
  const present = presentPanels(true);
  // the edit starts from what is on screen now (a closed window's place stays with the window that fills it)
  layoutEdit = { preset, base, present, panels: fillLayout(base, present), boat: loadBoat('pc', preset), wasPaused: app.paused };
  const closed = ['chart', 'sonar', 'sounder', 'op'].filter((k) => base[k] && !present.includes(k)).map((k) => PANEL_NAMES[k]);
  app.paused = true;
  $('hud').classList.add('editing');
  for (const id of Object.values(EDIT_PANELS)) {
    const g = document.createElement('div');
    g.className = 'ws-grip';
    g.title = '大きさを変える';
    $(id).appendChild(g);
  }
  const bar = document.createElement('div');
  bar.id = 'editBar';
  bar.className = 'edit-bar';
  bar.innerHTML = `<b>配置を変える（${{ search: '探す', fish: '釣る', chartBig: '海図を大きく', watch: '見る' }[preset] || preset}）</b><span class="note">窓の見出しをドラッグで移動、右下の角で大きさ。「船」の印か、窓のない所をドラッグすると、船の映る場所が動きます。海は止まっています。</span>${closed.length ? `<span class="note">閉じている窓（${closed.join('・')}）は、その場所を埋めている窓といっしょに動きます。</span>` : ''}
    <button type="button" class="btn small primary" data-act="layoutSave">保存</button><button type="button" class="btn small" data-act="layoutBoatCenter">船を真ん中に</button><button type="button" class="btn small" data-act="layoutReset">既定に戻す</button><button type="button" class="btn small" data-act="layoutCancel">やめる</button>`;
  document.body.appendChild(bar);
  layoutDirty = true;
  layoutHud();
}

function endLayoutEdit() {
  if (!layoutEdit) return;
  app.paused = layoutEdit.wasPaused;
  layoutEdit = null;
  $('hud').classList.remove('editing');
  for (const g of document.querySelectorAll('.ws-grip')) g.remove();
  const bar = $('editBar');
  if (bar) bar.remove();
  for (const id of Object.values(EDIT_PANELS)) $(id).classList.remove('ws-overlap');
  layoutDirty = true;
  layoutHud();
}

function commitLayoutEdit(panels) {
  saveLayout('pc', layoutEdit.preset, unfillLayout(layoutEdit.base, layoutEdit.present, panels), undefined, layoutEdit.boat);
  endLayoutEdit();
  toast('窓の配置を保存しました');
}

let layoutDrag = null;
/** Where the boat is shown now, in percent of the workspace (the middle of the screen when nothing is set). */
function boatNow() {
  if (layoutEdit.boat) return layoutEdit.boat.slice();
  const a = $('app').getBoundingClientRect();
  return [((a.width / 2 - app.ws.x) / app.ws.w) * 100, ((a.height / 2 - app.ws.y) / app.ws.h) * 100];
}
document.addEventListener('pointerdown', (ev) => {
  if (!layoutEdit || !app.ws) return;
  const t = ev.target;
  if (t.closest && t.closest('#editBar')) return;
  const grip = t.closest && t.closest('.ws-grip');
  const entry = Object.entries(EDIT_PANELS).find(([, id]) => $(id).contains(t));
  // the boat's mark, or anywhere with no window: move where the boat is shown (the sea picture stays behind everything)
  if (t.closest && (t.closest('#boatHandle') || (!entry && !t.closest('#hudTop,#controls,.modal')))) {
    ev.preventDefault();
    layoutDrag = { name: 'boat', x: ev.clientX, y: ev.clientY, start: boatNow() };
    return;
  }
  if (!entry) return;
  const [name] = entry;
  const onHead = t.closest('.panel-head') || name === 'op' || name === 'msgs';
  if (!grip && !onHead) return;
  ev.preventDefault();
  layoutDrag = { name, mode: grip ? 'size' : 'move', x: ev.clientX, y: ev.clientY, r: layoutEdit.panels[name].slice() };
  try {
    $(EDIT_PANELS[name]).setPointerCapture(ev.pointerId);
  } catch {
    /* (not every element can capture) */
  }
  $(EDIT_PANELS[name]).style.zIndex = '6'; // the one touched comes to the front
});
document.addEventListener('pointermove', (ev) => {
  if (!layoutDrag || !layoutEdit) return;
  const { w: W, h: H } = app.ws;
  const gx = (8 / W) * 100;
  const gy = (8 / H) * 100;
  const snap = (v, g) => Math.round(v / g) * g;
  const d = layoutDrag;
  const dx = ((ev.clientX - d.x) / W) * 100;
  const dy = ((ev.clientY - d.y) / H) * 100;
  if (d.name === 'boat') {
    const c = (v) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
    layoutEdit.boat = [c(d.start[0] + dx), c(d.start[1] + dy)];
    layoutDirty = true;
    layoutHud();
    return;
  }
  const [x0, y0, w0, h0] = d.r;
  const min = MIN_SIZE[d.name] || [160, 120];
  const minW = (min[0] / W) * 100;
  const minH = (min[1] / H) * 100;
  let r;
  if (d.mode === 'move') {
    r = [Math.max(0, Math.min(100 - w0, snap(x0 + dx, gx))), Math.max(0, Math.min(100 - h0, snap(y0 + dy, gy))), w0, h0];
  } else {
    r = [x0, y0, Math.max(minW, Math.min(100 - x0, snap(w0 + dx, gx))), Math.max(minH, Math.min(100 - y0, snap(h0 + dy, gy)))];
  }
  layoutEdit.panels[d.name] = r;
  layoutDirty = true;
  layoutHud();
});
for (const evName of ['pointerup', 'pointercancel']) document.addEventListener(evName, () => { layoutDrag = null; });
// while editing, a press on a window does nothing else (no route points, no marks, no button)
document.addEventListener('click', (ev) => {
  if (layoutEdit && ev.target.closest && !ev.target.closest('#editBar') && Object.values(EDIT_PANELS).some((id) => $(id).contains(ev.target))) {
    ev.preventDefault();
    ev.stopPropagation();
  }
}, true);
document.addEventListener('keydown', (ev) => {
  if (phoneEdit && ev.key === 'Escape') endPhoneEdit();
  else if (layoutEdit && ev.key === 'Escape') endLayoutEdit();
  else if (app.watch && ev.key === 'Escape') {
    app.watch = false;
    layoutDirty = true;
  }
}, true);

/**
 * PC の作業場（PLAN_R9 段5）: the windows are laid in the space between the status chips and the helm / buttons by the preset
 * (探す・釣る・海図を大きく), from the table in layout.js. None is over another; a window that is not there gives its place to its
 * neighbour. The middle (the stage) is left open for the sea picture.
 */
function layoutWorkspacePC(appR, ctl) {
  const hud = $('hud');
  const top = $('hudTop');
  const helm = $('helmGroup').getBoundingClientRect();
  const gapOuter = 8;
  // from the top of the screen: the status chips go in the widest gap the windows leave up there (PLAN_R12); when the
  // windows leave no gap wide enough (海図を大きく), the windows start under the chips, so no window's buttons are covered
  let y0 = gapOuter;
  const y1 = Math.min(ctl.top, helm.top) - appR.top - 6;
  const wsX = gapOuter;
  const wsW = appR.width - gapOuter * 2;
  let wsH = Math.max(200, y1 - y0);
  const opMode = !!(app.voyage && isOperating(app.voyage));
  const preset = layoutEdit ? layoutEdit.preset : presetFor({ chartBig: !!app.chartBig, watch: !!app.watch, operating: opMode, auto: app.autoLayout !== false });
  hud.dataset.preset = preset;
  hud.classList.add('ws');
  const present = layoutEdit ? layoutEdit.present : presentPanels(false);
  const lay0 = loadLayout('pc', preset);
  // while editing, the boxes being edited are shown as they are (they started from what was on screen, with the same gaps)
  const lay = layoutEdit ? layoutEdit.panels : fillLayout(lay0, present);
  let boxes = boxesOf(lay, wsW, wsH, 8);
  const wide = placeChips(appR, wsX, y0, boxes);
  // 「魚探を開く」 (the sounder closed) sits just under the chips: the window that fills the sounder's place may reach the top
  const tr = top.getBoundingClientRect();
  let chipsBottom = tr.bottom - appR.top;
  const so = $('sounderOpen');
  if (!so.hidden) {
    so.style.top = `${Math.round(chipsBottom + 4)}px`;
    so.style.right = `${Math.max(8, Math.round(appR.right - tr.right))}px`;
    chipsBottom += so.offsetHeight + 4;
  }
  if (!wide) {
    y0 = Math.ceil(chipsBottom) + 6;
    wsH = Math.max(200, y1 - y0);
    boxes = boxesOf(lay, wsW, wsH, 8);
  }
  app.ws = { x: wsX, y: y0, w: wsW, h: wsH };
  const place = (el, b) => {
    el.style.left = `${wsX + b.left}px`;
    el.style.top = `${y0 + b.top}px`;
    el.style.width = `${b.width}px`;
    el.style.height = `${b.height}px`;
    el.style.right = el.style.bottom = 'auto';
    el.style.maxHeight = 'none';
    el.style.transform = 'none';
  };
  const head = (el) => (el.querySelector('.panel-head') ? el.querySelector('.panel-head').getBoundingClientRect().height : 0);
  for (const [k, id] of [['chart', 'chartPanel'], ['sonar', 'sonarPanel'], ['sounder', 'sounderPanel'], ['op', 'opPanel'], ['msgs', 'msgs']]) {
    // a window the layout has no place for (見る has no chart and no sonar) is put away, and comes back with the next layout
    $(id).classList.toggle('ws-off', !boxes[k] && !!lay0[k] === false && preset === 'watch');
    if (boxes[k]) place($(id), boxes[k]);
  }
  // where the boat is shown in the sea picture behind (the middle of the screen when nothing is set)
  const boat = layoutEdit ? layoutEdit.boat : loadBoat('pc', preset);
  app.seaCenter = boat ? { x: wsX + (boat[0] / 100) * wsW, y: y0 + (boat[1] / 100) * wsH } : null;
  if (scene) scene.setCenter(app.seaCenter);
  placeBoatHandle();
  // the pictures fill their windows (the big chart's canvas follows its own flex box)
  if (boxes.chart && !app.chartBig) {
    $('chart').style.width = `${boxes.chart.width - 12}px`;
    $('chart').style.height = `${Math.max(60, boxes.chart.height - head($('chartPanel')) - 12)}px`;
  }
  if (boxes.sounder) {
    const h = Math.max(60, boxes.sounder.height - head($('sounderPanel')) - 12);
    for (const c of [$('sounder'), $('sideview')]) {
      c.style.width = `${boxes.sounder.width - 12}px`;
      c.style.height = `${h}px`;
    }
  }
  if (boxes.sonar) {
    const side = Math.max(60, Math.min(boxes.sonar.width - 12, boxes.sonar.height - head($('sonarPanel')) - 12));
    $('sonar').style.width = `${side}px`;
    $('sonar').style.height = `${side}px`;
  }
  if (layoutEdit) {
    const bad = new Set(overlapsOf(lay).flat());
    for (const [k, id] of Object.entries(EDIT_PANELS)) $(id).classList.toggle('ws-overlap', bad.has(k));
  }
  // the 'open the sounder' button stays where it was
  const gd = $('guide');
  if (!gd.hidden) {
    gd.style.bottom = '';
    gd.style.top = `${chipsBottom + 4}px`;
  }
  // short notices (confirmations) come up just under the status chips, never over a window's buttons or the messages
  $('toast').style.top = `${chipsBottom + 6}px`;
  $('toast').style.bottom = 'auto';
}

/** In the PC layout edit, the 「船」 mark sits on the boat as the sea picture shows it (the middle of the screen before the first picture). */
function placeBoatHandle() {
  const bh = $('boatHandle');
  bh.hidden = !layoutEdit;
  if (!layoutEdit) return;
  const a = $('app').getBoundingClientRect();
  let c = app.seaCenter || { x: a.width / 2, y: a.height / 2 };
  if (scene && scene.boatScreen) {
    const cv = $('viewSea').getBoundingClientRect();
    const p = scene.boatScreen();
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) c = { x: p.x + cv.left - a.left, y: p.y + cv.top - a.top };
  }
  bh.style.left = `${Math.round(c.x)}px`;
  bh.style.top = `${Math.round(c.y)}px`;
}

/**
 * The status chips on PC (PLAN_R12): in the widest gap the windows leave along the top. Returns false when no gap is 300 px wide;
 * the chips are then centred and the caller starts the windows under them (they never cover a window's buttons).
 */
function placeChips(appR, wsX, y0, boxes) {
  const top = $('hudTop');
  top.style.transform = 'none';
  top.style.maxWidth = 'none';
  top.style.minWidth = '0';
  top.classList.remove('over');
  let bandH = top.offsetHeight + 8;
  let wide = false;
  for (let pass = 0; pass < 2; pass++) {
    const blocks = Object.values(boxes).filter((b) => y0 + b.top < bandH).map((b) => [wsX + b.left, wsX + b.left + b.width]).sort((a, b) => a[0] - b[0]);
    let x = 8;
    let best = [8, 8];
    for (const [l, r] of blocks) {
      if (l - x > best[1] - best[0]) best = [x, l];
      x = Math.max(x, r);
    }
    if (appR.width - 8 - x > best[1] - best[0]) best = [x, appR.width - 8];
    wide = best[1] - best[0] >= 300;
    if (wide) {
      top.style.left = `${best[0] + 6}px`;
      top.style.right = `${appR.width - best[1] + 6}px`;
    } else {
      top.style.left = '50%';
      top.style.right = 'auto';
      top.style.transform = 'translateX(-50%)';
      top.style.maxWidth = 'min(640px, calc(100% - 16px))';
    }
    const h = top.offsetHeight + 8;
    if (h <= bandH) break;
    bandH = h;
  }
  return wide;
}

/**
 * 横持ちのスマホ（R06）: the lever stands at the right edge; the chips run along
 * the top; between them and the controls, the chart, the sounder, the sonar
 * (when fitted) and the operation panel with the latest messages sit side by
 * side in columns.
 */
function layoutInstruments(appR, ctl) {
  const top = $('hudTop');
  const op = $('opPanel');
  const msgs = $('msgs');
  const mid = $('helmGroup').querySelector('.helm-mid');
  const gap = 4;
  const ctlTop = ctl.top - appR.top;
  // the lever: a column on the right, from the top to just above the controls
  mid.style.top = `${gap}px`;
  mid.style.bottom = `${appR.bottom - ctl.top + gap}px`;
  const lever = $('lever');
  lever.style.height = `${Math.max(90, ctlTop - gap * 3 - 14)}px`;
  const leverW = mid.getBoundingClientRect().width || 100;
  const right = appR.width - leverW - gap * 2;
  top.style.left = `${gap}px`;
  top.style.top = `${gap}px`;
  top.style.width = `${right - gap}px`;
  const topH = top.getBoundingClientRect().height;
  const y0 = gap + topH + gap;
  const gdEl = $('guide');
  const gdH = phoneEdit && phoneEdit.gdH != null ? phoneEdit.gdH : gdEl.hidden ? 0 : gdEl.getBoundingClientRect().height + gap; // (the first-time guide has its own strip above the controls; while editing it is hidden but keeps its room)
  const H = Math.max(80, ctlTop - y0 - gap - gdH);
  const W = right - gap;
  const sonar = !$('sonarPanel').hidden;
  const head = 20;
  // the player's order of columns and widths (PLAN_R11 段2); no saved widths = the built-in sizing of before
  const lay = phoneEdit && phoneEdit.kind === 'landInst' ? phoneEdit.lay : loadPhoneLayout('landInst');
  const who = { chart: $('chartPanel'), sounder: $('sounderPanel'), sonar: $('sonarPanel'), op };
  const present = lay.cols.map((name, i) => ({ name, i })).filter(({ name }) => name === 'op' || !who[name].hidden);
  const avail = W - gap * (present.length - 1);
  const px = {};
  if (lay.widths) {
    const sum = present.reduce((acc, { i }) => acc + lay.widths[i], 0);
    let used = 0;
    present.forEach(({ name, i }, k) => {
      px[name] = k === present.length - 1 ? avail - used : Math.max(60, Math.round((avail * lay.widths[i]) / sum));
      used += px[name];
    });
  } else {
    const opW = Math.max(150, Math.round(W * (sonar ? 0.22 : 0.27)));
    const chartW = Math.round(Math.min(H, W * (sonar ? 0.25 : 0.32)));
    const sonarW = sonar ? Math.round(Math.min(H - head + 12, W * 0.24)) : 0;
    px.chart = chartW;
    px.sonar = sonarW;
    px.op = opW;
    px.sounder = W - chartW - sonarW - opW - gap * (sonar ? 3 : 2);
  }
  const spec = { kind: 'landInst', slots: [], dividers: [], geom: { appLeft: appR.left, appTop: appR.top, y0, H, W, gap, avail, present: present.map((c) => ({ name: c.name, i: c.i, w: px[c.name] })) } };
  const msgH = msgs.childElementCount ? Math.min(64, msgs.getBoundingClientRect().height || 40) : 0;
  let x = gap;
  present.forEach(({ name, i }, k) => {
    const w = px[name];
    const el = who[name];
    spec.slots.push({ slot: String(i), name, l: x, t: y0, w, h: H });
    if (name === 'op') {
      // the operation panel (or what to do next) above the latest messages, in its column
      el.style.left = `${x}px`;
      el.style.right = 'auto';
      el.style.width = `${w}px`;
      el.style.top = `${y0}px`;
      el.style.bottom = 'auto';
      el.style.maxHeight = `${H - msgH - gap}px`;
      msgs.style.left = `${x}px`;
      msgs.style.width = `${w}px`;
      msgs.style.top = 'auto';
      msgs.style.bottom = `${appR.bottom - ctl.top + gap}px`;
    } else {
      el.style.left = `${x}px`;
      el.style.top = `${y0}px`;
      el.style.width = `${w}px`;
      el.style.height = `${H}px`;
      el.style.right = el.style.bottom = 'auto';
      if (name === 'chart') {
        $('chart').style.width = `${w - 12}px`;
        $('chart').style.height = `${H - head - 12}px`;
      } else if (name === 'sounder') {
        for (const c of [$('sounder'), $('sideview')]) {
          c.style.width = `${w - 12}px`;
          c.style.height = `${H - head - 12}px`;
        }
      } else if (name === 'sonar') {
        const side = Math.min(w - 12, H - head - 12);
        $('sonar').style.width = `${side}px`;
        $('sonar').style.height = `${side}px`;
      }
    }
    x += w + gap;
    if (k < present.length - 1) spec.dividers.push({ id: `c${k}`, axis: 'x', pos: x - gap / 2, l: x - gap / 2, t: y0, w: 0, h: H, a: i, b: present[k + 1].i });
  });
  phoneSpec = spec;
  drawPhoneEdit();
}

const STEPS = {
  handline: [['prep', '準備'], ['drop', '投入'], ['fish', '誘い'], ['retrieve', '回収'], ['unhook', '取込']],
  negyo: [['prep', '準備'], ['drop', '投入'], ['fish', '底を切る'], ['retrieve', '巻上げ'], ['unhook', '取込']],
  ika: [['prep', '準備'], ['drop', '投入'], ['fish', 'シャクリ'], ['retrieve', '巻上げ'], ['unhook', '取込']],
  oyogase: [['prep', 'エサ付け'], ['drop', '投入'], ['fish', '泳がせ'], ['fight', 'やり取り'], ['retrieve', '巻上げ'], ['unhook', '取込']],
  jigging: [['prep', 'ジグ'], ['drop', '着底'], ['jig', 'しゃくり'], ['fight', 'やり取り'], ['retrieve', '巻上げ'], ['unhook', '取込']],
  troll: [['deploy', '出す'], ['tow', '曳く'], ['fight', '掛かり'], ['haul', '手繰り'], ['unhook', '取込']],
  longline: [['set', '投縄'], ['soak', '浸け'], ['haul', '揚げ'], ['unhook', '取込']],
  otoshikomi: [['prep', '準備'], ['sabiki', 'ベイト掛け'], ['drop', '落とし込み'], ['fish', '待つ'], ['fight', 'やり取り'], ['retrieve', '巻上げ'], ['unhook', '取込']],
};

/** One row per rig: which step of the cycle it is in, and a short detail. */
function stepRow(methodId, line, label, detail) {
  const phase = line.phase === 'adjust' ? 'fish' : line.phase;
  const steps = STEPS[methodId];
  const at = steps.findIndex(([id]) => id === phase);
  const lis = steps.map(([, name], i) => `<li class="${i < at ? 'done' : i === at ? 'on' : ''}">${name}</li>`).join('');
  return `<div class="op-rig"><span class="rig">${S.esc(label)}</span><ol class="steps">${lis}</ol><b class="rig-now">${steps[at] ? steps[at][1] : ''}</b><div class="rig-detail">${S.esc(detail)}</div></div>`;
}

function bigNums(items) {
  // (the hold tile is a button: it shows the catch by species in place of the lower rows)
  return `<div class="op-big">${items.map(([k, val, unit, sub, cls]) => (k === '魚倉' ? `<button type="button" class="op-tile${app.holdDetail ? ' on' : ''}" data-act="holdDetail" title="魚倉の中身（魚種ごと）"><span class="k">${k}</span><b>${val}<small>${unit}</small></b>${sub ? `<span class="s">${sub}</span>` : ''}</button>` : `<div${cls ? ` class="${cls}"` : ''}><span class="k">${k}</span><b>${val}<small>${unit}</small></b>${sub ? `<span class="s">${sub}</span>` : ''}</div>`)).join('')}</div>`;
}

/**
 * 操業の窓は、スクロールせずに読める量だけ出す（R9 段6）: when the content is taller than the window, rows fold away from the bottom
 * (notes, then the older catches and the step chips, then the feed line, then the rods and the tana row); the three numbers and
 * the drift line stay. Looked at when the text changes and when the window changes size.
 */
function foldOpPanel() {
  const panel = $('opPanel');
  if (panel.hidden) return;
  let lvl = 0;
  const set = (n) => {
    for (let i = 1; i <= 8; i++) panel.classList.toggle(`f${i}`, i <= n);
  };
  set(0);
  while (lvl < 8 && panel.scrollHeight > panel.clientHeight + 1) set(++lvl);
  panel.dataset.fold = String(lvl);
}
if (typeof window.ResizeObserver !== 'undefined') new window.ResizeObserver(() => foldOpPanel()).observe($('opPanel'));

const ARROWS8 = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const arrowOf = (vx, vy) => ARROWS8[Math.round(((Math.atan2(vx, vy) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

/** 魚倉の中身: the catch by species (count, kg, the biggest), shown in place of the notes when the hold tile is pressed. */
function holdBreakdown(v) {
  const rows = Object.entries(v.hold.counts || {})
    .map(([sp, c]) => ({ sp, n: c.s + c.m + c.l }))
    .filter((r) => r.n > 0)
    .map((r) => {
      const best = v.best && v.best[r.sp];
      const big = (v.bigCatches || []).some((b) => b.species === r.sp);
      return `<li>${S.esc(SPECIES[r.sp].name)} <b>${r.n}${SPECIES[r.sp].unit}</b>${best ? `・最大${best.w.toFixed(2)}kg` : ''}${big ? ' <span class="hit">大物</span>' : ''}</li>`;
    });
  return `<ul class="op-hold">${rows.length ? rows.join('') : '<li class="note">まだ魚倉は空です。</li>'}</ul>`;
}

/** 釣果の1行（PLAN_R19 段2）: the last landing and this drift's count by species — never folded away, so a phone always shows it. */
function catchLine(v, op) {
  const last = app.lastFeed ? app.lastFeed.replace(' 取り込み：', ' ') : '';
  const by = Object.entries(op.landedBy || {}).map(([sp, c]) => `${SPECIES[sp].name}${c.s + c.m + c.l}`).join('・');
  const hold = `<span class="c1-hold">魚倉 ${v.hold.kg.toFixed(0)}/${v.capacityKg}kg</span>`;
  if (!last && !by) return `<div class="op-catch1 none">まだ釣れていません${hold}</div>`;
  const fresh = app.feedAt && performance.now() - app.feedAt < 2500;
  return `<div class="op-catch1${fresh ? ' new' : ''}">${last ? `<b>${S.esc(last)}</b>` : ''}${by ? `<span>この流し ${S.esc(by)}</span>` : ''}${hold}</div>`;
}

/** The last three fish landed, newest first (a big one in gold). */
function lastCatches(v) {
  const out = [];
  for (let i = v.events.length - 1; i >= 0 && out.length < 3; i--) {
    const e = v.events[i];
    if (e.type !== 'landed') continue;
    for (let k = e.fish.length - 1; k >= 0 && out.length < 3; k--) out.push(e.fish[k]);
  }
  if (!out.length) return '';
  const bigW = new Set((v.bigCatches || []).map((b) => `${b.species}`));
  return `<ul class="op-catches">${out.map((f) => `<li class="${bigW.has(f.species) && f.size === 'l' ? 'big' : ''}">${S.esc(SPECIES[f.species].name)} ${f.kg.toFixed(2)}kg</li>`).join('')}</ul>`;
}

/** 潮（R: 潮表）: where the stream runs, how fast, and its phase — what the fish on a reef answer to. */
function tideLabel(v, compact = false) {
  const t = v.world.time;
  const c = currentAt(v.world.cond, t, v.boat.x, v.boat.y);
  const tp = tidePhase(v.world.cond, t, v.boat.x, v.boat.y);
  const kt = Math.hypot(c.x, c.y) * 1.944;
  // きびしい: the direction and the speed only — the phase (止まり・動き始め…) is read from the graph (PLAN_R15 段1)
  const hard = !!(app.profile && app.profile.difficulty === 'hard');
  if (hard) return compact ? `${compass8(c.x, c.y)}${kt.toFixed(1)}kt` : `${compass8(c.x, c.y)}へ ${kt.toFixed(1)}kt`;
  const phase = tp.slack > 0.5 ? '止まり' : tp.running > 0.5 ? '効いている' : tp.rising ? '動き始め' : '緩み始め';
  if (tp.slack > 0.5) return `潮止まり ${kt.toFixed(1)}kt`;
  return compact ? `${compass8(c.x, c.y)}${kt.toFixed(1)}kt ${phase}` : `${compass8(c.x, c.y)}へ ${kt.toFixed(1)}kt（${phase}）`;
}

/** The span of the trip's tide graph (the day's sailing hours, or the night trip's): [t0, t1] in game seconds. */
function tripSpan(v) {
  const hours = dayTimes(v.day);
  return v.night ? [hours.night.depart, hours.night.end] : [hours.depart, hours.end];
}

/** The small tide graph for the top bar (PC only): the curve is rebuilt when the day, the trip or the boat's place (500 m cells) changes. */
function tideSparkHtml(v) {
  const [t0, t1] = tripSpan(v);
  const key = `${v.day}|${v.night ? 1 : 0}|${Math.round(v.boat.x / 500)}|${Math.round(v.boat.y / 500)}`;
  if (!app.tideSpark || app.tideSpark.key !== key) app.tideSpark = { key, body: S.tideSparkBody(v.world.cond, t0, t1, v.boat) };
  return S.tideSparkWrap(app.tideSpark.body + S.tideSparkNow(t0, t1, v.world.time));
}

// the rod holders' places on deck (boat picture): 右舷・左舷, and the medium boat's bow holders
const STATION_OF = { 右舷: 'starboard', 左舷: 'port', 船首右: 'bowStarboard', 船首左: 'bowPort' };
const stationOfLine = (l) => STATION_OF[String(l.label || '').replace('（自動）', '')] || 'starboard';

let hudAt = 0;
let hudTopAt = 0;
let dynAt = 0;
function updateHud(now) {
  const v = app.voyage;
  if (now - hudAt < 100) return;
  hudAt = now;
  updateHudStatic();
  updateHelmGauges(v);
  const b = v.boat;
  if (app.driftStart && (isOperating(v) || Math.hypot(b.x - app.driftStart.x, b.y - app.driftStart.y) < 40)) app.driftStart = null; // (arrived, or already fishing)
  const sog = Math.hypot(b.vx, b.vy);
  const hdg = Math.round(((b.heading * 180) / Math.PI + 360) % 360);
  const last = v.obs.cols[v.obs.cols.length - 1];
    const late = v.world.time >= (v.warnT || TIME.WARN);
  const opMode = isOperating(v);
  const items = [];
  const add = (id, k, val, cls = '') => items.push({ id, k, v: val, cls });
  add('day', `${v.day}日目`, fmtClockNight(v.world.time), late ? 'warn' : '');
  // narrow phones: fewer, shorter chips so the top bar stays clear of the operation panel and the controls
  const narrow = viewW < 380 || (opMode && viewW < viewH); // (a portrait phone while fishing: the shortest set of chips, the panels need the room)
  // heading: an arrow that turns with the bow (north up, like the chart); while drifting on a narrow phone the chart shows it
  if (!(narrow && opMode)) add('hdg', '船首', `<svg class="hdg-arrow" viewBox="0 0 10 10" style="transform:rotate(${hdg}deg)" aria-hidden="true"><path d="M5 0.5 L9 9.5 L5 7 L1 9.5 Z"/></svg>${String(hdg).padStart(3, '0')}° ${compass8(Math.sin(b.heading), Math.cos(b.heading))}`, 'hdg');
  if (!opMode) add('sog', '対地', `${(sog * 1.944).toFixed(1)}kt ${sog > 0.05 ? compass8(b.vx, b.vy) : ''}`);
  add('depth', '水深', last ? `${last.bottom.toFixed(1)}m` : '--');
  items.push({ id: 'tide', k: '潮', v: tideLabel(v, narrow), cls: 'chip-btn', tag: 'button', act: 'tideGraph', title: 'タイドグラフ（潮位と潮流）' });
  // a small tide graph beside it, the yellow line moving with the clock (PC only: the phones keep the chip)
  if (!app.isPhone) items.push({ id: 'tidespark', html: tideSparkHtml(v), cls: 'chip-btn chip-graph', tag: 'button', act: 'tideGraph', title: 'タイドグラフ（押すと大きく）' });
  {
    // 流れ: where the boat goes with the engine stopped (the stream and the wind together); amber when it differs from the tide chip
    const dn = driftNow(v);
    const off = !dn.still && dn.off >= DRIFT_AID.warnDeg;
    if (!narrow || off) items.push({ id: 'drift', k: '流れ', v: dn.still ? 'ほぼ止まる' : `${dn.dir}へ ${dn.kt.toFixed(1)}kt`, cls: `chip-btn${off ? ' warn' : ''}`, tag: 'button', act: 'driftHelp', title: '船が流される向き（潮と風の合計）' });
  }
  if (!(narrow && opMode)) add('place', '場所', S.esc(areaNameAt(b.x, b.y)));
  if (!opMode) {
    add('method', '漁法', METHODS[v.method].name);
    add('hold', '魚倉', `${v.hold.kg.toFixed(1)}/${v.capacityKg}kg`, v.hold.kg > v.capacityKg * 0.9 ? 'warn' : '');
  }
  if (v.crew) add('crew', '手', `2人（${CREW.label}）`);
  const vis = visibilityAt(v.world.cond, v.world.time);
  if (vis < 1500) add('fog', '霧', `視界 約${Math.round(vis / 50) * 50}m`, 'warn');
  else if (v.world.cond.weather && v.world.cond.weather.rough) add('sea', '海況', `やや時化（風${v.world.cond.windSpeed.toFixed(0)}m/s）`, 'warn');
  if (app.paused) add('time', '時間', '一時停止中', 'warn'); // (the speed button shows the speed)
  if (hudMode().tuck) items.push({ id: 'chartBtn', text: '海図を見る', cls: 'chip-btn', tag: 'button', act: 'chart' });
  if (b.grounded) add('ground', '注意', opMode ? '岸に流された（仕掛けを上げてR）' : '浅瀬・陸', 'warn');
  if (b.outOfBounds) add('oob', '注意', '漁場の外', 'warn');
  if (b.atRangeLimit) add('range', '注意', '航行区域の境（この船はここまで）', 'warn');
  if (DEV) add('dev', 'DEV', `${Math.round(b.x)},${Math.round(b.y)}`, 'warn');
  // the chips change slowly: look at them at most twice a second, and write only the pieces whose text changed (a rewrite costs a layout)
  const hudTopEl = $('hudTop');
  if (now - hudTopAt >= 500 || !hudTopEl._chips) {
    hudTopAt = now;
    renderChips(hudTopEl, items);
  }

  // operation panel
  const panel = $('opPanel');
  const dynEl = $('opDyn');
  // the panel is drawn again every 0.1 s: write only when the text changed, and keep where the player scrolled to
  const dyn = {
    set innerHTML(h) {
      if (dynEl.dataset.html === h) return;
      // the numbers in it move every game second: write at most 4 times a second (each write is a layout)
      if (dynEl.dataset.html != null && now - dynAt < 400) return;
      dynAt = now;
      const top = panel.scrollTop;
      dynEl.innerHTML = h;
      dynEl.dataset.html = h;
      panel.scrollTop = top;
      foldOpPanel();
    },
  };
  const clock = (secs) => {
    const m = Math.floor(secs / 60);
    return m >= 60 ? `経過 ${Math.floor(m / 60)}時間${m % 60}分` : `経過 ${m}分`;
  };
  const holdNum = [`魚倉`, v.hold.kg.toFixed(0), `/${v.capacityKg}kg`, v.hold.kg > v.capacityKg * 0.9 ? '満杯が近い' : ''];
  const lineNote = soakingLines(v).length ? lineSoakNote(v) : '';
  if (isLonglining(v)) {
    const op = v.op;
    const line = v.line;
    const phase = op.kind === 'set' ? 'set' : op.phase === 'unhook' ? 'unhook' : 'haul';
    const detail = longlineLabel(line, op, v.world.time);
    const soakMin = line.setEndT != null ? Math.round(((line.haulStartT || v.world.time) - line.setEndT) / 60) : 0;
    panel.hidden = false;
    dyn.innerHTML = `<div class="op-head"><span>延縄 <b>Lv${op.level}</b></span><span class="op-clock">${clock(v.world.time - op.startT)}</span></div>
      ${stepRow('longline', { phase }, op.kind === 'set' ? '船尾' : '揚げ縄機', detail)}
      ${op.kind === 'set'
        ? bigNums([['張った針', line.hooks.length, `/${line.gear.hooks}本`, ''], ['速さ', (Math.abs(b.speed) * 1.944).toFixed(1), 'kt', ''], holdNum])
        : bigNums([['この縄', op.landedCount, '枚', `${op.landedKg.toFixed(1)}kg`], ['浸け', soakMin, '分', `${op.pos}/${line.gear.hooks}本揚げた`], holdNum])}
      <div class="op-note">${op.kind === 'haul' ? (op.machine ? `揚げ縄機で巻き上げています（毎秒${op.skill.haul.toFixed(1)}m）。` : `手で揚げています（毎秒${op.skill.haul.toFixed(2)}m）。`) : ''}${op.kind === 'set' ? '決めた向きに沿って、餌を付けた針を6m間隔で海底に張っています。' : v.crew ? `縄に沿って進みながら揚げています。掛かったマダイは${CREW.label}が外し、その間も揚げ続けます（${CREW.label}が手一杯のときは自分で外します）。` : '縄に沿って進みながら揚げています。掛かっていたマダイは1枚ずつ取り込みます。'}</div>
      <div class="feed">${S.esc(app.lastFeed)}</div>`;
  } else if (isTrolling(v)) {
    const op = v.op;
    const pace = recentPace(op, v.world.time, 1800);
    panel.hidden = false;
    dyn.innerHTML = `<div class="op-head"><span>曳縄 <b>Lv${op.level}</b></span><span class="op-clock">${clock(v.world.time - op.startT)}</span></div>
      ${op.lines.map((l, i) => stepRow('troll', l, l.label || (l.side < 0 ? '左舷' : '右舷') + (op.lines.length > 2 ? `${Math.floor(i / 2) + 1}` : ''), trollLineLabel(l).replace(/^[^：]*：/, ''))).join('')}
      ${bigNums([['この曳縄', op.landedCount, '本', `${op.landedKg.toFixed(1)}kg`], ['直近30分', pace.n, '本', ''], holdNum])}
      <div class="op-note">航路：経由点${op.route.points.length - 1}・${op.route.dir > 0 ? '往路' : '復路'}${op.route.changes ? `（変更${op.route.changes}回）` : ''}・${(Math.abs(b.speed) * 1.944).toFixed(1)}kt</div>${lineNote}
      <div class="feed">${S.esc(app.lastFeed)}</div>`;
  } else if (isOperating(v)) {
    const op = v.op;
    const pace = recentPace(op, v.world.time);
    const line = op.lines[0];
    panel.hidden = false;
    // the pace against the last drift of this fishing (an arrow: shape as well as colour)
    const prevLog = [...v.logs].reverse().find((l) => l.methodId === op.methodId && l.durationS > 120);
    const prevPace = prevLog ? prevLog.count / (prevLog.durationS / 60) : null;
    const paceArrow = prevPace == null ? null : pace.perMin > prevPace * 1.1 + 0.05 ? { a: '▲', cls: 'up', prev: prevPace.toFixed(1) } : pace.perMin < prevPace * 0.9 - 0.05 ? { a: '▼', cls: 'down', prev: prevPace.toFixed(1) } : { a: '＝', cls: 'same', prev: prevPace.toFixed(1) };
    const neg = op.methodId === 'negyo';
    const oyo = op.methodId === 'oyogase';
    const ika = op.methodId === 'ika';
    const jig = op.methodId === 'jigging';
    const under = ika ? v.world.schools.filter((s) => s.light && s.opId === op.id).reduce((a, s) => a + s.counts.s + s.counts.m + s.counts.l, 0) : 0;
    const drifting = sog > 0.03 ? `${compass8(b.vx, b.vy)}へ${(sog * 1.944).toFixed(1)}ktで流れている` : 'ほぼ流れていない';
    const bySp = Object.entries(op.landedBy || {}).map(([sp, c]) => `${SPECIES[sp].name}${c.s + c.m + c.l}`).join('・');
    const note = jig
      ? `しゃくり上げる範囲 ${line.sweepTop != null ? `${line.sweepTop.toFixed(0)}m〜底` : '—'}（魚探の反応があればその上まで）・ジグを失った数 ${op.stats.jigsLost || 0}${bySp ? `・${bySp}` : ''}・${drifting}`
      : ika
      ? `集魚灯 点灯中・タナ ${line.tana != null ? `${line.tana.toFixed(0)}m（${line.tanaSource === 'echo' ? '魚探の反応に合わせる' : '中層'}）` : '—'}・船の下に寄ったイカ 約${under}杯（寄せた合計${op.stats.gathered || 0}）${bySp ? `・${bySp}` : ''}・${drifting}`
      : oyo
      ? `タナ ${line.tana != null ? `${line.tana.toFixed(0)}m（${line.tanaSource === 'echo' ? '魚探の反応に合わせる' : '反応がないので中層'}）` : '—'}・活きアジ残り${baitInHold(v, 'aji')}尾・エサ交換${op.stats.baitSwaps}回${bySp ? `・${bySp}` : ''}・${drifting}`
      : neg
      ? `底から${METHODS.negyo.bottomLift}m（底を切る）・水深${line.tana != null ? line.tana.toFixed(0) : '—'}m${op.stats.snags ? `・根掛かり${op.stats.snags}回` : ''}${bySp ? `・${bySp}` : ''}・${drifting}`
      : `タナ ${line.tana != null ? `${line.tana.toFixed(0)}m（${line.tanaSource === 'echo' ? '魚探の反応に合わせる' : '底から少し上'}）` : '—'}・${drifting}`;
    dyn.innerHTML = `<div class="op-head"><span>${METHODS[op.methodId].name} <b>Lv${op.level}</b></span><span class="op-clock">${clock(v.world.time - op.startT)}</span></div>
      ${op.lines.map((l, i) => stepRow(op.methodId === 'otoshikomi' ? 'otoshikomi' : ika ? 'ika' : jig ? 'jigging' : oyo ? 'oyogase' : neg ? 'negyo' : 'handline', l, l.label || (i === 0 ? '右舷' : '左舷'), linePhaseLabel(l))).join('')}
      ${catchLine(v, op)}
      ${bigNums([['この流し', op.landedCount, SPECIES[op.species].unit, `${op.landedKg.toFixed(1)}kg`], ['ペース', `${pace.perMin.toFixed(1)}${paceArrow ? ` ${paceArrow.a}` : ''}`, `${SPECIES[op.species].unit}/分`, paceArrow ? `前 ${paceArrow.prev}` : `直近10分 ${pace.n}${SPECIES[op.species].unit}`, paceArrow ? `pace-${paceArrow.cls}` : ''], holdNum])}
      <div class="op-drift">流され方 ${sog > 0.03 ? `${compass8(b.vx, b.vy)}へ${(sog * 1.944).toFixed(1)}kt ${arrowOf(b.vx, b.vy)}` : 'ほぼ流れない'}${line.tana != null ? `・棚 ${line.tana.toFixed(0)}m${last && last.fishZ != null ? `／反応 ${last.fishZ.toFixed(0)}m` : ''}` : ''}</div>
      ${app.holdDetail ? holdBreakdown(v) : `${lastCatches(v)}<div class="op-note">${note}</div>`}${lineNote}`;
  } else if (liveBaitSteps(v)) {
    // 泳がせ・ジギング: what is ready and what to do next (from what the boat has and has seen)
    const g = liveBaitSteps(v);
    panel.hidden = false;
    dyn.innerHTML = `<h3>${METHODS[g.method].name}の手順</h3>
      <ol class="lb-steps">${g.steps.map((x) => `<li class="${x.ok ? 'ok' : 'todo'}"><span class="mark">${x.ok ? '✓' : '・'}</span>${S.esc(x.text)}</li>`).join('')}</ol>${lineNote}
      <div class="feed">${canStartOperation(v).ok ? `Spaceで${METHODS[g.method].name}を始める${g.steps.find((x) => x.id === 'echo' && !x.ok) ? '（反応がなくても始められます）' : ''}` : S.esc(canStartOperation(v).reason || '')}</div>`;
  } else if (v.method === 'longline' && !lineInWater(v)) {
    const rt = lineRouteFrom(v);
    panel.hidden = false;
    dyn.innerHTML = `<h3>延縄の準備（針${v.equip.longline.hooks}本・約${(v.equip.longline.hooks - 1) * v.equip.longline.spacing}m）</h3>
      <div class="row"><span>張る向き</span><span>${rt.ok ? (rt.planned ? `経由点${v.plannedRoute.length}（海図で指定）` : '今の向きにまっすぐ') : '張れない'}</span></div>
      <div class="row"><span>水深</span><span>${(v.obs.cols.length ? v.obs.cols[v.obs.cols.length - 1].bottom : 0).toFixed(0)}m（${METHODS.longline.minDepth}m以上に張る）</span></div>
      <div class="feed">${rt.ok ? 'Spaceで投縄開始（張る間は自動で進みます）。海図（C）で向きを指定できます' : S.esc(rt.reason)}</div>`;
  } else if (lineNote && !v.logs.length) {
    panel.hidden = false;
    dyn.innerHTML = `<h3>延縄を浸けています</h3>${lineNote}<div class="feed">浸けている間は自由に動けます（他の漁もできます）。</div>`;
  } else if (v.logs.length) {
    const l = v.logs[v.logs.length - 1];
    const u = SPECIES[l.species || 'aji'].unit;
    panel.hidden = false;
    dyn.innerHTML = `<h3>前回の${l.methodId === 'longline' ? '縄' : '流し'} #${v.logs.length}</h3>
      <div class="row"><span>${fmtClock(l.startT)}〜 ${S.esc(l.area)}</span><span>${Math.round(l.durationS / 60)}分</span></div>
      <div class="row"><span>漁獲</span><span>${l.count}${u}・${l.kg.toFixed(1)}kg</span></div>
      <div class="row"><span>この航海の合計</span><span>${v.hold.count}匹・${v.hold.kg.toFixed(1)}kg</span></div>${lineNote}
      <div class="feed">${canStartOperation(v).ok ? ({ troll: 'Spaceで曳縄を開始できます', longline: lineInWater(v) ? 'Spaceで揚げ縄' : 'Spaceで投縄できます', negyo: '停船中：Spaceで根魚釣り（根・漁礁の真上で）', oyogase: `停船中：Spaceで泳がせ釣り（活きアジ${baitInHold(v, 'aji')}尾）`, ika: '停船中：Spaceで集魚灯を点けてイカ釣り' }[v.method] || '停船中：Spaceで操業開始できます') : ''}</div>`;
  } else if (v.method === 'handline' || v.method === 'otoshikomi') {
    // before the first cast: the 棚 can be fixed already
    panel.hidden = false;
    dyn.innerHTML = `<h3>${METHODS[v.method].name}の準備</h3><div class="op-note">棚を決めてから、停船してSpaceで始めます。</div>`;
  } else if (v.method === 'troll') {
    const rt = trollRouteFrom(v);
    panel.hidden = false;
    dyn.innerHTML = `<h3>曳縄の準備</h3>
      <div class="row"><span>航路</span><span>${rt.ok ? (rt.planned ? `経由点${v.plannedRoute.length}（海図で指定）` : '今の向きで往復（約700m）') : '取れない'}</span></div>
      <div class="feed">${rt.ok ? '海図（C）をクリックで経由点を追加、Spaceで開始' : S.esc(rt.reason)}</div>`;
  } else panel.hidden = true;
  // 棚の行: its own box, rebuilt only when it changes (the panel above is rebuilt every 0.1 s, which would eat the clicks)
  {
    const tm = isOperating(v) ? v.op.methodId : v.method;
    const box = $('tanaBox');
    const show = !panel.hidden && TANA_METHODS.includes(tm) && !isTrolling(v) && !isLonglining(v);
    box.hidden = !show;
    if (show) {
      const html = tanaRowHtml(v, tm);
      if (box.dataset.html !== html) {
        box.dataset.html = html;
        box.innerHTML = html;
      }
    }
  }

  // messages
  const box = $('msgs');
  // confirmations become short notices (once each), the rest stays in the radio window
  const lastMsg = v.messages[v.messages.length - 1];
  if (app.noticeVoyage !== v.id) {
    app.noticeVoyage = v.id;
    app.noticeId = null;
  }
  if (lastMsg && app.noticeId !== lastMsg.id) {
    if (app.noticeId != null) for (const m of v.messages) if (m.id > app.noticeId && !isRadioMessage(m)) toast(m.text, Math.min(4000, Math.max(1500, m.text.length * 55)));
    app.noticeId = lastMsg.id;
  }
  const recent = v.messages.filter(isRadioMessage).slice(-4);
  // rebuild only when a new message arrives (rebuilding restarts the fade-in)
  const lastId = recent.length ? recent[recent.length - 1].id : 0;
  if (box.dataset.last !== String(lastId)) {
    box.dataset.last = String(lastId);
    box.innerHTML = recent.map((m) => `<div class="msg ${m.level}"><span class="t">${fmtClock(m.t)}</span>${S.esc(m.text)}</div>`).join('');
  }
  // the layout reads sizes (a forced reflow): redo it when what it depends on changed (the inputs below, or a panel that
  // changed its size), never on a clock
  const nowMs = performance.now();
  const sig = `${viewW}x${viewH}|${app.chartBig}|${app.sonarOpen}|${app.sounderOpen}|${app.sideOpen}|${app.seaView}|${app.moreOpen}|${isOperating(v)}|${lastId}|${$('guide').hidden}|${$('hudTop').textContent.length}`;
  if (sig !== layoutSig || (layoutDirty && nowMs - layoutAt > 250)) {
    layoutDirty = false;
    layoutSig = sig;
    layoutAt = nowMs;
    layoutHud();
  }
}
let layoutSig = '';
let layoutAt = 0;
let layoutDirty = true;
// a panel whose size changes by itself (a longer message, the operation panel with another method) asks for a new layout
if (typeof window.ResizeObserver !== 'undefined') {
  const ro = new window.ResizeObserver(() => {
    layoutDirty = true;
  });
  for (const id of ['hudTop', 'opPanel', 'msgs', 'tanaBox', 'guide']) {
    const el = document.getElementById(id);
    if (el) ro.observe(el);
  }
} else window.setInterval(() => { layoutDirty = true; }, 500);

// ---- 棚の設定 (第4期): one row of buttons for 一本釣り・泳がせ・落とし込み ----
const TANA_METHODS = ['handline', 'oyogase', 'otoshikomi'];
const TANA_MODES = [['auto', '自動'], ['bottom', '底から'], ['top', '上から'], ['echo', '反応']];

function tanaLabel(pref) {
  if (!pref || pref.mode === 'auto') return '自動（魚探に合わせる）';
  return { bottom: `底から ${pref.value.toFixed(0)}m`, top: `上から ${pref.value.toFixed(0)}m（オモリの深さ）`, echo: `反応 ${pref.value.toFixed(0)}m` }[pref.mode];
}

function tanaRowHtml(v, methodId) {
  const pref = v.tanaPref[methodId] || { mode: 'auto', value: 3, drop: null };
  const btn = (act, label, extra = '', on = false) => `<button type="button" class="tana-btn${on ? ' on' : ''}" data-act="${act}"${extra}>${label}</button>`;
  const modes = TANA_MODES.map(([m, label]) => btn('tanaMode', app.tanaPick && m === 'echo' ? '反応（魚探を押す）' : label, ` data-mode="${m}"`, pref.mode === m || (app.tanaPick && m === 'echo'))).join('');
  const dropRow = methodId === 'otoshikomi'
    ? `<div class="tana-row"><span class="tana-k">落とす</span><span class="tana-v">底から ${(pref.drop != null ? pref.drop : METHODS.otoshikomi.offBottom).toFixed(0)}m</span>${btn('tanaDrop', '−1', ' data-d="-1"')}${btn('tanaDrop', '+1', ' data-d="1"')}</div>`
    : '';
  return `<div class="tana-row"><span class="tana-k">${methodId === 'otoshikomi' ? 'サビキの層' : '棚'}</span><span class="tana-v">${S.esc(tanaLabel(pref))}</span>${btn('tanaStep', '−1', ' data-d="-1"')}${btn('tanaStep', '+1', ' data-d="1"')}</div><div class="tana-row">${modes}</div>${dropRow}`;
}

/** The buttons and the [ ] keys of the 棚 row. */
function tanaCmd(act, b) {
  const v = app.voyage;
  if (!v || !TANA_METHODS.includes(v.method)) return;
  const id = v.method;
  const pref = v.tanaPref[id] || { mode: 'auto', value: 3, drop: null };
  const line = v.op && v.op.lines && v.op.lines[0];
  const depthNow = v.obs.cols.length ? v.obs.cols[v.obs.cols.length - 1].bottom : 30;
  if (act === 'tanaMode') {
    const m = b.dataset.mode;
    if (m === 'echo') {
      app.tanaPick = !app.tanaPick;
      toast(app.tanaPick ? '魚探の反応を押して棚を選んでください' : '反応の選択をやめました');
      return;
    }
    app.tanaPick = false;
    if (m === 'auto') setTanaPref(v, id, { mode: 'auto' });
    else if (m === 'bottom') setTanaPref(v, id, { mode: 'bottom', value: pref.mode === 'bottom' ? pref.value : 3 });
    else setTanaPref(v, id, { mode: 'top', value: pref.mode === 'top' ? pref.value : Math.round(line && line.tana != null ? line.tana : depthNow * 0.5) });
    return;
  }
  if (act === 'tanaDrop') {
    setTanaPref(v, id, { drop: (pref.drop != null ? pref.drop : METHODS.otoshikomi.offBottom) + Number(b.dataset.d) });
    return;
  }
  const d = Number(b.dataset.d);
  if (pref.mode === 'auto') {
    // from the automatic tana: start fixing it from where the line is now (上から), then 1 m up or down
    const now = line && line.tana != null ? line.tana : depthNow * 0.5;
    const p2 = setTanaPref(v, id, { mode: 'top', value: Math.round(now) + d });
    toast(`棚：上から ${p2.value.toFixed(0)}m に固定しました（自動に戻すには「自動」）`);
    return;
  }
  const [lo, hi] = TANA_RANGE[pref.mode];
  const next = Math.max(lo, Math.min(hi, pref.value + d));
  setTanaPref(v, id, { value: next });
}

/** One line per soaking longline (shown whatever else is going on). */
function lineSoakNote(v) {
  const many = v.equip.lineCount > 1;
  return soakingLines(v)
    .map(({ line, buoy }) => {
      const bait = Math.round(baitLeft(line, v.world.time) * 100);
      return `<div class="op-note ll-note">${many ? `${lineNo(v, line)}番の縄` : '延縄'}：${S.esc(longlineLabel(line, null, v.world.time))}・餌の残り目安${bait}%・ブイまで${Math.round(buoy.dist)}m（揚げ縄 L）</div>`;
    })
    .join('');
}

const guideOpen = () => !$('guide').hidden; // the first-time guide card is up: the big notice goes to a toast instead
const goodToastSeen = new WeakMap(); // voyage -> the fish whose 良型 toast was shown (once per fish per voyage)

const landedNow = []; // fish landed since the last frame, for the sea picture: { species, kg }

/** The catch aboard for the sea picture: one entry per species with its count and mean weight. */
function holdForScene(v) {
  const out = [];
  for (const [species, c] of Object.entries(v.hold.counts)) {
    let n = 0;
    let kg = 0;
    for (const [size, k] of Object.entries(c)) {
      const sz = SPECIES[species].sizes[size];
      if (!k || !sz) continue;
      n += k;
      kg += k * sz.kg;
    }
    if (n) out.push({ species, n, kg: kg / n });
  }
  return out;
}

function consumeEvents(v) {
  let landed = 0;
  for (const ev of v.events) {
    if (ev.id <= app.seenEvent) continue;
    app.seenEvent = ev.id;
    if (ev.type === 'radio') sound.event('radio');
    if (ev.type === 'sighting') sound.event('ui');
    if (ev.type === 'goodEcho') {
      if (app.fishAlarm) sound.event('alarm');
      // いい反応: the sounder's border glows once for 2 s, and 「印に残す」 stays in its title for 20 s
      const sp = $('sounderPanel');
      sp.classList.remove('glow');
      void sp.offsetWidth;
      sp.classList.add('glow');
      window.setTimeout(() => sp.classList.remove('glow'), 2100);
      $('sounderMark').hidden = false;
      clearTimeout(app.markBtnTimer);
      app.markBtnTimer = window.setTimeout(() => { $('sounderMark').hidden = true; }, 20000);
    }
    if (ev.type === 'bigCatch') {
      // the big notice (and its sound) only for a fish 1.6 times its size's weight and 1 kg or more; a 良型 is a plain toast, once per fish per voyage
      const nominal = (SPECIES[ev.species].sizes[ev.size] || { kg: 0 }).kg;
      const grand = nominal > 0 && ev.w >= nominal * 1.6 && ev.w >= 1;
      const text = `${SPECIES[ev.species].name} ${ev.w.toFixed(2)}kg`;
      if (grand) sound.event('big');
      if (grand && !guideOpen()) {
        const bb = $('bigBanner');
        bb.innerHTML = `<b>大物！ ${S.esc(SPECIES[ev.species].name)}</b><span class="w">${ev.w.toFixed(2)}kg</span><small>${ev.record ? '自己記録' : `並の${(ev.w / nominal).toFixed(1)}倍`}</small>`;
        bb.hidden = false;
        clearTimeout(app.bigBannerTimer);
        app.bigBannerTimer = window.setTimeout(() => { bb.hidden = true; }, 2500);
      } else if (grand) toast(`大物！ ${text}${ev.record ? '（自己記録）' : ''}`);
      else {
        let seen = goodToastSeen.get(v);
        if (!seen) goodToastSeen.set(v, (seen = new Set()));
        if (!seen.has(ev.species)) {
          seen.add(ev.species);
          toast(`良型 ${text}${ev.record ? '（自己記録）' : ''}`);
        }
      }
    }
    if (ev.type === 'landed') {
      sound.event('land');
      landed += ev.fish.length;
      for (const f of ev.fish) landedNow.push({ species: f.species, kg: f.kg });
      const by = {};
      for (const f of ev.fish) {
        const name = SPECIES[f.species].sizes[f.size].label;
        by[name] = (by[name] || 0) + 1;
      }
      app.lastFeed = `${fmtClock(ev.t)} 取り込み：${Object.entries(by).map(([k, n]) => `${k}×${n}`).join('・')}`;
      app.feedAt = performance.now();
    }
  }
  return landed;
}

// ---------------------------------------------------------------- loop
let bathyAt = 0;
let sonarAt = 0;
let sounderAt = 0;
let sounderSeen = -1;
let chartAt = 0; // the chart is redrawn at most 10 (enlarged: 20) times a second
let chartSkip = false;
let heavyDrawn = false;
let last3d = 0;
// sea-picture resolution steps: lowered when frames are slow, raised again when there is room
const PIXEL_STEPS = [2, 1.5, 1.25, 1, 0.75, 0.6];
let pixelStep = PIXEL_STEPS.findIndex((r) => r <= Math.min(window.devicePixelRatio || 1, 2));
let slowFor = 0;
let fastFor = 0;
// 表示の軽さ: the player's choice for a phone that stutters (a UI preference kept in this browser, not in the save)
const PERF_KEY = 'ryoshi-game:perf';
function loadPerf() {
  try {
    const o = JSON.parse(window.localStorage.getItem(PERF_KEY) || '{}');
    return { quality: ['auto', 'light', 'lowest'].includes(o.quality) ? o.quality : 'auto', show: !!o.show };
  } catch {
    return { quality: 'auto', show: false };
  }
}
app.perf = loadPerf();
try {
  app.autoLayout = window.localStorage.getItem('ryoshi-game:autoLayout') !== 'off';
} catch {
  app.autoLayout = true;
}
try {
  app.chartAhead = window.localStorage.getItem('ryoshi-game:chartAhead') === '1';
} catch {
  app.chartAhead = false;
}
app.chartPan = null;
try {
  app.seasonTab = window.localStorage.getItem('ryoshi-game:seasonTab') || 'season';
} catch {
  app.seasonTab = 'season';
}
// 魚群アラーム: on or off (kept in this browser)
const ALARM_KEY = 'ryoshi-game:fishAlarm';
try {
  app.fishAlarm = window.localStorage.getItem(ALARM_KEY) !== 'off';
} catch {
  app.fishAlarm = true;
}
function savePerf() {
  try {
    window.localStorage.setItem(PERF_KEY, JSON.stringify(app.perf));
  } catch {
    /* not kept */
  }
}
/** The lowest picture step the choice allows: the picture is never sharper than this (the adaption may go lower). */
function perfFloorStep() {
  const base = PIXEL_STEPS.findIndex((r) => r <= Math.min(window.devicePixelRatio || 1, 2));
  if (app.perf.quality === 'light') return Math.max(base, PIXEL_STEPS.indexOf(1));
  if (app.perf.quality === 'lowest') return PIXEL_STEPS.length - 1;
  return base;
}
function applyPerf() {
  if (!scene || !scene.setPixelRatio) return;
  pixelStep = Math.max(pixelStep, perfFloorStep());
  scene.setPixelRatio(PIXEL_STEPS[pixelStep]);
  if (app.perf.quality === 'lowest') {
    minFrameMs = 30;
    capSince = Infinity; // fixed: not retried
  } else if (minFrameMs > 20 && capSince === Infinity) minFrameMs = 12;
  setCanvasDprCap(app.perf.quality === 'auto' ? 1.5 : 1); // the 2D instruments: a phone's 2.6-3x ratio is drawn at 1.5x (1x when asked for light)
  $('perfBox').hidden = !app.perf.show;
}
// what the last seconds cost, for the readout
const perfStat = { js: [], dts: [], long: [], at: 0 };
try {
  new window.PerformanceObserver((l) => {
    for (const e of l.getEntries()) perfStat.long.push([e.startTime, e.duration]);
  }).observe({ entryTypes: ['longtask'] });
} catch {
  /* not supported */
}
// PLAN_R15 段5: where a frame's time goes. A frame is cut into sections and each is timed with performance.now() (only while the
// readout is on). The last 10 seconds of frames live in a ring of fixed arrays, so a frame adds nothing to the garbage.
const SEC_NAMES = ['海の計算', '海図', '魚探', 'ソナー', '景色', '帯', 'そのほか'];
const SEC_SHOWN = 6; // (the last, そのほか, is not listed in the maximum line)
const SEC = { sim: 0, chart: 1, sounder: 2, sonar: 3, scene: 4, hud: 5, other: 6 };
const RING = 1024; // (a frame comes at most every 12 ms: 833 in 10 seconds)
const LONG_FRAME_MS = 50;
const secRing = new Float32Array(RING * SEC_NAMES.length);
const ringAt = new Float64Array(RING);
const ringLong = new Int8Array(RING); // the longest section of a frame over 50 ms, or -1
const secNow = new Float64Array(SEC_NAMES.length);
let ringHead = 0;
let lapAt = 0;
let perfOn = false;
/** Gives the time since the last lap to section `i`. */
function lap(i) {
  if (!perfOn) return;
  const t = performance.now();
  secNow[i] += t - lapAt;
  lapAt = t;
}
/** The last 10 seconds, per section: the maximum, the average, and how many long frames each section led. */
function perfSummary(now) {
  const n = SEC_NAMES.length;
  const max = new Array(n).fill(0);
  const sum = new Array(n).fill(0);
  const longBy = new Array(n).fill(0);
  let frames = 0;
  for (let i = 0; i < RING; i++) {
    if (ringAt[i] <= 0 || now - ringAt[i] >= 10000) continue;
    frames++;
    for (let k = 0; k < n; k++) {
      const x = secRing[i * n + k];
      if (x > max[k]) max[k] = x;
      sum[k] += x;
    }
    if (ringLong[i] >= 0) longBy[ringLong[i]]++;
  }
  const avg = sum.map((x) => (frames ? x / frames : 0));
  const named = (arr) => Object.fromEntries(SEC_NAMES.map((nm, k) => [nm, arr[k]]));
  return { frames, long: longBy.reduce((a, b) => a + b, 0), max: named(max), avg: named(avg), longBy: named(longBy) };
}
/** The two readout lines: who led the long frames, and the maximum of each section. */
function perfPartsLines(now) {
  const sm = perfSummary(now);
  const lead = SEC_NAMES.map((nm, k) => [nm, sm.longBy[nm]]).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
  const l1 = `長いコマの主：${lead.length ? lead.map(([nm, c]) => `${nm} ${c}回`).join('・') : 'なし'}（直近10秒）`;
  const l2 = `最大：${SEC_NAMES.slice(0, SEC_SHOWN).map((nm) => `${nm} ${sm.max[nm].toFixed(0)}ms`).join('／')}`;
  return `${l1}\n${l2}`;
}
function perfSample(jsMs, realDt, now) {
  if (!app.perf.show) return;
  if (perfOn) {
    const i = ringHead;
    ringHead = (ringHead + 1) % RING;
    ringAt[i] = now;
    let top = 0;
    let dom = -1;
    for (let k = 0; k < SEC_NAMES.length; k++) {
      secRing[i * SEC_NAMES.length + k] = secNow[k];
      if (secNow[k] > top) {
        top = secNow[k];
        dom = k;
      }
    }
    ringLong[i] = jsMs > LONG_FRAME_MS ? dom : -1;
  }
  perfStat.js.push(jsMs);
  perfStat.dts.push(realDt * 1000);
  if (now - perfStat.at < 500) return;
  perfStat.at = now;
  const n = perfStat.dts.length;
  if (!n) return;
  const avgDt = perfStat.dts.reduce((a, b) => a + b, 0) / n;
  const avgJs = perfStat.js.reduce((a, b) => a + b, 0) / n;
  const maxJs = Math.max(...perfStat.js);
  perfStat.js.length = 0;
  perfStat.dts.length = 0;
  perfStat.long = perfStat.long.filter(([s]) => now - s < 10000);
  const worst = perfStat.long.reduce((a, [, d]) => Math.max(a, d), 0);
  const info = scene && scene.info ? scene.info() : null;
  $('perfBox').textContent = `${(1000 / avgDt).toFixed(0)}fps  処理${avgJs.toFixed(1)}ms(最大${maxJs.toFixed(0)})  時計×${(app.clockRate || 0).toFixed(0)}（予定×${app.clockTarget || 0}）\n解像度×${PIXEL_STEPS[pixelStep]}  上限${minFrameMs > 20 ? 30 : 60}fps  質:${app.perf.quality}\n長い処理 10秒に${perfStat.long.length}回(最大${worst.toFixed(0)}ms)${info ? `\n景色 ${info.ms.toFixed(1)}ms 描${info.drawn}／省${info.skipped}・${info.width}x${info.height}` : ''}\n${perfPartsLines(now)}`;
}

// Frame pacing: a 90/120 Hz screen asks for a frame every 8-11 ms, twice the work for no gain (the picture is slow water and a
// chart). The page works at most every ~14 ms (60 a second). If even the smallest picture cannot keep up, it works every 30 ms
// (an even 30 a second looks smoother than a ragged 25), and tries 60 again after a minute.
let minFrameMs = 12;
let capSince = 0;
let lastRunAt = 0;
let frameNo = 0;
function adaptQuality(realDt, now) {
  if (!scene || !scene.setPixelRatio || realDt <= 0) return;
  if (minFrameMs > 20) {
    if (now - capSince > 60000) minFrameMs = 12; // try 60 again
    return;
  }
  // below about 35 frames a second for a second and a half: draw fewer pixels (the picture is the heaviest part on a phone)
  if (realDt > 0.029) {
    slowFor += realDt;
    fastFor = 0;
  } else if (realDt < 0.02) {
    fastFor += realDt;
    slowFor = 0;
  }
  const base = perfFloorStep();
  if (slowFor > 1.5 && pixelStep < PIXEL_STEPS.length - 1) {
    pixelStep += 1;
    slowFor = 0;
    scene.setPixelRatio(PIXEL_STEPS[pixelStep]);
  } else if (slowFor > 1.5 && pixelStep >= PIXEL_STEPS.length - 1) {
    minFrameMs = 30;
    capSince = now;
    slowFor = 0;
  } else if (fastFor > 15 && pixelStep > base) {
    pixelStep -= 1;
    fastFor = 0;
    scene.setPixelRatio(PIXEL_STEPS[pixelStep]);
  }
}
let guideAt = 0;
/** Where the guide state lives: this browser's storage (a UI preference, not the save). */
function guideStore() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
let guide = loadGuide(guideStore());
app.guideOff = guide.off;
// sound (item 12): made in the browser; starts on the first touch or key (a browser rule)
const sound = createSound(loadSoundLevel(guideStore()));
// (older iOS Safari only lets audio start from touchend/click, so listen to those too)
for (const evName of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(evName, () => sound.unlock(), { passive: true });
function soundLabel() {
  return SOUND_LEVELS[sound.level].label;
}
/** The 音 button: short, so it fits the bottom row of a small phone. */
function soundButton() {
  return `音<small>${SOUND_LEVELS[sound.level].label.replace('音：', '')}</small>`;
}
function cycleSound() {
  const i = nextSoundLevel(sound.level);
  sound.setLevel(i);
  saveSoundLevel(guideStore(), i);
  $('btnSound').innerHTML = soundButton();
  toast(soundLabel());
}

/** The guide card at sea: follows what the player is doing; never touches the simulation. */
function updateGuide(v, now) {
  if (now - guideAt < 300) return;
  guideAt = now;
  const el = $('guide');
  const r = guideNow(guideView(v, { portX: PORT.dock.x, portY: PORT.dock.y }), guide, { everFished: !app.guideNewcomer });
  if (r.passed.length) {
    guide.done.push(...r.passed.filter((id) => !guide.done.includes(id)));
    saveGuide(guideStore(), guide);
  }
  const hide = !r.note || app.chartBig || v.phase !== 'sea'; // the open chart has its own hints
  app.guideNote = hide ? null : r.note;
  if (hide) {
    if (!el.hidden) el.hidden = true;
    return;
  }
  if ($('guideText').textContent !== r.note.text) {
    $('guideTitle').textContent = r.note.title;
    $('guideText').textContent = r.note.text;
  }
  if (el.hidden) {
    el.hidden = false;
    layoutHud();
  }
}
let cuesAt = 0;
let cuesNow = [];
let bathyNow = null;
let sideAt = 0;
let lastFrame = performance.now();
let realTime = 0;
function frame(now) {
  if (now - lastRunAt < minFrameMs) {
    requestAnimationFrame(frame);
    return;
  }
  lastRunAt = now;
  const jsT0 = performance.now();
  perfOn = !!app.perf.show;
  if (perfOn) {
    secNow.fill(0);
    lapAt = jsT0;
  }
  const realDt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  realTime += realDt;
  const v = app.voyage;
  let newLandings = [];
  chartSkip = false;
  heavyDrawn = false; // at most one big picture (chart, sounder, sonar, depth map) is painted in a frame: the others wait for the next
  adaptQuality(realDt, now);
  if (!(app.screen === 'sea' && v)) sound.update({ atSea: false }); // in port: only the harbour's soft sea
  if (app.screen === 'sea' && v) {
    // rudder from held keys / buttons
    const rIn = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    // sped up (×2, ×4) the game clock runs that many times faster, so the same press would turn the boat that many times as far:
    // the rudder is eased by the same factor, and a tap turns the boat as much as it does at ×1 (the arc is wider, not the reaction faster)
    const rEff = rIn / (TIME.USER_MULT[app.speedIdx] || 1);
    if (rIn !== lastRudderInput || (rIn !== 0 && Math.abs(v.boat.rudder - rEff) > 1e-9 && now - lastRudderTry > 400)) {
      lastRudderTry = now;
      if (rIn !== 0 || !v.autopilot) {
        const r = setHelm(v, { rudder: rEff });
        if (!r.ok && rIn !== 0) toast(r.reason);
      }
      lastRudderInput = rIn;
    }
    if (!app.paused && $('modal').hidden) {
      app.seaRealS += realDt;
      const sit = v.autopilot ? 'auto' : isTrolling(v) || (isLonglining(v) && v.op.kind === 'set') ? 'troll' : isOperating(v) ? 'operate' : 'sail';
      const scale = TIME.SCALE[sit] * TIME.USER_MULT[app.speedIdx];
      v.viewScale = TIME.SCALE[sit]; // (the sonar's turn: 15 s of the screen at ×1; the speed-up makes it quicker)
      v.alarmOn = app.fishAlarm;
      // the simulation gets a slice of each frame (11 ms; 22 ms at 30 fps): on a slow phone at a high speed the game then runs a
      // little slower than the clock instead of freezing the screen. What is not done stays owed, but never more than a few frames' worth.
      lap(SEC.other);
      const budgetEnd = performance.now() + (minFrameMs > 20 ? 22 : 11);
      const t0 = v.world.time;
      app.carry = advanceVoyage(v, realDt * scale, app.carry, SIM.MAX_STEPS_PER_ADVANCE, () => performance.now() > budgetEnd);
      lap(SEC.sim);
      app.carry = Math.min(app.carry, Math.max(1, realDt * scale * 4));
      if (realDt > 0) app.clockRate = (app.clockRate || 0) * 0.95 + ((v.world.time - t0) / realDt) * 0.05;
      app.clockTarget = scale;
    }
    const n = consumeEvents(v);
    if (n) newLandings = landedNow.slice(0, 12);
    landedNow.length = 0;
    // sound follows what is on screen: speed, wind, a line being wound up, birds nearby
    const lines = isOperating(v) && v.op.lines ? v.op.lines : [];
    const birds = cuesNow.filter((c) => c.kind === 'birds').reduce((a, c) => Math.max(a, c.strength * Math.max(0, 1 - Math.hypot(c.x - v.boat.x, c.y - v.boat.y) / 700)), 0);
    sound.update({
      atSea: v.phase === 'sea' && !app.paused,
      speed: Math.hypot(v.boat.vx || 0, v.boat.vy || 0) + Math.abs(v.boat.speed) * 0.5,
      wind: v.world.cond.windSpeed,
      retrieving: lines.some((l) => l.phase === 'retrieve' || l.phase === 'haul'),
      birds,
    });
    // the voyage in progress is saved every few seconds (and when the page is hidden)
    if (v.phase === 'sea' && now - lastVoyageSave > 10000) saveVoyageNow();
    lap(SEC.other);
    updateHud(now);
    lap(SEC.hud);
    const trollSel = v.method === 'troll' || isTrolling(v);
    const llPlan = v.method === 'longline' && !isOperating(v) && !lineInWater(v);
    let route = null;
    if (isTrolling(v)) route = { points: v.op.route.points, live: true };
    else if (v.method === 'troll') {
      const rt = trollRouteFrom(v);
      if (rt.ok) route = { points: rt.points, live: false };
    } else if (llPlan) {
      const rt = lineRouteFrom(v);
      if (rt.ok) route = { points: rt.points, live: false, color: 'rgba(255,198,92,0.9)' };
    } else if (v.autopilot && v.autopilot.kind === 'route') {
      route = { points: [{ x: v.boat.x, y: v.boat.y }, ...v.autopilot.route.slice(v.autopilot.leg)], live: false, color: 'rgba(255,255,255,0.95)' };
    } else if (v.plannedRoute.length) {
      route = { points: [{ x: v.boat.x, y: v.boat.y }, ...v.plannedRoute], live: false, color: 'rgba(255,255,255,0.85)' };
    }
    let hint = '';
    if (trollSel) hint = app.chartBig ? 'クリックで曳縄の経由点を追加（最大6）・Xで消去' : '曳縄：クリックで海図を拡大して航路を指定';
    else if (llPlan) hint = app.chartBig ? 'クリックで縄を張る向き（経由点）を指定・Xで消去' : '延縄：クリックで海図を拡大して張る向きを指定';
    else if (app.chartBig) hint = v.plannedRoute.length ? 'クリックで経由点を追加・G で航路に沿って移動・X で消去' : 'クリックで行き先（経由点）を置くと、G でそこへ移動できます';
    const reps = chartReports([...app.profile.knowledge.reports, ...v.heard], v.day);
    const many = v.equip.lineCount > 1;
    const chartLines = (v.lines || []).filter((l) => l.state !== 'aboard').map((l) => ({ line: l, label: `${many ? `${lineNo(v, l)}番 ` : ''}${longlineLabel(l, l === v.line ? v.op : null, v.world.time)}` }));
    updateGuide(v, now);
    lap(SEC.other);
    const bathyMode = depthMapMode(v.equip.sounder);
    if (now - bathyAt > (bathyMode === 'map' ? 500 : 2000) && !heavyDrawn) { // (the colour layer and contours of the measured depths: only the tiles whose cells changed are built again, a few ms at a time)
      bathyAt = now;
      heavyDrawn = true;
      bathyNow = bathyCanvas(ownCells(), v.bathy && v.bathy.cells, { mode: bathyMode });
    }
    if (app.chartBig) {
      // the hint and the route buttons live under the map (not drawn over it)
      const hEl = $('chartHint');
      const ph0 = hudMode();
      // phones: a short hint (no keyboard keys to mention)
      const hintShown = (ph0.land || ph0.port ? (trollSel ? '地図をタップして曳縄の航路' : llPlan ? '地図をタップして縄を張る向き' : '地図をタップして行き先を置く') : hint) + (ph0.land || ph0.port ? '・長押しで印' : '・長押し（右クリック）で印');
      if (hEl.textContent !== hintShown) hEl.textContent = hintShown;
      // the newest message stays readable while the chart covers the message list
      const last = v.messages[v.messages.length - 1];
      const mt = last ? `${fmtClock(last.t)} ${last.text}` : '';
      if ($('chartMsg').textContent !== mt) $('chartMsg').textContent = mt;
      const canGo = v.plannedRoute.length > 0 && !isTrolling(v) && !isLonglining(v);
      if ($('chartGo').hidden === canGo) $('chartGo').hidden = !canGo;
      if ($('chartClear').hidden === (v.plannedRoute.length > 0)) $('chartClear').hidden = !v.plannedRoute.length;
      $('chartAll').classList.toggle('on', app.chartSpanIdx === 0);
      $('chartHome').hidden = !(app.chartPan && app.chartBig && app.chartSpanIdx !== 0);
      // on phones the status chips step aside: the time and depth go in the chart's title
      const ph = hudMode();
      const t = ph.land || ph.port ? `海図 ${fmtClock(v.world.time)}・水深${v.obs.cols.length ? v.obs.cols[v.obs.cols.length - 1].bottom.toFixed(0) : '--'}m・${areaNameAt(v.boat.x, v.boat.y)}` : app.narrowHeads && app.narrowHeads.chart ? '海図' : '海図（GPSプロッター）';
      if ($('chartTitle').textContent !== t) $('chartTitle').textContent = t;
    }
    if (now - chartAt >= 100) chartAt = now; // (at most 10 looks a second; most of them paint nothing: the map layer only moves)
    else chartSkip = true;
    if (!chartSkip && drawChart($('chart'), staticMap, v, { big: app.chartBig, span: CHART_SPANS[app.chartSpanIdx], dev: DEV, reports: reps, route, hint, lines: chartLines, bathy: bathyNow, saved: app.profile.marks, selected: app.markSel, fullMap: app.fullMap, smallSpan: SMALL_SPANS[app.smallSpanIdx], layers: app.chartLayers, pan: app.chartPan, ahead: !!app.chartAhead, driftLine: driftLinePts(v), driftStart: app.driftStart })) heavyDrawn = true;
    lap(SEC.chart);
    if ((app.sonarOpen || hudMode().inst) && v.sonar && now - sonarAt > 200 && !heavyDrawn) {
      sonarAt = now;
      heavyDrawn = true;
      const marks = [...(app.profile.marks || []), ...v.obs.marks.filter((m) => m.kind !== 'auto')];
      drawSonar($('sonar'), v.sonar, v.boat, marks, { depth: depthAt(v.boat.x, v.boat.y), cursor: app.sonarCursor });
    }
    lap(SEC.sonar);
    const sideCap = v.equip.sounder.side;
    if (app.sounderOpen && sideCap && app.sideOpen) {
      if (now - sideAt > 200 && !heavyDrawn) {
        sideAt = now;
        heavyDrawn = true;
        drawSideView($('sideview'), v.obs.side, sideCap.range);
      }
    } else if (app.sounderOpen && !heavyDrawn && now - sounderAt > 66 && (v.obs.pingCount !== sounderSeen || now - sounderAt > 400)) {
      // the picture only changes with a new ping (and the line markers): redraw then, not every frame
      heavyDrawn = true;
      sounderSeen = v.obs.pingCount;
      sounderAt = now;
      sounderView.draw(v.obs, { lines: isOperating(v) && v.op.lines ? v.op.lines : null, waterTemp: v.world.cond.waterTemp, readout: !!v.equip.sounder.readout, bottomId: !!v.equip.sounder.bottomId, set: app.sounderSet, hasLow: !!v.equip.sounder.low, freqLow: v.equip.sounder.freq && v.equip.sounder.freq.low, freqLabel: v.equip.sounder.freq && v.equip.sounder.freq.main });
    }
    lap(SEC.sounder);
    if (v.phase === 'docked') arriveAndSettle();
  }
  lap(SEC.other);
  // while the enlarged chart covers the view, the sea picture only needs a slow refresh
  frameNo++;
  // when the player asked for a lighter picture (or the page had to fall back to 30 frames a second) the sea is drawn every
  // other frame; a fish coming aboard is always drawn
  const halfRate = app.screen === 'sea' && (app.perf.quality !== 'auto' || minFrameMs > 20) && (frameNo & 1) === 1;
  const skip3d = ((app.chartBig && app.screen === 'sea' && now - last3d < 100) || halfRate) && !newLandings.length;
  if (scene && !skip3d) {
    last3d = now;
    const atSea = app.screen === 'sea' && v;
    const hl = atSea && isOperating(v) && METHODS[v.op.methodId].drift ? v.op.lines : null;
    const tl = atSea && isTrolling(v) ? v.op.lines : null;
    const slots = app.profile ? app.profile.boat.slots : {};
    const itemAt = (id) => (slots[id] ? slots[id].itemId : null);
    const reels = atSea
      ? Object.fromEntries(v.equip.rigs.map((r) => [STATION_OF[r.label] || 'starboard', r.reelId]))
      : { starboard: itemAt('starboard_reel'), port: itemAt('port_reel'), bowStarboard: itemAt('bow_starboard_reel'), bowPort: itemAt('bow_port_reel') };
    const worker = (lines) => lines.find((l, i) => (v.op.worker === i));
    const busy = hl ? worker(hl) : tl ? worker(tl) : null;
    const llOp = atSea && isLonglining(v) ? v.op : null;
    let station = 'helm';
    if (hl) station = stationOfLine(busy || hl.find((l) => !l.machine) || hl[0]);
    else if (tl) station = 'stern';
    else if (llOp) station = llOp.kind === 'set' ? 'stern' : 'hauler';
    let working = busy ? (hl ? busy.phase : { haul: 'retrieve', fight: 'retrieve', deploy: 'unhook' }[busy.phase] || busy.phase) : null;
    if (llOp) working = llOp.kind === 'set' ? 'prep' : llOp.phase === 'unhook' ? 'unhook' : 'retrieve';
    // the deckhand: the second pair of hands goes where the second job is
    let crewStation = 'fishbox';
    let crewWorking = false;
    if (atSea && v.crew && isOperating(v)) {
      const second = v.op.busy && v.op.busy.length > 1 ? v.op.busy[1] : null;
      if (hl && second != null) {
        crewStation = stationOfLine(hl[second]);
        crewWorking = true;
      } else if (tl && second != null) {
        crewStation = 'sternPort';
        crewWorking = true;
      } else if (llOp && llOp.kind === 'haul') {
        crewStation = 'haulerAft';
        crewWorking = !!llOp.crewJob;
      } else if (llOp) crewStation = 'sternPort';
    }
    const lineBuoys = atSea ? (v.lines || []).filter((l) => l.state !== 'aboard').flatMap((l) => buoys(l).filter((bu, i) => i === 0 || l.state !== 'setting')) : null;
    const longlineId = atSea ? v.equip.longlineId : Object.values(slots).map((x) => x && x.itemId).find((id) => id && EQUIPMENT[id].type === 'longline') || null;
    const haulerId = atSea ? v.equip.haulerId : Object.values(slots).map((x) => x && x.itemId).find((id) => id && EQUIPMENT[id].type === 'hauler') || null;
    // surface signs (鳥山・ナブラ・潮目) worked out from the sea, refreshed twice a second
    if (atSea && now - cuesAt > 500) {
      cuesAt = now;
      cuesNow = surfaceCues(v.world).filter((c) => Math.hypot(c.x - v.boat.x, c.y - v.boat.y) < 2600);
    }
    // the enlarged chart covers the whole sea screen (PC: chart, sounder and the right column fill it; phones: it fills the room above
    // the buttons): the sea picture is not drawn then, and comes back when the chart is closed (R10 段3)
    if (atSea && app.chartBig && !app.seaCenter) app.skipped3d = (app.skipped3d || 0) + 1;
    else {
      app.rendered3d = (app.rendered3d || 0) + 1;
      scene.render({
        mode: atSea ? 'sea' : 'port',
        cues: atSea ? cuesNow : [],
        visibility: atSea ? visibilityAt(v.world.cond, v.world.time) : 3000,
        lightsOn: !!(atSea && v.equip.lights && isOperating(v) && METHODS[v.op.methodId].lights),
        boat: atSea ? v.boat : { x: PORT.dock.x, y: PORT.dock.y + 20, heading: 0, speed: 0, vx: 0, vy: 0 },
        gameTime: atSea ? v.world.time : app.screen === 'receipt' ? 13 * 3600 : portHours().depart + 1800,
        sun: atSea ? v.world.cond.sun : portHours(),
        season: atSea ? v.world.cond.season && v.world.cond.season.id : calendarOf(portDay()).season,
        windSpeed: atSea ? v.world.cond.windSpeed : 3,
        boatModel: atSea ? v.modelId : app.profile ? app.profile.boat.model : 'skiff_1',
        reels,
        lightsId: atSea ? v.equip.lightsId : Object.values(slots).map((x) => x && x.itemId).find((id) => id && EQUIPMENT[id].type === 'lights') || null,
        trollId: atSea ? v.equip.trollId : Object.values(slots).map((x) => x && x.itemId).find((id) => id && EQUIPMENT[id].type === 'troll') || null,
        hlLines: hl ? hl.map((l) => ({ station: stationOfLine(l), active: ['drop', 'fish', 'adjust', 'retrieve', 'fight', 'jig', 'sabiki', 'snag'].includes(l.phase), depth: l.depth, phase: l.phase, hooked: l.hooks ? l.hooks.filter((h) => h.fish).length : 0 })) : null,
        trollLines: tl ? tl.map((l) => ({ active: l.phase === 'tow' || l.phase === 'fight' || (l.phase === 'haul'), offset: l.offset != null ? l.offset : l.side * 3, len: l.phase === 'haul' ? l.haulLeft : 40, phase: l.phase })) : null,
        working,
        longlineId,
        haulerId,
        crew: atSea ? v.crew : 0,
        crewStation,
        crewWorking,
        buoys: lineBuoys,
        llMode: llOp ? llOp.kind : null,
        station,
        weather: atSea && v.world.cond.weather ? v.world.cond.weather.kind : 'fine',
        windDir: atSea ? v.world.cond.windDir : 0.7,
        swell: !!(atSea && v.world.cond.weather && v.world.cond.weather.typhoon),
        murk: !!(atSea && v.world.cond.afterRough),
        method: atSea && v.op && (isOperating(v) || isTrolling(v) || isLonglining(v)) ? v.op.methodId : null,
        hold: atSea ? holdForScene(v) : null,
        realTime,
        realDt,
        snapCamera,
        newLandings,
      });
    }
    lap(SEC.scene);
    snapCamera = false;
    if (layoutEdit) placeBoatHandle(); // (the mark follows the boat as drawn)
  }
  lap(SEC.other);
  perfSample(performance.now() - jsT0, realDt, now);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
async function boot() {
  await initScene();
  applyPerf();
  const res = loadSave(store);
  app.loadResult = res;
  if (res.status === 'none') {
    show('title');
  } else if (res.status === 'ok' || res.status === 'recovered') {
    app.profile = res.profile;
    configureCalendar(app.profile.seasonDays || 15); // before any voyage is rebuilt
    app.revision = res.revision;
    app.saveStatus = { ok: true, at: res.savedAt, reason: '読み込み' };
    const notes = [];
    if (res.status === 'recovered') notes.push(`最新のセーブが読めなかったため、1つ前のセーブから復元しました（読めなかったデータは「${res.quarantineKey}」に残しています）。`);
    // 第5期: a save made before the new sea (schema 12 or older) gets the new chart notice once, and is written back as the new version
    const newSea = res.status === 'ok' && res.migratedFrom != null && res.migratedFrom < 13;
    // a voyage left open: resume it at sea if its snapshot is there and intact (not one made in the old sea)
    if (app.profile.activeVoyage) {
      let raw = null;
      try {
        raw = store.getItem(KEYS.voyage);
      } catch {
        raw = null;
      }
      const rv = newSea ? { ok: false, reason: '海図が新しくなったため' } : raw ? restoreVoyage(raw, app.profile.activeVoyage) : { ok: false, reason: '海上の保存データがありません' };
      if (rv.ok) {
        enterSea(rv.voyage);
        toast('海上から再開しました');
        rv.voyage.messages.push({ id: rv.voyage.msgSeq++, t: rv.voyage.world.time, text: '前回の続きから再開しました（海上で保存した時点から）。', level: 'info' });
        $('loading').hidden = true;
        finishBoot();
        return;
      }
      const ir = resolveInterruptedVoyage(app.profile);
      commit(ir.profile, '中断した航海の整理');
      notes.push(`${ir.interrupted.day}日目の航海は再開できなかったため（${rv.reason}）、漁獲・経費・経験は記録されていません。`);
    }
    if (newSea) {
      notes.push(NEW_SEA_NOTE);
      commit(app.profile, '海図の更新');
    }
    app.notice = notes.join(' ');
    show('port');
  } else {
    show('saveProblem');
  }
  $('loading').hidden = true;
  finishBoot();
}

function finishBoot() {
  if (DEV) {
    const d = document.createElement('div');
    d.className = 'dev-banner';
    d.textContent = '開発モード：海図に魚群（開発表示）を表示中。通常プレイの情報ではありません。';
    document.body.appendChild(d);
    window.__ryoshi = devApi();
  }
  requestAnimationFrame((t) => {
    lastFrame = t;
    frame(t);
  });
}

/** Dev/test hooks (only with ?dev=1). Reads state; teleport is a test convenience. */
function devApi() {
  return {
    app,
    calendarDays,
    renderInfo: () => (scene && scene.info ? scene.info() : null),
    perfParts: () => perfSummary(performance.now()),
    state() {
      const v = app.voyage;
      return {
        screen: app.screen,
        funds: app.profile && app.profile.funds,
        day: app.profile && app.profile.day,
        level: app.profile && levelFromXp(app.profile.methods.handline.xp),
        xp: app.profile && app.profile.methods.handline.xp,
        reel: app.profile && app.profile.boat.slots.starboard_reel.itemId,
        troll: app.profile ? Object.values(app.profile.boat.slots).map((x) => x && x.itemId).find((id) => id && EQUIPMENT[id].type === 'troll') || null : null,
        trollXp: app.profile && app.profile.methods.troll.xp,
        boatModel: app.profile && app.profile.boat.model,
        hireCrew: app.hireCrew,
        boatUid: app.profile && app.profile.boat.uid,
        slots: app.profile && Object.fromEntries(Object.entries(app.profile.boat.slots).map(([k, x]) => [k, x ? `${x.itemId}#${x.uid}` : null])),
        storage: app.profile && app.profile.storage.map((x) => `${x.itemId}#${x.uid}`),
        boatHistory: app.profile && app.profile.boatHistory.length,
        reports: app.profile && app.profile.knowledge.reports.length,
        candidates: (app.candidates || []).map((c) => ({ key: c.key, letter: c.letter, labels: c.labels, feasible: c.feasible.ok })),
        revision: app.revision,
        saveStatus: app.saveStatus,
        fullscreen: !!fullscreenElement(),
        voyage: v && {
          id: v.id,
          time: v.world.time,
          boat: { x: v.boat.x, y: v.boat.y, heading: v.boat.heading, speed: v.boat.speed, throttle: v.boat.throttle },
          operating: isOperating(v),
          opState: v.op ? v.op.state : null,
          hold: v.hold,
          logs: v.logs.length,
          autopilot: v.autopilot ? v.autopilot.kind : null,
          method: v.method,
          trolling: isTrolling(v),
          heard: v.heard.length,
          plan: v.plan,
          route: isTrolling(v) ? v.op.route.points : v.plannedRoute,
          phase: v.phase,
          boatModel: v.modelId,
          opLines: v.op && v.op.lines ? v.op.lines.map((l) => ({ label: l.label || (l.side < 0 ? '左舷' : '右舷'), phase: l.phase, waiting: !!l.waiting })) : null,
          line: v.line ? { state: v.line.state, hooks: v.line.hooks.length, buoys: buoys(v.line) } : null,
          lines: (v.lines || []).map((l) => ({ no: lineNo(v, l), state: l.state, hooks: l.hooks.length, buoys: buoys(l) })),
          worker: v.op ? v.op.worker : null,
          busy: v.op && v.op.busy ? v.op.busy.slice() : null,
          crew: v.crew,
          pings: v.obs.pingCount,
          schools: v.world.schools.map((s) => ({ id: s.id, counts: { ...s.counts } })),
          lastEcho: v.obs.cols.length ? v.obs.cols[v.obs.cols.length - 1].maxFish : 0,
        },
      };
    },
    /** Page coordinates of a world point on the sea chart (tests click the chart like a player). */
    chartView() {
      return chartViewOf($('chart'));
    },
    chartStats() {
      return { ...chartStats };
    },
    renders3d() {
      return { drawn: app.rendered3d || 0, skipped: app.skipped3d || 0 };
    },
    relayout() {
      layoutDirty = true;
      layoutHud();
    },
    showPortPage(id) {
      app.portTab = id;
      if (app.screen === 'port') show('port');
    },
    driftAid() {
      const v = app.voyage;
      return v ? { level: driftAidLevel(), line: (driftLinePts(v) || []).length, now: driftNow(v) } : null;
    },
    chartClusters() {
      const r = $('chart').getBoundingClientRect();
      return chartClustersOf($('chart')).map((c) => ({ ...c, cx: r.left + c.px, cy: r.top + c.py }));
    },
    chartPoint(x, y) {
      const c = $('chart');
      const r = c.getBoundingClientRect();
      const p = worldToChart(c, app.voyage, app.chartBig, x, y, app.chartBig ? CHART_SPANS[app.chartSpanIdx] : null);
      return { x: r.left + p.px, y: r.top + p.py };
    },
    sound() {
      return { level: sound.level, ...sound.status };
    },
    cues() {
      return app.voyage ? surfaceCues(app.voyage.world) : [];
    },
    schoolCenters() {
      const v = app.voyage;
      if (!v) return [];
      return v.world.schools.map((s) => ({ id: s.id, species: s.species, ...schoolCenter(s, v.world.time), total: s.counts.s + s.counts.m + s.counts.l }));
    },
    speed(i) {
      app.speedIdx = i;
    },
    current() {
      const v = app.voyage;
      return v ? currentAt(v.world.cond, v.world.time, v.boat.x, v.boat.y) : null;
    },
    /** Fast-forward the same fixed-step simulation (equivalent to waiting). */
    fastForward(gameSeconds) {
      const v = app.voyage;
      if (!v) return;
      let left = gameSeconds;
      while (left > 0 && v.phase !== 'docked') {
        const chunk = Math.min(300, left);
        app.carry = advanceVoyage(v, chunk, app.carry);
        left -= chunk;
      }
    },
  };
}

boot();
