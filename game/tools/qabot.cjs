// QA bot: plays every screen, tab and action a player can reach on PC and phone sizes and records
// errors, layout (overlaps, scrolling, clipping) and the time each step took; then measures the frame
// cost on two sizes with the CPU slowed 4x. It only reads the game (dev hooks for positions and fast-forward).
//
// Usage: node tools/qabot.cjs [flow|perf|all] [viewport ids, comma separated]
//   viewport ids: pc1280, pc1920, p7land, p7port, se   (perf runs on pc1280 and p7land)
// Output: tests/e2e/out/qa/<viewport>.json, perf-<viewport>.json and screenshots <viewport>-<nn>-<name>.png
'use strict';
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    return require('/opt/node-tools/node_modules/playwright');
  }
}
const { chromium, devices } = loadPlaywright();
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'tests', 'e2e', 'out', 'qa');
fs.mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VIEWPORTS = [
  { id: 'pc1280', name: 'PC 1280x800', ctx: { viewport: { width: 1280, height: 800 } }, touch: false, diff: 'easy' },
  { id: 'pc1920', name: 'PC 1920x1080', ctx: { viewport: { width: 1920, height: 1080 } }, touch: false, diff: 'normal' },
  { id: 'p7land', name: 'Pixel 7 横', ctx: { ...devices['Pixel 7 landscape'] }, touch: true, diff: 'hard' },
  { id: 'p7port', name: 'Pixel 7 縦', ctx: { ...devices['Pixel 7'] }, touch: true, diff: 'easy' },
  { id: 'se', name: 'iPhone SE 縦', ctx: { ...devices['iPhone SE'] }, touch: true, diff: 'normal' },
];
for (const v of VIEWPORTS) delete v.ctx.defaultBrowserType;

const mode = process.argv[2] || 'all';
const pick = process.argv[3] ? process.argv[3].split(',') : null;

// ------------------------------------------------------------------ in-page measurements
/** Layout of the sea HUD: panel rects, overlaps, inner scrolling, clipping, things off the screen. */
function seaLayoutInPage() {
  const ids = ['chartPanel', 'sounderPanel', 'sonarPanel', 'opPanel', 'msgs', 'hudTop', 'controls', 'helmGroup', 'guide', 'walkBar'];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const vis = (el) => {
    if (!el || el.hidden || el.offsetParent === null) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
    const b = el.getBoundingClientRect();
    return b.width > 0 && b.height > 0;
  };
  const rects = {};
  const scroll = [];
  const off = [];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!vis(el)) continue;
    if (id === 'msgs' && !el.textContent.trim()) continue;
    const b = el.getBoundingClientRect();
    rects[id] = { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) };
    if (el.scrollHeight > el.clientHeight + 2 && id !== 'controls') scroll.push({ id, scrollH: el.scrollHeight, clientH: el.clientHeight, hidden: el.scrollHeight - el.clientHeight, overflowY: getComputedStyle(el).overflowY });
    if (el.scrollWidth > el.clientWidth + 2) scroll.push({ id, scrollW: el.scrollWidth, clientW: el.clientWidth, hiddenX: el.scrollWidth - el.clientWidth, overflowX: getComputedStyle(el).overflowX });
    const o = { l: Math.max(0, -b.left), t: Math.max(0, -b.top), r: Math.max(0, b.right - vw), b: Math.max(0, b.bottom - vh) };
    if (o.l > 1 || o.t > 1 || o.r > 1 || o.b > 1) off.push({ id, ...Object.fromEntries(Object.entries(o).map(([k, x]) => [k, Math.round(x)])) });
  }
  const contains = (a, b) => {
    const A = document.getElementById(a);
    const B = document.getElementById(b);
    return A && B && (A.contains(B) || B.contains(A));
  };
  const overlaps = [];
  const keys = Object.keys(rects);
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = rects[keys[i]];
      const b = rects[keys[j]];
      if (contains(keys[i], keys[j])) continue;
      const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (w > 4 && h > 4) overlaps.push({ pair: `${keys[i]}/${keys[j]}`, w, h });
    }
  }
  // clipped text: visible buttons/chips in the HUD whose text does not fit, and HUD buttons outside the viewport
  const clipped = [];
  const offBtns = [];
  for (const el of document.querySelectorAll('#hud button, #hud .chip, #hudTop > *')) {
    if (!vis(el)) continue;
    const b = el.getBoundingClientRect();
    const txt = el.textContent.trim().slice(0, 24);
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2) clipped.push({ txt, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
    if (b.right > vw + 1 || b.bottom > vh + 1 || b.left < -1 || b.top < -1) offBtns.push({ txt, l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) });
  }
  // small touch targets (under 32 px either way) among the visible HUD buttons
  const small = [];
  for (const el of document.querySelectorAll('#hud button')) {
    if (!vis(el)) continue;
    const b = el.getBoundingClientRect();
    if (b.width < 32 || b.height < 28) small.push(`${el.textContent.trim().slice(0, 10)}(${Math.round(b.width)}x${Math.round(b.height)})`);
  }
  // labels broken over lines (e.g. 「ソナ／ー」): a short button label that takes more than one line
  const wrapped = [];
  for (const el of document.querySelectorAll('#hud button')) {
    if (!vis(el)) continue;
    const txt = el.textContent.trim();
    if (!txt) continue;
    const rg = document.createRange();
    rg.selectNodeContents(el);
    const tops = new Set([...rg.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top / 4)));
    if (tops.size > 1) {
      const b = el.getBoundingClientRect();
      wrapped.push(`${txt.slice(0, 12)}(${tops.size}行・${Math.round(b.width)}x${Math.round(b.height)}${b.bottom > vh ? `・下端${Math.round(b.bottom)}>${vh}` : ''})`);
    }
  }
  return { vw, vh, docScrollW: document.documentElement.scrollWidth, docScrollH: document.documentElement.scrollHeight, rects, overlaps, scroll, off, clipped: clipped.slice(0, 12), offBtns: offBtns.slice(0, 12), small: small.slice(0, 20), wrapped: wrapped.slice(0, 16), modalOpen: !document.getElementById('modal').hidden };
}

/** Port / receipt / modal pages: how much scrolling, anything wider than the screen. */
function pageLayoutInPage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const sc = document.getElementById('screen');
  const md = document.getElementById('modal');
  const r = {
    vw,
    vh,
    docScrollH: document.documentElement.scrollHeight,
    docScrollW: document.documentElement.scrollWidth,
    screen: sc && !sc.hidden ? { scrollH: sc.scrollHeight, clientH: sc.clientHeight, scrollW: sc.scrollWidth, clientW: sc.clientWidth, screens: +(sc.scrollHeight / Math.max(1, sc.clientHeight)).toFixed(2) } : null,
    modal: null,
    wide: [],
  };
  if (md && !md.hidden) {
    const card = md.querySelector('.card') || md.firstElementChild;
    const b = card ? card.getBoundingClientRect() : null;
    // the scrolling box of the modal: the modal itself or its card
    const box = [md, card, ...(card ? card.querySelectorAll('*') : [])].find((e) => e && e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
    r.modal = { card: b && { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }, scrollH: box ? box.scrollHeight : null, clientH: box ? box.clientHeight : null, box: box ? box.id || box.className : null };
  }
  const scope = md && !md.hidden ? md : sc;
  if (scope) {
    for (const el of scope.querySelectorAll('*')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (b.right > vw + 2 || b.left < -2) {
        // skip children of horizontally scrolling wrappers (tables in .table-wrap)
        let p = el.parentElement;
        let inScroller = false;
        while (p && p !== scope) {
          if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) inScroller = true;
          p = p.parentElement;
        }
        if (!inScroller) r.wide.push({ el: `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}`, l: Math.round(b.left), r: Math.round(b.right), txt: el.textContent.trim().slice(0, 20) });
      }
    }
    r.wide = r.wide.slice(0, 6);
  }
  // clipped buttons on the page
  r.clipped = [];
  for (const el of (scope || document).querySelectorAll('button')) {
    const b = el.getBoundingClientRect();
    if (b.width === 0) continue;
    if (el.scrollWidth > el.clientWidth + 1) r.clipped.push({ txt: el.textContent.trim().slice(0, 20), sw: el.scrollWidth, cw: el.clientWidth });
  }
  r.clipped = r.clipped.slice(0, 8);
  return r;
}

// ------------------------------------------------------------------ the flow on one viewport
async function runFlow(browser, port, vp) {
  const R = { vp: vp.id, name: vp.name, diff: vp.diff, startedAt: new Date().toISOString(), steps: [], sea: [], pages: [], shots: [], errors: [], notes: [], guides: [] };
  const ctx = await browser.newContext({ ...vp.ctx });
  const page = await ctx.newPage();
    // 港はページに分かれている（R9段7）: open the page that holds a button before pressing it
    for (const fn of ['click', 'tap', 'waitForSelector']) {
      const orig = page[fn].bind(page);
      page[fn] = async (sel, opts) => {
        try {
          await page.evaluate((q) => {
            const e = document.querySelector(q);
            const sec = e && e.closest('.port-page');
            if (sec && sec.hidden && window.__ryoshi && window.__ryoshi.showPortPage) window.__ryoshi.showPortPage(sec.dataset.page);
          }, sel);
        } catch {
          /* the page may be navigating */
        }
        return orig(sel, opts);
      };
    }

  page.setDefaultTimeout(8000);
  let errBuf = [];
  page.on('pageerror', (e) => errBuf.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errBuf.push(`console.error: ${m.text()}`);
  });
  let shotN = 0;
  let failShots = 0;
  const shot = async (name) => {
    shotN++;
    const f = `${vp.id}-${String(shotN).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: path.join(outDir, f) }).catch(() => {});
    R.shots.push(f);
    return `tests/e2e/out/qa/${f}`;
  };
  const st = () => page.evaluate(() => window.__ryoshi.state());
  const ff = (s) => page.evaluate((x) => window.__ryoshi.fastForward(x), s);
  const appv = (expr) => page.evaluate(expr);
  const visible = (sel) => page.isVisible(sel).catch(() => false);
  const toastText = () => page.textContent('#toast').catch(() => '');
  const log = (s) => console.log(`[${vp.id}] ${s}`);

  /** Tap (phones) or click (PC); a system button folded under 「その他」 is reached by opening it first. */
  async function act(sel, opts = {}) {
    let openedMore = false;
    if (!(await visible(sel)) && (await visible('#btnMore'))) {
      const inSys = await page.evaluate((s) => { const e = document.querySelector(s); return !!(e && e.closest('#sysGroup')); }, sel);
      if (inSys) {
        await (vp.touch ? page.tap('#btnMore') : page.click('#btnMore'));
        openedMore = true;
      }
    }
    // 港はページに分かれている（R9段7）: open the page that holds the button first
    await page.evaluate((q) => {
      const e = document.querySelector(q);
      const sec = e && e.closest('.port-page');
      if (sec && sec.hidden && window.__ryoshi && window.__ryoshi.showPortPage) window.__ryoshi.showPortPage(sec.dataset.page);
    }, sel).catch(() => {});
    if (opts.scroll !== false) await page.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => {});
    try {
      if (vp.touch) await page.locator(sel).first().tap({ timeout: opts.timeout || 6000 });
      else await page.locator(sel).first().click({ timeout: opts.timeout || 6000 });
    } catch (e) {
      if (openedMore) await (vp.touch ? page.tap('#btnMore') : page.click('#btnMore')).catch(() => {});
      throw e;
    }
    await sleep(opts.wait != null ? opts.wait : 150);
    if (openedMore && (await page.evaluate(() => document.getElementById('hud').classList.contains('more-open')))) {
      if (!R.notes.some((n) => /その他/.test(n))) R.notes.push(`「その他」から ${sel} を押したあとも「その他」のメニューが開いたまま（自分で閉じるまで残る）`);
      await (vp.touch ? page.tap('#btnMore') : page.click('#btnMore'));
      await sleep(150);
    }
  }
  async function closeMore() {
    if ((await visible('#btnMore')) && (await page.evaluate(() => document.getElementById('hud').classList.contains('more-open')))) await act('#btnMore');
  }
  async function tapAt(x, y) {
    if (vp.touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await sleep(200);
  }
  async function closeModal() {
    if (await visible('#modal [data-act=closeModal]')) await act('#modal [data-act=closeModal]').catch(() => {});
    if (await visible('#modal')) {
      await page.keyboard.press('Escape');
      await sleep(150);
    }
  }
  async function step(name, fn) {
    const t0 = Date.now();
    let ok = true;
    let detail = '';
    try {
      const r = await fn();
      if (r && typeof r === 'object' && 'ok' in r) {
        ok = !!r.ok;
        detail = r.detail || '';
      } else if (typeof r === 'string') detail = r;
      else if (r === false) ok = false;
    } catch (e) {
      ok = false;
      detail = `例外: ${String(e.message).split('\n').filter((l, i) => i === 0 || /waiting for locator|intercepts/.test(l)).slice(0, 3).join(' | ').slice(0, 400)}`;
      if (failShots < 4) {
        failShots++;
        detail += ` / ${await shot(`fail-${name.replace(/[^\w\u3040-\u30ff\u4e00-\u9fff]+/g, '_').slice(0, 20)}`)}`;
      }
      await closeModal().catch(() => {});
      if (false) {
        failShots++;
        detail += ` / ${await shot(`fail-${name.replace(/[^\w぀-ヿ一-鿿]+/g, '_').slice(0, 20)}`)}`;
      }
    }
    const errors = errBuf.splice(0);
    R.steps.push({ name, ok, detail: String(detail).slice(0, 600), ms: Date.now() - t0, errors });
    log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + String(detail).slice(0, 160) : ''}${errors.length ? ' ERR ' + errors[0].slice(0, 120) : ''}`);
    return ok;
  }
  async function seaM(label, shotName) {
    await sleep(350);
    const m = await page.evaluate(seaLayoutInPage);
    m.label = label;
    if (shotName) m.shot = await shot(shotName);
    R.sea.push(m);
    return m;
  }
  async function pageM(label, shotName) {
    await sleep(200);
    const m = await page.evaluate(pageLayoutInPage);
    m.label = label;
    if (shotName) m.shot = await shot(shotName);
    R.pages.push(m);
    return m;
  }
  async function waitState(fn, label, ms = 20000, ffStep = 0) {
    const t0 = Date.now();
    for (;;) {
      const s = await st();
      if (fn(s)) return s;
      if (Date.now() - t0 > ms) throw new Error(`待ち切れず: ${label}`);
      if (ffStep) await ff(ffStep);
      await sleep(100);
    }
  }
  async function toPortScreen() {
    if (await visible('[data-act=toPort]')) await act('[data-act=toPort]');
    await page.waitForSelector('#portChart', { timeout: 10000 });
  }
  async function restorePlaytest() {
    await act('#screen [data-act=playtestRestore]');
    await act('[data-act=playtestRestoreConfirm]');
    await page.waitForSelector('#portChart');
  }
  async function buy(item, slot) {
    const sel = `[data-act=buy][data-item=${item}]${slot ? `[data-slot=${slot}]` : ''}`;
    if (!(await page.locator(sel).count())) return `${item}: ボタンなし`;
    if (await page.locator(sel).first().isDisabled()) return `${item}: 押せない`;
    await act(sel);
    await act('[data-act=buyConfirm]');
    await sleep(200);
    if (await visible('#modal [data-act=closeModal]')) await act('#modal [data-act=closeModal]');
    return `${item}: 購入`;
  }
  // ---------- sea helpers
  async function setMethod(id) {
    for (let i = 0; i < 10 && (await st()).voyage.method !== id; i++) {
      if (vp.touch) await act('#btnMethod', { wait: 120 });
      else await page.keyboard.press('t');
      await sleep(80);
    }
    return (await st()).voyage.method === id;
  }
  /** Set the throttle step: the lever's notch where the lever is shown, else (縦持ち) the list under the step's name. */
  async function setThrottle(step) {
    const notch = `.lever-notch[data-step="${step}"]`;
    if (await visible(notch)) return act(notch, { scroll: false });
    await act('#throttleName', { scroll: false });
    return act(`[role=menuitem][data-act=throttleSet][data-step="${step}"]`, { scroll: false });
  }
  async function stopBoat() {
    await setThrottle(1);
    for (let i = 0; i < 30 && Math.abs((await st()).voyage.boat.speed) > 0.4; i++) await ff(5);
  }
  async function opStarted(pred) {
    for (let i = 0; i < 25; i++) {
      const s = await st();
      if (pred(s)) return s;
      await ff(2);
      await sleep(80);
    }
    return null;
  }
  /** On a phone the open sonar takes the chart's place: close it to reach the chart's buttons. */
  async function ensureChart() {
    if ((await visible('#chartPanel')) || !(await visible('#sonarPanel'))) return;
    if (!R.notes.some((n) => /ソナーを開くと海図/.test(n))) R.notes.push('ソナーを開くと海図のパネル（拡大・印・表示・－＋）が画面から消える（ソナーを閉じるまで海図の操作ができない）');
    await act('#btnSonar', { scroll: false });
    await sleep(250);
  }
  async function bigChart(on) {
    await ensureChart();
    const now = await appv(() => window.__ryoshi.app.chartBig);
    if (!!now !== on) await act('#chartToggle');
    await sleep(250);
  }
  /** Lay a route on the enlarged chart at a world point (whole-area view) and run it with 航路で移動. */
  async function chartRouteTo(x, y, label) {
    await bigChart(true);
    await act('[data-act=chartAll]');
    await sleep(300);
    // zoom in (around the boat) while the target stays well inside the chart
    for (let i = 0; i < 5; i++) {
      await act('#chartFoot [data-act=chartZoomIn]');
      await sleep(250);
      const q = await page.evaluate(([wx, wy]) => { const p = window.__ryoshi.chartPoint(wx, wy); const r = document.getElementById('chart').getBoundingClientRect(); return p.x > r.left + 12 && p.x < r.right - 12 && p.y > r.top + 12 && p.y < r.bottom - 12; }, [x, y]);
      if (!q) {
        await act('#chartFoot [data-act=chartZoomOut]');
        await sleep(250);
        break;
      }
    }
    const before = (await st()).voyage.route.length;
    const p = await page.evaluate(([wx, wy]) => window.__ryoshi.chartPoint(wx, wy), [x, y]);
    await tapAt(p.x, p.y);
    if ((await st()).voyage.route.length <= before && /寄りました/.test(await toastText())) {
      // the tap landed on a numbered circle of marks: the chart zoomed in there; tap the point again on the new view
      await sleep(400);
      R.notes.push(`${label}: 全体表示で航路点を置こうとしたタップが印のまとまり（番号の丸）に当たり、拡大に変わった`);
      const p2 = await page.evaluate(([wx, wy]) => window.__ryoshi.chartPoint(wx, wy), [x, y]);
      await tapAt(p2.x, p2.y);
    }
    if (await visible('#modal')) {
      const mt = (await page.textContent('#modal')).replace(/\s+/g, ' ').slice(0, 40);
      await closeModal();
      const span = await appv(() => window.__ryoshi.app.chartSpanIdx);
      await bigChart(false);
      R.notes.push(`${label}: 拡大海図のタップが自分の印に当たり、印の窓「${mt}」が開いた（航路点にならない・span ${span}）`);
      await routeDirect(x, y);
      return { ok: false, detail: `${label}: 海図のタップで印の窓が開いた（航路点にならない）→移動補助で代わりに移動` };
    }
    const after = (await st()).voyage.route.length;
    if (after <= before) {
      const t = await toastText();
      await bigChart(false);
      return { ok: false, detail: `${label}: 航路点が増えない (${before}→${after}) toast「${t}」` };
    }
    if (await visible('#chartGo')) await act('#chartGo');
    else await page.keyboard.press('g');
    await bigChart(false);
    await sleep(200);
    const ap = (await st()).voyage.autopilot;
    for (let i = 0; i < 120 && (await st()).voyage.autopilot; i++) await ff(20);
    const s = await st();
    const d = Math.hypot(s.voyage.boat.x - x, s.voyage.boat.y - y);
    return { ok: ap === 'route' && d < 120, detail: `${label}: 航路点${after}・autopilot=${ap}・着いた位置まで${Math.round(d)}m` };
  }
  async function routeDirect(x, y) {
    await page.evaluate(async ([wx, wy]) => {
      const V = await import('/src/core/voyage.js');
      V.routeTo(window.__ryoshi.app.voyage, { x: wx, y: wy });
    }, [x, y]);
    for (let i = 0; i < 120 && (await st()).voyage.autopilot; i++) await ff(20);
  }
  /** One fishing method: start, run, stop; start again and 流し直し. */
  async function fishMethod(id, { run = 300, redrift = true, shotName = null, metrics = null } = {}) {
    const ok = await setMethod(id);
    if (!ok) return { ok: false, detail: `漁法 ${id} に切り替えられない（今 ${(await st()).voyage.method}）` };
    await stopBoat();
    await act('#btnOp', { scroll: false });
    const s1 = await opStarted((s) => s.voyage.operating);
    if (!s1) {
      const t = await toastText();
      return { ok: false, detail: `${id}: 操業が始まらない。toast「${t}」` };
    }
    if (await visible('#guide')) {
      R.guides.push({ method: id, title: (await page.textContent('#guideTitle')).trim(), m: await page.evaluate(seaLayoutInPage) });
      await act('[data-act=guideOk]', { scroll: false }).catch(() => {});
    }
    await ff(run);
    await sleep(700);
    const opText = (await page.textContent('#opPanel').catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
    if (metrics) await seaM(metrics, shotName);
    else if (shotName) await shot(shotName);
    const fish = (await st()).voyage.hold.count;
    await act('#btnOp', { scroll: false });
    const s2 = await opStarted((s) => !s.voyage.operating);
    const stopped = !!s2;
    let rd = '流し直し未試験';
    if (redrift && stopped) {
      await act('#btnOp', { scroll: false });
      const s3 = await opStarted((s) => s.voyage.operating);
      if (s3) {
        await ff(120);
        await act('#btnRedrift', { scroll: false });
        await ff(400);
        const s4 = await opStarted((s) => s.voyage.operating);
        rd = s4 ? '流し直し→再開OK' : `流し直し後に再開しない（toast「${await toastText()}」）`;
        if (s4) {
          await act('#btnOp', { scroll: false });
          await opStarted((s) => !s.voyage.operating);
        }
      } else rd = '2回目の開始ができない';
    }
    return { ok: stopped && (!redrift || /OK/.test(rd)), detail: `${id}: 開始OK・魚倉${fish}尾・停止${stopped ? 'OK' : 'NG'}・${rd}｜${opText}` };
  }

  // ================================================================== title and port
  const url = `http://localhost:${port}/?dev=1&seed=77`;
  await step('タイトル表示', async () => {
    await page.goto(url);
    await page.waitForSelector('[data-act=newGame]', { timeout: 20000 });
    await pageM('タイトル', 'title');
    return 'ok';
  });
  await step(`新しく始める→難易度「${vp.diff}」→港`, async () => {
    await act('[data-act=newGame]');
    await pageM('難易度の選択（モーダル）');
    await act(`[data-act=startDiff][data-diff=${vp.diff}]`);
    await page.waitForSelector('#portChart', { timeout: 15000 });
    const s = await st();
    await pageM('港（初日）', 'port');
    return { ok: s.screen === 'port', detail: `資金${s.funds}・候補${s.candidates.length}件（出港可${s.candidates.filter((c) => c.feasible).length}）` };
  });
  await step('季節の欄', async () => {
    const t = await page.textContent('#screen .card.season').catch(() => '');
    return { ok: /水温/.test(t) && /旬の魚/.test(t) && /日の出/.test(t), detail: t.replace(/\s+/g, ' ').slice(0, 80) };
  });
  await step('仲間の話', async () => {
    const t = await page.evaluate(() => ([...document.querySelectorAll('#screen .card h2')].find((h) => /^仲間の話/.test(h.textContent.trim())) || { closest: () => ({ textContent: '' }) }).closest('.card').textContent);
    return { ok: /仲間の話/.test(t) && /さん/.test(t), detail: `${t.length}文字・${(t.match(/「/g) || []).length}件の話` };
  });
  await step('今日の海図と候補（表示）', async () => {
    const n = await page.locator('[data-act=departPlan]').count();
    const en = await page.locator('[data-act=departPlan]:not([disabled])').count();
    const drawn = await page.evaluate(() => { const c = document.getElementById('portChart'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; return lit; });
    return { ok: n > 0 && drawn > 100, detail: `候補ボタン${n}（押せる${en}）・海図の描画画素${drawn}` };
  });
  await step('日付を選ぶ（開く→決める→自分の進行に戻す）', async () => {
    const d0 = (await st()).day;
    await act('[data-act=datePick]');
    await page.waitForSelector('#dpYear');
    await pageM('日付を選ぶ（モーダル）', 'datepick');
    await page.selectOption('#dpYear', '1');
    await page.selectOption('#dpSeason', '1');
    await page.selectOption('#dpDay', '3');
    await act('[data-act=datePickConfirm]');
    await page.waitForSelector('#portChart');
    const d1 = (await st()).day;
    const txt = await page.textContent('#screen');
    await restorePlaytest();
    const d2 = (await st()).day;
    return { ok: d1 === 15 + 3 - 1 && /夏 3日目/.test(txt) && d2 === d0, detail: `day ${d0}→${d1}→${d2}` };
  });
  await step('1日試遊（開く→決める→戻す）', async () => {
    const d0 = (await st()).day;
    await act('[data-act=trialDay]');
    await act('[data-act=trialDayConfirm]');
    await page.waitForSelector('#portChart');
    const t = await page.textContent('#screen');
    const d1 = (await st()).day;
    await restorePlaytest();
    return { ok: /1日試遊/.test(t) && (await st()).day === d0, detail: `day ${d0}→${d1}→${(await st()).day}` };
  });
  await step('表示の軽さ（自動/軽い/いちばん軽い・性能表示）', async () => {
    const out = [];
    for (const q of ['light', 'lowest', 'auto']) {
      await act(`[data-act=perfQuality][data-q=${q}]`);
      const r = await page.evaluate(() => ({ pr: window.__ryoshi.renderInfo() && window.__ryoshi.renderInfo().pixelRatio, kept: JSON.parse(localStorage.getItem('ryoshi-game:perf') || '{}').quality }));
      out.push(`${q}:×${r.pr}/${r.kept}`);
    }
    await act('[data-act=perfShow]');
    const on = await page.evaluate(() => !document.getElementById('perfBox').hidden);
    await sleep(800);
    const boxTxt = (await page.textContent('#perfBox')).replace(/\n/g, ' / ');
    await act('[data-act=perfShow]');
    const off = await page.evaluate(() => document.getElementById('perfBox').hidden);
    return { ok: on && off && out.every((x) => x.split(':')[1].split('/')[1] === x.split(':')[0]), detail: `${out.join(' ')}・性能表示 入=${on} 切=${off}・港での表示「${boxTxt.slice(0, 60)}」` };
  });
  await step('魚群アラーム（切→入）', async () => {
    await act('[data-act=fishAlarm]');
    const a = await appv(() => window.__ryoshi.app.fishAlarm);
    await act('[data-act=fishAlarm]');
    const b = await appv(() => window.__ryoshi.app.fishAlarm);
    return { ok: a === false && b === true, detail: `${a}→${b}` };
  });
  await step('印の一覧（港・空のとき：表示/並べ方/選んで消す）', async () => {
    await act('#screen .brief [data-act=marks]');
    await page.waitForSelector('#markFilter');
    const fOpts = await page.$$eval('#markFilter option', (o) => o.map((x) => x.value));
    for (const v of fOpts) await page.selectOption('#markFilter', v);
    const sOpts = await page.$$eval('#markSort option', (o) => o.map((x) => x.value));
    for (const v of sOpts) await page.selectOption('#markSort', v);
    await act('[data-act=markSelect]');
    const sel = await visible('[data-act=markBulkDel]');
    await act('[data-act=markSelect]');
    await pageM('印の一覧（港・空）');
    await closeModal();
    return { ok: sel, detail: `表示${fOpts.length}種・並べ方${sOpts.length}種・選択モード${sel}` };
  });
  await step('市場（相場と注文：受ける/やめる・昨日の相場）', async () => {
    const offers = await page.locator('[data-act=orderTake]').count();
    let detail = `注文${offers}件`;
    if (offers) {
      await act('[data-act=orderTake]');
      const taken = await page.locator('[data-act=orderDrop]').count();
      if (taken) await act('[data-act=orderDrop]');
      detail += `・受けた後 orderDrop ${taken}・やめた後 ${await page.locator('[data-act=orderDrop]').count()}`;
    }
    await page.evaluate(() => { const d = [...document.querySelectorAll('#screen details')].find((x) => /相場/.test(x.textContent)); if (d) d.open = true; });
    const rows = await page.locator('#screen table.market tr').count();
    return { ok: rows > 3, detail: `${detail}・相場表${rows}行` };
  });
  await step('装備（初期資金で何か1つ買う）', async () => {
    await act('#screen [data-act=equip]');
    await page.waitForSelector('[data-act=buy]');
    const f0 = (await st()).funds;
    await pageM('装備（小型和船）', 'equip');
    const en = page.locator('[data-act=buy]:not([disabled])');
    const n = await en.count();
    let bought = '買える装備なし';
    if (n) {
      const item = await en.first().getAttribute('data-item');
      const slot = await en.first().getAttribute('data-slot');
      bought = await buy(item, slot);
    }
    const f1 = (await st()).funds;
    await toPortScreen();
    return { ok: n === 0 || f1 < f0, detail: `${bought}・資金${f0}→${f1}・押せる購入ボタン${n}` };
  });
  await step('船の買い替え→試遊用セーブ→中古「千代丸」を買う', async () => {
    await act('#screen [data-act=market]');
    await act('[data-act=playtestLoad]');
    await act('[data-act=playtestLoadConfirm]');
    await page.waitForSelector('[data-act=playtestRestore]');
    await page.evaluate(() => document.getElementById('screen').scrollTo(0, 0));
    await pageM('船の買い替え', 'boatmarket');
    await act('[data-act=boatQuote][data-offer=used_cruiser_b]');
    await page.waitForSelector('[data-act=buyBoatConfirm]');
    await pageM('見積もり（モーダル）');
    await act('[data-act=buyBoatConfirm]');
    await sleep(300);
    await closeModal();
    const s = await st();
    return { ok: s.boatModel === 'cruiser_2', detail: `船 ${s.boatModel}・資金${s.funds}` };
  });
  await step('装備：ソナー・左右魚探・ジギング竿・延縄・揚げ縄機・集魚灯を買う', async () => {
    if (!(await visible('[data-act=buy]'))) {
      await toPortScreen().catch(() => {});
      await act('#screen [data-act=equip]');
    }
    const out = [];
    for (const [it, sl] of [['sonar_cs1', 'hull_sonar'], ['sounder_sv1', 'helm_sounder'], ['rod_jg1', 'rod_rack'], ['longline_ll1', 'deck_longline'], ['hauler_lh1', 'starboard_hauler'], ['lights_ld1', 'roof_lights']]) out.push(await buy(it, sl));
    const s = await st();
    await pageM('装備（中型漁船）');
    const need = ['hull_sonar', 'helm_sounder', 'rod_rack', 'deck_longline', 'starboard_hauler', 'roof_lights', 'stern_troll'];
    const miss = need.filter((k) => !s.slots[k]);
    await toPortScreen();
    return { ok: !miss.length, detail: `${out.join(' / ')}${miss.length ? `・未装着 ${miss}` : ''}・資金${s.funds}` };
  });
  await step('日誌', async () => {
    await act('#screen [data-act=log]');
    await sleep(300);
    const t = await page.textContent('#screen h1');
    await pageM('操業日誌');
    await toPortScreen();
    return { ok: /日誌/.test(t), detail: t };
  });
  await step('収支', async () => {
    await act('#screen [data-act=ledger]');
    await sleep(300);
    const t = await page.textContent('#screen h1');
    await pageM('収支');
    await toPortScreen();
    return { ok: /収支/.test(t), detail: t };
  });
  await step('図鑑', async () => {
    await act('#screen [data-act=zukan]');
    await sleep(300);
    const t = await page.textContent('#screen h1');
    await pageM('図鑑', 'zukan');
    await toPortScreen();
    return { ok: /図鑑/.test(t), detail: t };
  });
  await step('手引き（全章を開く・案内をもう一度）', async () => {
    await act('#screen .brief [data-act=help]');
    await page.waitForSelector('#modal .manual');
    const ids = await page.$$eval('#modal .toc-item', (b) => b.map((x) => x.dataset.chapter));
    const bad = [];
    let worst = null;
    for (const id of ids) {
      await act(`#modal .toc-item[data-chapter=${id}]`, { wait: 200 });
      const h = await page.textContent('#modal .manual-body h2').catch(() => '');
      const want = await page.textContent(`#modal .toc-item[data-chapter=${id}]`);
      if (h.trim() !== want.trim()) bad.push(`${id}:${h}`);
      const m = await page.evaluate(pageLayoutInPage);
      if (m.wide.length && !worst) worst = `${id}: ${JSON.stringify(m.wide[0])}`;
    }
    await act('#modal .toc-item[data-chapter=sounder]');
    await pageM('手引き（魚探の読み方）', 'manual');
    await act('#modal [data-act=guideReset]').catch(() => {});
    await closeModal();
    return { ok: !bad.length && ids.length >= 10, detail: `${ids.length}章${bad.length ? `・見出し違い ${bad}` : ''}${worst ? `・画面からはみ出し ${worst}` : ''}` };
  });
  await step('セーブ管理（コピー）', async () => {
    await act('#screen [data-act=openSave]');
    await sleep(300);
    await pageM('セーブ管理');
    await act('[data-act=copySave]');
    await sleep(300);
    const ok = await page.evaluate(() => { const a = document.getElementById('copyArea'); return !!(a && !a.hidden && a.value.startsWith('{')); });
    const toastT = await toastText();
    await closeModal();
    await toPortScreen();
    return { ok, detail: `copyArea=${ok} toast「${toastT}」` };
  });
  await step('今日は休む', async () => {
    const d0 = (await st()).day;
    await act('#screen [data-act=restDay]');
    await page.waitForSelector('#portChart');
    const d1 = (await st()).day;
    return { ok: d1 === d0 + 1 && /休みました/.test(await page.textContent('#screen')), detail: `day ${d0}→${d1}` };
  });
  await pageM('港（試遊用セーブ・中型漁船）');

  // ================================================================== voyage 1 (day): instruments and every day method
  let atSea = false;
  await step('候補を選んで出港', async () => {
    const en = page.locator('[data-act=departPlan]:not([disabled])');
    const n = await en.count();
    const key = n ? await en.first().getAttribute('data-key') : null;
    if (n) await act(`[data-act=departPlan][data-key="${key}"]`);
    else await act('#screen [data-act=depart]');
    await waitState((s) => s.screen === 'sea', 'at sea');
    atSea = true;
    const s = await st();
    return { ok: true, detail: `${key || '狙いなし'} → 漁法 ${s.voyage.method}` };
  });
  if (atSea) {
    await seaM('出港直後', 'sea-start');
    await step('案内（わかった→案内を出さない）', async () => {
      if (!(await visible('#guide'))) return { ok: true, detail: '案内は出ていない' };
      const t0 = await page.textContent('#guideTitle');
      await seaM('案内が出ている');
      await act('[data-act=guideOk]', { scroll: false });
      const shown = await visible('#guide');
      if (shown) await act('#guide [data-act=guideOff]', { scroll: false });
      return { ok: !(await visible('#guide')), detail: `「${t0}」→わかった後も表示=${shown}` };
    });
    await step('魚探 閉じる/開く', async () => {
      if (!(await visible('#sounderPanel [data-act=sounder]'))) {
        // 横持ちの計器表示: the panel's 閉じる is hidden (styles.css #hud.inst); F still toggles it
        await page.keyboard.press('f');
        await sleep(300);
        const c = !(await visible('#sounderPanel'));
        const so = await visible('#sounderOpen');
        await page.keyboard.press('f');
        await sleep(300);
        return { ok: true, detail: `魚探の「閉じる」ボタンは横持ちの計器表示では出ない（Fキーで閉=${c}・「魚探を開く」ボタン表示=${so}・再表示=${await visible('#sounderPanel')}）` };
      }
      await act('#sounderPanel [data-act=sounder]', { scroll: false });
      const closed = !(await visible('#sounderPanel')) && (await visible('#sounderOpen'));
      await seaM('魚探を閉じた');
      await act('#sounderOpen', { scroll: false });
      const open = await visible('#sounderPanel');
      return { ok: closed && open, detail: `閉=${closed} 開=${open}` };
    });
    await step('魚探 左右（サイドビュー）', async () => {
      if (!(await visible('#sideToggle'))) return { ok: false, detail: '左右ボタンが出ていない' };
      await act('#sideToggle', { scroll: false });
      const on = await visible('#sideview');
      await act('#sideToggle', { scroll: false });
      return { ok: on && (await visible('#sounder')), detail: `左右表示=${on}` };
    });
    /** Is the sonar button reachable (directly or under 「その他」)? */
    const sonarBtnReachable = async () => {
      if (await visible('#btnSonar')) return true;
      if (!(await visible('#btnMore'))) return false;
      await act('#btnMore', { scroll: false });
      const v = await visible('#btnSonar');
      await act('#btnMore', { scroll: false });
      return v;
    };
    await step('ソナー 開く/距離/閉じる', async () => {
      if (!(await sonarBtnReachable())) {
        const shown = await visible('#sonarPanel');
        const ranges = [];
        for (let i = 0; i < 3 && (await visible('#sonarRange')); i++) {
          await act('#sonarRange', { scroll: false });
          ranges.push((await page.textContent('#sonarRange')).trim());
        }
        R.notes.push(`ソナーのボタンがどこにもない（「その他」の中にもない）。ソナーのパネルは最初から表示=${shown}・閉じるボタンなし`);
        await seaM('ソナー（横持ち・常に表示）', 'sonar');
        return { ok: shown, detail: `ソナーボタンなし・パネル表示=${shown}・距離 ${ranges.join('→')}` };
      }
      await act('#btnSonar', { scroll: false });
      await closeMore();
      const on = await visible('#sonarPanel');
      const ranges = [];
      for (let i = 0; i < 4; i++) {
        await act('#sonarRange', { scroll: false });
        ranges.push((await page.textContent('#sonarRange')).trim());
      }
      await seaM('ソナーを開いた', 'sonar');
      const closeBtn = await visible('#sonarPanel [data-act=sonar]');
      await act(closeBtn ? '#sonarPanel [data-act=sonar]' : '#btnSonar', { scroll: false });
      const off = !(await visible('#sonarPanel'));
      if (!closeBtn) R.notes.push('ソナーの「閉じる」ボタンは横持ちの計器表示では出ない（「その他」→ソナーで閉じる）');
      return { ok: on && off && new Set(ranges).size >= 2, detail: `開=${on} 距離 ${ranges.join('→')} 閉=${off}` };
    });
    await step('海図（小）縮小/拡大', async () => {
      const i0 = await appv(() => window.__ryoshi.app.smallSpanIdx);
      await act('#chartSmallOut', { scroll: false });
      const i1 = await appv(() => window.__ryoshi.app.smallSpanIdx);
      await act('#chartSmallIn', { scroll: false });
      await act('#chartSmallIn', { scroll: false });
      const i2 = await appv(() => window.__ryoshi.app.smallSpanIdx);
      return { ok: i1 !== i0 || i2 !== i0, detail: `idx ${i0}→${i1}→${i2}` };
    });
    await step('海図 拡大 → 全体/−/＋', async () => {
      await bigChart(true);
      const big = await appv(() => window.__ryoshi.app.chartBig);
      await seaM('海図を拡大', 'chart-big');
      await act('[data-act=chartAll]');
      const a = await appv(() => window.__ryoshi.app.chartSpanIdx);
      await act('#chartFoot [data-act=chartZoomIn]');
      const b = await appv(() => window.__ryoshi.app.chartSpanIdx);
      await act('#chartFoot [data-act=chartZoomOut]');
      const c = await appv(() => window.__ryoshi.app.chartSpanIdx);
      return { ok: big && b === a + 1 && c === a, detail: `big=${big} span ${a}→${b}→${c}` };
    });
    await step('海図 表示（印の種類のチェック）', async () => {
      await act('#chartPanel [data-act=chartLayers]', { scroll: false });
      await page.waitForSelector('.chart-layer');
      const n = await page.locator('.chart-layer').count();
      await pageM('海図の表示（モーダル）');
      const first = page.locator('.chart-layer').first();
      const layer = await first.getAttribute('data-layer');
      if (vp.touch) await first.tap();
      else await first.click();
      const kept = await page.evaluate((l) => JSON.parse(localStorage.getItem('ryoshi-game:chartLayers') || '{}')[l], layer);
      await act('[data-act=chartLayersAll][data-v="0"]');
      await act('[data-act=chartLayersAll][data-v="1"]');
      const allOn = await page.$$eval('.chart-layer', (x) => x.every((e) => e.checked));
      await closeModal();
      return { ok: n > 0 && kept === false && allOn && !(await visible('#modal')), detail: `${n}種・${layer}を外す→保存値${kept}・全部出す後 全チェック=${allOn}` };
    });
    await step('海図 長押し（800ms）→印の窓→保存（今日だけ）', async () => {
      await bigChart(true);
      await act('#chartFoot [data-act=chartZoomIn]');
      await act('#chartFoot [data-act=chartZoomIn]');
      await sleep(300);
      const cb = await page.locator('#chart').boundingBox();
      const x = cb.x + cb.width * 0.85;
      const y = cb.y + cb.height * 0.15;
      const r0 = (await st()).voyage.route.length;
      if (vp.touch) {
        const loc = page.locator('#chart');
        await loc.dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, bubbles: true });
        await sleep(800);
        await loc.dispatchEvent('pointerup', { pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, bubbles: true });
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await sleep(800);
        await page.mouse.up();
      }
      await sleep(250);
      const ask = await visible('#markName');
      if (!ask) return { ok: false, detail: '印の窓が開かない' };
      await seaM('印の窓（海図の長押し）', 'mark-window');
      await page.fill('#markName', '長押しの印');
      await page.check('input[name=markKeep][value=today]');
      await act('[data-act=markConfirmSave]');
      const marks = await appv(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind === 'chart').length);
      const r1 = (await st()).voyage.route.length;
      return { ok: marks === 1 && r1 === r0, detail: `海図の印${marks}・航路点 ${r0}→${r1}` };
    });
    await step('航路点を海図に置いて G（漁礁 1300,1040 へ）', async () => chartRouteTo(1300, 1040, '漁礁'));
    await step('印：ソナーのタップ→取り消し／保存（ずっと）', async () => {
      if (!(await visible('#sonarPanel'))) await act('#btnSonar', { scroll: false });
      await closeMore();
      await ff(20);
      const box = await page.locator('#sonar').boundingBox();
      if (!box) return { ok: false, detail: 'ソナーが見えない' };
      await tapAt(box.x + box.width * 0.5, box.y + box.height * 0.25);
      const ask1 = await visible('#markName');
      if (ask1) await act('[data-act=markConfirmCancel]');
      const n0 = await appv(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind === 'sonar').length);
      await tapAt(box.x + box.width * 0.5, box.y + box.height * 0.25);
      const ask2 = await visible('#markName');
      if (ask2) {
        await page.check('input[name=markKeep][value=always]');
        await act('[data-act=markConfirmSave]');
      }
      const n1 = await appv(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind === 'sonar').length);
      return { ok: ask1 && ask2 && n0 === 0 && n1 === 1, detail: `窓1=${ask1} 取り消し後${n0} 窓2=${ask2} 保存後${n1}` };
    });
    await step('印：M（現在地）→保存', async () => {
      if (vp.touch) await act('#controls [data-act=mark]', { scroll: false });
      else await page.keyboard.press('m');
      await sleep(250);
      const ask = await visible('#markName');
      if (ask) {
        await page.fill('#markName', '現在地の印');
        await act('[data-act=markConfirmSave]');
      }
      const n = await appv(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind === 'manual').length);
      return { ok: ask && n === 1, detail: `窓=${ask} 印${n}` };
    });
    await step('印の一覧（海：表示/並べ方/編集/海図で見る）', async () => {
      await ensureChart();
      if (vp.touch) await act('#chartPanel [data-act=marks]', { scroll: false });
      else await page.keyboard.press('k');
      await page.waitForSelector('#markFilter');
      const rows = await page.locator('.mk-row').count();
      for (const v of await page.$$eval('#markFilter option', (o) => o.map((x) => x.value))) await page.selectOption('#markFilter', v);
      await page.selectOption('#markFilter', 'all');
      for (const v of await page.$$eval('#markSort option', (o) => o.map((x) => x.value))) await page.selectOption('#markSort', v);
      await pageM('印の一覧（海上）', 'marks-sea');
      const key = await page.locator('.mk-row').first().getAttribute('data-key');
      await act(`[data-act=markEdit][data-key="${key}"]`);
      await page.fill('#markMemo', 'QAメモ');
      await act(`[data-act=markSave][data-key="${key}"]`);
      const memo = /QAメモ/.test(await page.textContent('#modal'));
      await act(`[data-act=markShow][data-key="${key}"]`).catch(() => {});
      const afterShow = await visible('#modal');
      await closeModal();
      await bigChart(false);
      return { ok: rows >= 3 && memo, detail: `印${rows}件・メモ保存=${memo}・海図で見る後モーダル=${afterShow}` };
    });
    await step('視点（V／視点ボタン：操舵→甲板→歩く→操舵）', async () => {
      const views = [(await st()).view];
      for (let i = 0; i < 3; i++) {
        if (vp.touch) await act('#btnView', { scroll: false });
        else await page.keyboard.press('v');
        await sleep(400);
        views.push((await st()).view);
        if (views[views.length - 1] === 'walk') await seaM('甲板を歩く', 'walk');
      }
      await closeMore();
      return { ok: views.includes('walk') && views[0] === views[3], detail: views.join('→') };
    });
    await step('時間の早さ 1/2/3 と ×ボタン', async () => {
      const out = [];
      for (const k of ['2', '3', '1']) {
        await page.keyboard.press(k);
        out.push(await appv(() => window.__ryoshi.app.speedIdx));
      }
      await act('#btnSpeed', { scroll: false });
      const lbl = (await page.textContent('#btnSpeed')).trim();
      await act('#btnSpeed', { scroll: false });
      await act('#btnSpeed', { scroll: false });
      await closeMore();
      return { ok: out.join() === '1,2,0' && /2/.test(lbl), detail: `keys→${out.join(',')}・ボタン「${lbl}」` };
    });
    await step('一時停止（P と 停止ボタン）', async () => {
      await page.keyboard.press('p');
      const t0 = (await st()).voyage.time;
      await sleep(800);
      const t1 = (await st()).voyage.time;
      const p1 = await appv(() => window.__ryoshi.app.paused);
      await page.keyboard.press('p');
      await act('#btnPause', { scroll: false });
      const p2 = await appv(() => window.__ryoshi.app.paused);
      await act('#btnPause', { scroll: false });
      const p3 = await appv(() => window.__ryoshi.app.paused);
      await closeMore();
      return { ok: p1 && t0 === t1 && p2 && !p3, detail: `P:${p1} 時間${t0.toFixed(0)}→${t1.toFixed(0)}・ボタン:${p2}→${p3}` };
    });
    await step('海を見る／計器（横持ちのみ）とその他', async () => {
      if (!(await visible('#btnSeaView')) && !(await visible('#btnMore'))) return { ok: true, detail: 'この画面では出ない（横持ちのみ）' };
      await act('#btnMore', { scroll: false });
      const mo = await page.evaluate(() => document.getElementById('hud').classList.contains('more-open'));
      await seaM('その他を開いた');
      if (!(await visible('#btnSeaView'))) {
        // 縦持ちの「その他」には「海を見る」はない（横持ちのみ）
        await closeMore();
        return { ok: mo, detail: `その他=${mo}（海を見るは横持ちのみ）` };
      }
      await act('#btnMore', { scroll: false });
      await act('#btnSeaView', { scroll: false });
      const sv = await appv(() => window.__ryoshi.app.seaView);
      await seaM('海を見る', 'seaview');
      await act('#btnSeaView', { scroll: false });
      const sv2 = await appv(() => window.__ryoshi.app.seaView);
      await closeMore();
      return { ok: mo && sv && !sv2, detail: `その他=${mo} 海を見る=${sv}→${sv2}` };
    });
    await step('全画面ボタン', async () => {
      await act('#btnFull', { scroll: false });
      await sleep(400);
      const s = await page.evaluate(() => ({ on: window.__ryoshi.state().fullscreen, modal: !document.getElementById('modal').hidden, txt: document.getElementById('modal').textContent.slice(0, 40) }));
      if (s.modal) await closeModal();
      else if (s.on) await act('#btnFull', { scroll: false });
      await closeMore();
      return { ok: true, detail: `全画面=${s.on} 説明の窓=${s.modal}${s.modal ? `「${s.txt}」` : ''}` };
    });
    await step('音ボタン', async () => {
      const a = (await page.textContent('#btnSound')).trim();
      await act('#btnSound', { scroll: false });
      const b = (await page.textContent('#btnSound')).trim();
      await act('#btnSound', { scroll: false });
      await act('#btnSound', { scroll: false });
      const c = (await page.textContent('#btnSound')).trim();
      await closeMore();
      return { ok: a !== b, detail: `${a}→${b}→…→${c}` };
    });
    // ---- fishing methods
    await step('根魚釣り（漁礁）開始/停止/流し直し', async () => fishMethod('negyo', { run: 300 }));
    await step('航路（n1 の根 1500,2200 へ）', async () => chartRouteTo(1500, 2200, '大きな根'));
    await step('ジギング 開始/停止/流し直し（ソナー＋魚探）', async () => fishMethod('jigging', { run: 300, metrics: '操業中（ジギング・ソナー＋魚探）', shotName: 'op-jigging' }));
    await step('落とし込み 開始/停止/流し直し', async () => fishMethod('otoshikomi', { run: 300 }));
    await step('アジの群れへ移動（開発表示の位置）', async () => {
      const b = (await st()).voyage.boat;
      const aji = await page.evaluate(() => window.__ryoshi.schoolCenters().filter((s) => s.species === 'aji' && s.total > 50));
      if (!aji.length) return { ok: false, detail: 'アジの群れがない' };
      aji.sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y));
      await routeDirect(aji[0].x, aji[0].y);
      return `アジ群れ ${Math.round(aji[0].x)},${Math.round(aji[0].y)}`;
    });
    await step('一本釣り 開始/停止/流し直し', async () => fishMethod('handline', { run: 500, metrics: '操業中（一本釣り）' }));
    await step('泳がせ釣り 開始/停止', async () => fishMethod('oyogase', { run: 300, redrift: false }));
    await step('曳縄 開始/停止', async () => {
      if (!(await setMethod('troll'))) return { ok: false, detail: '曳縄に切り替えられない' };
      await setThrottle(4);
      await ff(30);
      await act('#btnOp', { scroll: false });
      const s1 = await opStarted((s) => s.voyage.trolling);
      if (!s1) return { ok: false, detail: `曳縄が始まらない toast「${await toastText()}」` };
      await ff(400);
      await seaM('曳縄中', 'troll');
      await act('#btnOp', { scroll: false });
      const s2 = await opStarted((s) => !s.voyage.trolling);
      await stopBoat();
      return { ok: !!s2, detail: `開始OK・停止${s2 ? 'OK' : 'NG'}` };
    });
    await step('延縄 投縄→浸け→揚げ縄', async () => {
      if (!(await setMethod('longline'))) return { ok: false, detail: '延縄に切り替えられない' };
      await stopBoat();
      await act('#btnOp', { scroll: false });
      const s1 = await opStarted((s) => s.voyage.line && s.voyage.line.state === 'setting');
      if (!s1) return { ok: false, detail: `投縄が始まらない toast「${await toastText()}」` };
      await ff(900);
      const soak = (await st()).voyage.line.state;
      await ff(1800);
      const opLabel = (await page.textContent('#btnOp')).trim();
      const haulBtn = await visible('#btnHaul');
      if (vp.touch) await act(haulBtn ? '#btnHaul' : '#btnOp', { scroll: false });
      else await page.keyboard.press('l');
      await page.waitForSelector('[data-act=haulConfirm]');
      R.notes.push(`延縄の浸け中: 揚げ縄ボタン(#btnHaul)表示=${haulBtn}・主ボタン「${opLabel}」`);
      await act('[data-act=haulConfirm]');
      await waitState((s) => (s.voyage.line && s.voyage.line.state === 'hauling') || s.voyage.autopilot === 'haul', 'haul', 20000, 5);
      await ff(200);
      await seaM('揚げ縄中', 'longline-haul');
      for (let i = 0; i < 20 && (await st()).voyage.line.state !== 'aboard'; i++) await ff(200);
      const s = await st();
      return { ok: s.voyage.line.state === 'aboard', detail: `浸け=${soak}・最後=${s.voyage.line.state}・魚倉${s.voyage.hold.count}` };
    });
    await step('帰港：走って帰る→水揚げ画面', async () => {
      await act('#btnPort', { scroll: false });
      await page.waitForSelector('[data-act=returnRun]');
      await pageM('帰港のしかた（モーダル）');
      await act('[data-act=returnRun]');
      if (await visible('[data-act=haulConfirm]')) {
        R.notes.push('帰港: 縄が海にあると「縄を揚げてから帰港します」の確認が出た');
        await act('[data-act=haulConfirm]');
      }
      await ff(60);
      for (let i = 0; i < 20 && !(await visible('[data-act=toPort]')); i++) await ff(300);
      await page.waitForSelector('[data-act=toPort]', { timeout: 20000 });
      const s = await st();
      await pageM('水揚げ画面（日中）', 'receipt');
      return { ok: s.screen === 'receipt' && s.saveStatus.ok, detail: `screen ${s.screen}` };
    });
    await step('水揚げ：今日の大物', async () => {
      const has = await page.locator('#bigCatch').count();
      const t = has ? (await page.textContent('#bigCatch')).replace(/\s+/g, ' ').slice(0, 80) : '（今日の大物の欄なし）';
      return { ok: true, detail: t };
    });
    await step('水揚げ：今日の海の答え合わせ→印に残す', async () => {
      if (!(await page.locator('#dayReview').count())) return { ok: false, detail: '答え合わせの欄がない' };
      const n0 = await appv(() => window.__ryoshi.app.profile.marks.length);
      await act('#dayReview [data-act=reviewMark]');
      const n1 = await appv(() => window.__ryoshi.app.profile.marks.length);
      return { ok: n1 === n0 + 1, detail: `保存の印 ${n0}→${n1}` };
    });
    await step('水揚げ：今日の印（残す/消す/決める）', async () => {
      if (!(await page.locator('#dayMarks').count())) return { ok: false, detail: '今日の印の欄がない' };
      const ids = await page.$$eval('#dayMarks [data-act=markDay][data-v=keep]', (b) => b.map((x) => x.dataset.id));
      if (ids[0]) await act(`#dayMarks [data-act=markDay][data-id="${ids[0]}"][data-v=keep]`);
      if (ids[1]) await act(`#dayMarks [data-act=markDay][data-id="${ids[1]}"][data-v=drop]`);
      if (await page.locator('[data-act=markDayCommit]').count()) await act('[data-act=markDayCommit]');
      const t = await page.textContent('#dayMarks');
      return { ok: /整理しました/.test(t) || !ids.length, detail: `待ちの印${ids.length}・${t.replace(/\s+/g, ' ').slice(0, 60)}` };
    });
    await step('水揚げ→港へ', async () => {
      await toPortScreen();
      return 'ok';
    });
  }

  // ================================================================== voyage 2 (evening): イカ釣り, すぐ港へ
  let night = false;
  await step('夕方から出る（イカ）→出港', async () => {
    if (!(await page.locator('#nightTrip').count())) return { ok: false, detail: '夕方の出港の欄がない' };
    // on phones the departure options are folded into a <details> (R11 段3): open it first, as a player would
    await page.evaluate(() => { const d = document.querySelector('.depart-opts'); if (d) d.open = true; });
    if (vp.touch) await page.locator('#nightTrip').tap();
    else await page.check('#nightTrip');
    await page.waitForSelector('#portChart');
    const h = await page.textContent('h1');
    await act('#screen [data-act=depart]');
    await waitState((s) => s.screen === 'sea', 'at sea (night)');
    night = true;
    return { ok: /イカ釣り/.test(h), detail: h.replace(/\s+/g, ' ') };
  });
  if (night) {
    await step('イカ釣り（夜）開始→操業→停止', async () => {
      const sq = await page.evaluate(() => window.__ryoshi.schoolCenters().filter((s) => s.species === 'kensaki' || s.species === 'yari').sort((a, b) => a.y - b.y)[0]);
      if (sq) await routeDirect(sq.x, sq.y);
      if (!(await setMethod('ika'))) return { ok: false, detail: 'イカ釣りに切り替えられない' };
      await stopBoat();
      await act('#btnOp', { scroll: false });
      const s1 = await opStarted((s) => s.voyage.operating);
      if (!s1) return { ok: false, detail: `始まらない toast「${await toastText()}」` };
      for (let i = 0; i < 16; i++) await ff(600);
      await sleep(600);
      const opT = (await page.textContent('#opPanel')).replace(/\s+/g, ' ').slice(0, 100);
      await seaM('イカ釣り（夜）', 'ika-night');
      const n = await appv(() => (window.__ryoshi.app.voyage.op ? window.__ryoshi.app.voyage.op.landedCount : 0));
      await act('#btnOp', { scroll: false });
      const s2 = await opStarted((s) => !s.voyage.operating);
      return { ok: !!s2, detail: `釣れた${n}杯・停止${s2 ? 'OK' : 'NG'}｜${opT}` };
    });
    await step('帰港：すぐ港へ', async () => {
      await act('#btnPort', { scroll: false });
      await act('[data-act=returnDirect]');
      if (await visible('[data-act=haulConfirm]')) await act('[data-act=haulConfirm]');
      for (let i = 0; i < 10 && !(await visible('[data-act=toPort]')); i++) await ff(200);
      await page.waitForSelector('[data-act=toPort]', { timeout: 20000 });
      await pageM('水揚げ画面（夜）');
      const s = await st();
      await toPortScreen();
      return { ok: s.screen === 'receipt', detail: s.screen };
    });
  }
  await step('印の一覧（港：表示/並べ方/選んで消す）', async () => {
    await act('#screen .brief [data-act=marks]');
    await page.waitForSelector('#markFilter');
    const n0 = await page.locator('.mk-row').count();
    for (const v of await page.$$eval('#markFilter option', (o) => o.map((x) => x.value))) await page.selectOption('#markFilter', v);
    await page.selectOption('#markFilter', 'all');
    for (const v of await page.$$eval('#markSort option', (o) => o.map((x) => x.value))) await page.selectOption('#markSort', v);
    await act('[data-act=markSelect]');
    await pageM('印の一覧（港・印あり）', 'marks-port');
    if (!n0) return { ok: false, detail: '印がない' };
    const pk = page.locator('.mk-pick').first();
    await pk.scrollIntoViewIfNeeded();
    const pkBox = await pk.boundingBox();
    R.notes.push(`印の一覧の選ぶチェックボックスの大きさ ${pkBox ? `${Math.round(pkBox.width)}x${Math.round(pkBox.height)}px` : '不明'}`);
    if (vp.touch) await pk.tap();
    else await pk.check();
    await sleep(200);
    await act('[data-act=markBulkDel]');
    await act('[data-act=markBulkDelYes]');
    await sleep(200);
    const n1 = await page.locator('.mk-row').count();
    await closeModal();
    return { ok: n1 === n0 - 1, detail: `${n0}件→${n1}件` };
  });
  await step('自分の進行に戻す', async () => {
    await act('#screen [data-act=playtestRestore]');
    await act('[data-act=playtestRestoreConfirm]');
    await page.waitForSelector('#portChart');
    return { ok: (await st()).boatModel === 'skiff_1', detail: (await st()).boatModel };
  });
  R.errorsLeft = errBuf.splice(0);
  R.finishedAt = new Date().toISOString();
  await ctx.close();
  fs.writeFileSync(path.join(outDir, `${vp.id}.json`), JSON.stringify(R, null, 1));
  const failed = R.steps.filter((s) => !s.ok).length;
  log(`done: ${R.steps.length - failed}/${R.steps.length} steps passed, ${R.steps.reduce((a, s) => a + s.errors.length, 0)} errors`);
}

// ------------------------------------------------------------------ performance (CPU 4x slower)
function profileSummary(profile) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map();
  const self = new Map();
  let total = 0;
  const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
  profile.samples.forEach((id, i) => {
    const dt = profile.timeDeltas[i];
    const n = nodes.get(id);
    if (['(idle)', '(program)', '(root)'].includes(n.callFrame.functionName)) return;
    total += dt;
    self.set(key(n), (self.get(key(n)) || 0) + dt);
    const seen = new Set();
    let cur = id;
    while (cur != null) {
      const nn = nodes.get(cur);
      const k = key(nn);
      if (nn.callFrame.functionName !== '(root)' && !seen.has(k)) {
        incl.set(k, (incl.get(k) || 0) + dt);
        seen.add(k);
      }
      cur = parent.get(cur);
    }
  });
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ fn: k, ms: Math.round(v / 1000), pct: Math.round((v / Math.max(1, total)) * 100) }));
  return { busyMs: Math.round(total / 1000), inclusive: top(incl, 12), self: top(self, 8) };
}

async function runPerf(browser, port, vp) {
  const out = { vp: vp.id, name: vp.name, at: new Date().toISOString(), cases: [] };
  const ctx = await browser.newContext({ ...vp.ctx });
  const page = await ctx.newPage();
    // 港はページに分かれている（R9段7）: open the page that holds a button before pressing it
    for (const fn of ['click', 'tap', 'waitForSelector']) {
      const orig = page[fn].bind(page);
      page[fn] = async (sel, opts) => {
        try {
          await page.evaluate((q) => {
            const e = document.querySelector(q);
            const sec = e && e.closest('.port-page');
            if (sec && sec.hidden && window.__ryoshi && window.__ryoshi.showPortPage) window.__ryoshi.showPortPage(sec.dataset.page);
          }, sel);
        } catch {
          /* the page may be navigating */
        }
        return orig(sel, opts);
      };
    }

  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('qa-perf-set')) {
      localStorage.setItem('ryoshi-game:perf', JSON.stringify({ quality: 'auto', show: true }));
      sessionStorage.setItem('qa-perf-set', '1');
    }
  });
  const click = async (sel) => {
    await page.evaluate((q) => { const e = document.querySelector(q); const sec = e && e.closest('.port-page'); if (sec && sec.hidden && window.__ryoshi && window.__ryoshi.showPortPage) window.__ryoshi.showPortPage(sec.dataset.page); }, sel).catch(() => {});
    return vp.touch ? page.locator(sel).first().tap() : page.locator(sel).first().click();
  };
  await page.goto(`http://localhost:${port}/?dev=1&seed=77`);
  await click('[data-act=newGame]');
  await click('[data-act=startDiff][data-diff=easy]');
  await page.waitForSelector('#portChart');
  await click('[data-act=market]');
  await click('[data-act=playtestLoad]');
  await click('[data-act=playtestLoadConfirm]');
  await click('[data-act=boatQuote][data-offer=used_cruiser_a]');
  await click('[data-act=buyBoatConfirm]');
  await sleep(300);
  if (await page.isVisible('#modal [data-act=closeModal]')) await click('#modal [data-act=closeModal]');
  await click('[data-act=equip]');
  for (const [item, slot] of [['sonar_cs1', 'hull_sonar'], ['sounder_sv1', 'helm_sounder'], ['reel_electric', 'port_reel']]) {
    await page.locator(`[data-act=buy][data-item=${item}][data-slot=${slot}]`).scrollIntoViewIfNeeded().catch(() => {});
    await click(`[data-act=buy][data-item=${item}][data-slot=${slot}]`).catch(() => {});
    await click('[data-act=buyConfirm]').catch(() => {});
    await sleep(200);
    if (await page.isVisible('#modal [data-act=closeModal]').catch(() => false)) await click('#modal [data-act=closeModal]');
  }
  await click('[data-act=toPort]');
  await page.waitForSelector('#portChart');
  await click('#screen [data-act=depart]');
  await page.waitForFunction(() => window.__ryoshi.state().screen === 'sea');
  if (await page.isVisible('[data-act=guideOff]')) await click('[data-act=guideOff]');
  await page.evaluate(() => { const b = window.__ryoshi.app.voyage.boat; b.x = 1500; b.y = 2600; });
  await page.evaluate(() => window.__ryoshi.fastForward(20));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 300 });
  async function measure(label, setup) {
    await setup();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await sleep(3000);
    const g0 = await page.evaluate(() => (window.__ryoshi.app.voyage ? window.__ryoshi.app.voyage.world.time : 0));
    const fr0 = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
    void fr0;
    // count frames the page actually ran (rAF callbacks) alongside the profile
    await page.evaluate(() => { window.__qaFrames = 0; const f = () => { window.__qaFrames++; window.__qaRaf = requestAnimationFrame(f); }; window.__qaRaf = requestAnimationFrame(f); });
    await cdp.send('Profiler.start');
    const boxes = [];
    for (let i = 0; i < 4; i++) {
      await sleep(2500);
      boxes.push((await page.textContent('#perfBox').catch(() => '')).replace(/\n/g, ' / '));
    }
    const { profile } = await cdp.send('Profiler.stop');
    const raf = await page.evaluate(() => { cancelAnimationFrame(window.__qaRaf); return window.__qaFrames; });
    const g1 = await page.evaluate(() => (window.__ryoshi.app.voyage ? window.__ryoshi.app.voyage.world.time : 0));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const fps = boxes.map((b) => Number((b.match(/^(\d+)fps/) || [])[1])).filter((x) => !Number.isNaN(x));
    const sum = profileSummary(profile);
    const row = { label, perfBox: boxes[boxes.length - 1], fpsSamples: fps, rafPerSec: +(raf / 10).toFixed(1), gameSec: Math.round(g1 - g0), ...sum };
    out.cases.push(row);
    console.log(`[perf ${vp.id}] ${label}: fps ${fps.join(',')} busy ${sum.busyMs}ms game ${row.gameSec}s | ${row.perfBox}`);
    for (const t of sum.inclusive.slice(0, 6)) console.log(`   ${String(t.ms).padStart(5)}ms ${String(t.pct).padStart(3)}% ${t.fn}`);
  }
  await measure('(a) 航行・海図（小）', async () => {
    await page.evaluate(() => { window.__ryoshi.app.voyage.boat.throttle = 4; window.__ryoshi.app.speedIdx = 0; });
  });
  await measure('(b) 航行・海図（拡大）', async () => {
    await page.keyboard.press('c');
    await sleep(300);
  });
  await measure('(c) 操業・ソナー＋魚探', async () => {
    await page.keyboard.press('c');
    await page.evaluate(() => { window.__ryoshi.app.voyage.boat.throttle = 1; });
    for (let i = 0; i < 20 && Math.abs((await page.evaluate(() => window.__ryoshi.state().voyage.boat.speed))) > 0.4; i++) await page.evaluate(() => window.__ryoshi.fastForward(5));
    await page.keyboard.press(' ');
    await sleep(500);
    if (!(await page.evaluate(() => window.__ryoshi.app.sonarOpen))) await page.keyboard.press('o');
    if (!(await page.evaluate(() => window.__ryoshi.app.sounderOpen))) await page.keyboard.press('f');
    out.opStarted = await page.evaluate(() => window.__ryoshi.state().voyage.operating);
    out.panels = await page.evaluate(() => ({ sonar: window.__ryoshi.app.sonarOpen, sounder: window.__ryoshi.app.sounderOpen }));
  });
  await measure('(d) 操業・時間×1（基本の速さ＝前の×4）', async () => {
    await page.keyboard.press('1');
  });
  await measure('(e) 港の画面（待機）', async () => {
    await page.keyboard.press('1');
    await page.keyboard.press('h');
    await click('[data-act=returnDirect]');
    for (let i = 0; i < 10 && !(await page.isVisible('[data-act=toPort]')); i++) await page.evaluate(() => window.__ryoshi.fastForward(200));
    await click('[data-act=toPort]');
    await page.waitForSelector('#portChart');
  });
  out.errors = errors;
  await ctx.close();
  fs.writeFileSync(path.join(outDir, `perf-${vp.id}.json`), JSON.stringify(out, null, 1));
}

(async () => {
  const port = 8700 + Math.floor(Math.random() * 200);
  const server = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs'), String(port)], { stdio: 'ignore' });
  await sleep(700);
  const browser = await chromium.launch();
  try {
    const vps = VIEWPORTS.filter((v) => !pick || pick.includes(v.id));
    if (mode === 'flow' || mode === 'all') {
      for (const vp of vps) {
        const t0 = Date.now();
        try {
          await runFlow(browser, port, vp);
        } catch (e) {
          console.log(`[${vp.id}] flow aborted: ${e.stack}`);
        }
        console.log(`[${vp.id}] flow took ${Math.round((Date.now() - t0) / 1000)} s`);
      }
    }
    if (mode === 'perf' || mode === 'all') {
      for (const vp of vps.filter((v) => v.id === 'p7land' || v.id === 'pc1280')) {
        try {
          await runPerf(browser, port, vp);
        } catch (e) {
          console.log(`[perf ${vp.id}] aborted: ${e.stack}`);
        }
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }
})();
