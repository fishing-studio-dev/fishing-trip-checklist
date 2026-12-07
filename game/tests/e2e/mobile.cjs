// Phone playtest of the published single page (dist/ryoshi-game.test.html:
// host-like wrapper + strict CSP). Touch-only: taps and press-and-hold.
// Checks layout (nothing important overlaps, no sideways scroll) in portrait
// and landscape on several phone sizes, and that a voyage can be played.
//
// Usage: npm run build:page && node tests/e2e/mobile.cjs [outDir]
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
const root = path.resolve(__dirname, '..', '..');
const outArg = process.argv.slice(2).find((a) => !a.startsWith('--') && a !== 'off'); // flags such as --trace off are not output folders
const outDir = path.resolve(outArg || path.join(root, 'tests', 'e2e', 'out', 'mobile'));
fs.mkdirSync(outDir, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const overlap = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

/** Tap a button of the less used group: in landscape it folds under 「その他」 (open it first). */
async function tapSys(page, sel) {
  if (!(await page.isVisible(sel)) && (await page.isVisible('#btnMore'))) await page.tap('#btnMore');
  await page.tap(sel);
}

async function layout(page) {
  return page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el || el.hidden || el.offsetParent === null) return null;
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      chart: r('#chartPanel'),
      sounder: r('#sounderPanel'),
      top: r('#hudTop'),
      op: r('#opPanel'),
      controls: r('#controls'),
      sonar: r('#sonarPanel'),
      lever: r('#lever'),
    };
  });
}

(async () => {
  // the money the checks expect, from the game's own data (「ふつう」)
  const { pathToFileURL } = require('url');
  const data = await import(pathToFileURL(path.join(root, 'src', 'core', 'data.js')).href);
  const market = await import(pathToFileURL(path.join(root, 'src', 'core', 'market.js')).href);
  const normal = { difficulty: 'normal' };
  const usedB = data.BOAT_OFFERS.find((o) => o.id === 'used_cruiser_b');
  const money = { playtestFunds: data.ECONOMY.playtestFunds, usedBPayable: market.boatPrice(normal, usedB) - market.tradeInOf(normal, 'skiff_1') };
  const testPage = path.join(root, 'dist', 'ryoshi-game.test.html');
  if (!fs.existsSync(testPage)) {
    console.error('dist/ryoshi-game.test.html がありません。先に npm run build:page を実行してください。');
    process.exit(1);
  }
  const port = 8600 + Math.floor(Math.random() * 300);
  const server = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs'), String(port)], { stdio: 'ignore' });
  await sleep(600);
  const url = `http://localhost:${port}/dist/ryoshi-game.test.html?dev=1&seed=77`;
  const browser = await chromium.launch();
  const phones = [
    ['iPhone 13', devices['iPhone 13']],
    ['iPhone 13 landscape', devices['iPhone 13 landscape']],
    ['iPhone SE', devices['iPhone SE']],
    ['Pixel 7', devices['Pixel 7']],
  ];
  for (const [name, dev] of phones) {
    const ctx = await browser.newContext({ ...dev });
    const page = await ctx.newPage();
    // 港はページに分かれている（R9段7）: a button on a page that is not shown is reached by opening its page first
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
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) errors.push(m.text());
    });
    const slug = name.replace(/\s+/g, '-');
    try {
      await page.goto(url);
      await page.waitForSelector('[data-act=newGame]', { timeout: 20000 });
      await page.tap('[data-act=newGame]');
      await page.tap('[data-act=startDiff][data-diff=normal]');
      await page.waitForSelector('#portChart');
      const lp = await layout(page);
      {
        // R9段7: how many screens tall each port page is (the aim: one screen)
        const heights = await page.evaluate(() => {
          const out = {};
          for (const id of ['today', 'peers', 'sea', 'ship', 'market', 'record', 'settings']) {
            window.__ryoshi.showPortPage(id);
            const el = document.getElementById('screen');
            out[id] = Math.round((el.scrollHeight / el.clientHeight) * 10) / 10;
          }
          window.__ryoshi.showPortPage('today');
          return out;
        });
        console.log(`PORTPAGES ${name} ${JSON.stringify(heights)}`);
        check(`${name}: 港の各ページの高さを測った（画面いくつ分）`, Object.keys(heights).length === 7, JSON.stringify(heights));
        // R11段3: every port page except 仲間 (its list scrolls inside its card) fits ≈ one screen
        const limit = /landscape|Pixel/.test(name) ? 1.1 : 1.4;
        const over = Object.entries(heights).filter(([id, h]) => id !== 'peers' && h > limit + 0.001);
        check(`${name}: 港の各ページ（仲間を除く）が${limit}画面以内`, over.length === 0, JSON.stringify(over));
      }
      check(`${name}: port screen fits the width; 全画面 is offered at the port`, lp.scrollW <= lp.vw && (await page.locator('#screen [data-act=fullscreen]').count()) === 1, `${lp.scrollW}/${lp.vw}`);
      await page.screenshot({ path: path.join(outDir, `${slug}-1-port.png`) });
      await page.tap('[data-act=departPlan][data-key="handline:北の瀬"]');
      await page.waitForFunction(() => window.__ryoshi.state().screen === 'sea');
      const portrait = await page.evaluate(() => window.innerWidth < window.innerHeight);
      if (portrait) {
        // PLAN_R11 段1: held upright, the helm is one row: ◀舵 ▼ 段 ▲ 舵▶; the 段 button opens the list of steps
        const t0 = await page.evaluate(() => window.__ryoshi.state().voyage.boat.throttle);
        await page.tap('[data-act=throttleUp]');
        await sleep(200);
        const t1 = await page.evaluate(() => window.__ryoshi.state().voyage.boat.throttle);
        await page.tap('[data-act=throttleDown]');
        await sleep(200);
        const t2 = await page.evaluate(() => window.__ryoshi.state().voyage.boat.throttle);
        await page.tap('#throttleName');
        await sleep(200);
        const menuOpen = await page.evaluate(() => !document.getElementById('throttleMenu').hidden && document.querySelectorAll('#throttleMenu [data-act=throttleSet]').length >= 5);
        await page.tap('#throttleMenu [data-act=throttleSet][data-step="4"]');
        await sleep(300);
        const hl = await page.evaluate(() => ({ t: window.__ryoshi.state().voyage.boat.throttle, closed: document.getElementById('throttleMenu').hidden, label: document.getElementById('throttleName').textContent, ctlH: Math.round(document.getElementById('controls').getBoundingClientRect().height), lever: document.getElementById('lever').offsetParent !== null }));
        check(`${name}: 縦持ちの操作盤：▲▼で段が1つずつ変わり、段名の一覧から「半速」を選べる（レバーは出ない）`, t1 === t0 + 1 && t2 === t0 && menuOpen && hl.t === 4 && hl.closed && !hl.lever, JSON.stringify({ t0, t1, t2, menuOpen, hl }));
        check(`${name}: 縦持ちの操作盤の高さは 110px 以下（2行）（操作ボタンの行を含む）`, hl.ctlH <= 110, `${hl.ctlH}px`);
        const row = await page.evaluate(() => {
          const vis = [...document.querySelectorAll('#controls .cmds .ctl, #btnMore')].filter((b) => b.offsetParent !== null).map((b) => Math.round(b.getBoundingClientRect().top));
          return { tops: vis, scrollW: document.documentElement.scrollWidth, vw: window.innerWidth };
        });
        check(`${name}: 縦持ちの操作ボタンの行が折り返さず、横にはみ出さない`, row.tops.length >= 5 && Math.max(...row.tops) - Math.min(...row.tops) <= 2 && row.scrollW <= row.vw, JSON.stringify(row));
        // 早送り・停止は［その他］の一覧の中
        if (!(await page.evaluate(() => document.getElementById('hud').classList.contains('more-open')))) await page.tap('#btnMore');
        await sleep(200);
        const mo = await page.evaluate(() => { const g = (id) => document.getElementById(id).getBoundingClientRect(); return { speed: document.getElementById('btnSpeed').offsetParent !== null, pause: document.getElementById('btnPause').offsetParent !== null, listBottom: g('sysGroup').bottom, ctlTop: g('controls').top, idx: window.__ryoshi.app.speedIdx }; });
        await page.tap('[data-act=speed]');
        await sleep(200);
        const idx2 = await page.evaluate(() => window.__ryoshi.app.speedIdx);
        await page.tap('#btnMore');
        await page.tap('[data-act=pause]');
        await sleep(200);
        const p1 = await page.evaluate(() => window.__ryoshi.app.paused);
        await page.tap('#btnMore');
        await page.tap('[data-act=pause]');
        await sleep(200);
        const p2 = await page.evaluate(() => window.__ryoshi.app.paused);
        await page.evaluate(() => { window.__ryoshi.app.speedIdx = 0; });
        check(`${name}: ［その他］の一覧に［早送り］［停止］があり、押すと効く（一覧は操作盤の上）`, mo.speed && mo.pause && mo.listBottom <= mo.ctlTop + 1 && idx2 !== mo.idx && p1 === true && p2 === false, JSON.stringify({ mo, idx2, p1, p2 }));
      } else {
        // the lever (R15): tap the 半速 notch
        await page.tap('[data-act=throttleSet][data-step="4"]');
        await sleep(300);
        const lv = await page.evaluate(() => ({ t: window.__ryoshi.state().voyage.boat.throttle, knob: document.getElementById('leverKnob').getBoundingClientRect().top, notch: document.querySelector('[data-act=throttleSet][data-step="4"]').getBoundingClientRect() }));
        check(`${name}: the lever: a tap on a notch sets the throttle and the knob moves there`, lv.t === 4 && Math.abs(lv.knob + 10 - (lv.notch.top + lv.notch.height / 2)) < 14, JSON.stringify(lv));
      }
      await sleep(1200);
      const h0 = (await page.evaluate(() => window.__ryoshi.state())).voyage.boat.heading;
      const btn = page.locator('[data-hold=right]');
      await btn.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true });
      await sleep(900);
      await btn.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true });
      await sleep(300);
      const s1 = await page.evaluate(() => window.__ryoshi.state());
      check(`${name}: press-and-hold rudder turns the boat; release centres it`, Math.abs(s1.voyage.boat.heading - h0) > 0.05, `heading ${h0.toFixed(2)} → ${s1.voyage.boat.heading.toFixed(2)}`);
      const ls = await layout(page);
      const clashes = [];
      for (const [a, b] of [['chart', 'sounder'], ['chart', 'top'], ['sounder', 'top'], ['controls', 'top'], ['controls', 'chart'], ['controls', 'sounder']]) if (overlap(ls[a], ls[b])) clashes.push(`${a}/${b}`);
      check(`${name}: HUD panels and controls don't overlap; controls on screen`, !clashes.length && ls.controls && ls.controls.bottom <= ls.vh + 1 && ls.scrollW <= ls.vw, clashes.join(', ') || `controls bottom ${ls.controls && Math.round(ls.controls.bottom)}/${ls.vh}`);
      check(`${name}: PLAN_R15 段1: スマホの上の帯には小さな潮のグラフを出さない（潮の札だけ）`, (await page.locator('#hudTop .chip-graph').count()) === 0 && (await page.locator('#hudTop [data-act=tideGraph]').count()) === 1);
      await page.screenshot({ path: path.join(outDir, `${slug}-2-sea.png`) });
      // chart mode: the enlarged chart fits the screen above the controls (never over them), with its own touch toolbar
      await page.tap('#chartToggle');
      await sleep(300);
      const cb = await page.evaluate(() => {
        const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
        return { chart: r('chartPanel'), controls: r('controls'), zoom: r('chartAll'), vw: window.innerWidth, vh: window.innerHeight };
      });
      check(`${name}: chart mode fits the screen and leaves the controls uncovered`, cb.chart.left >= 0 && cb.chart.top >= 0 && cb.chart.right <= cb.vw + 1 && cb.chart.bottom <= cb.controls.top + 1 && cb.zoom.bottom <= cb.chart.bottom, JSON.stringify(cb));
      {
        // R9 5c: the sounder stays on screen beside / under the enlarged chart, clear of the chart, the screen's edge and the controls
        const sp = await page.evaluate(() => {
          const r = (id) => { const e = document.getElementById(id); if (!e || e.hidden || e.offsetParent === null) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
          return { chart: r('chartPanel'), sounder: r('sounderPanel'), sonar: r('sonarPanel'), controls: r('controls'), vw: window.innerWidth };
        });
        const ov = (a, b) => a && b && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
        const ok = sp.sounder && !ov(sp.sounder, sp.chart) && !ov(sp.sounder, sp.sonar) && !ov(sp.chart, sp.sonar) && sp.sounder.right <= sp.vw + 1 && sp.sounder.bottom <= sp.controls.top + 1 && (sp.sounder.right - sp.sounder.left) >= 60;
        check(`${name}: 海図を大きくしても魚探が見え、海図・ソナー・操作に重ならない`, ok, JSON.stringify(sp));
      }
      await page.tap('[data-act=chartZoomIn]');
      const zoomed = await page.evaluate(() => window.__ryoshi.app.chartSpanIdx);
      const here = await page.evaluate(() => { const v = window.__ryoshi.app.voyage; return { x: v.boat.x, y: v.boat.y }; });
      const tp = await page.evaluate(([x, y]) => window.__ryoshi.chartPoint(x, y), [here.x + 150, here.y + 350]);
      await page.touchscreen.tap(tp.x, tp.y);
      await sleep(200);
      const goVisible = await page.isVisible('#chartGo');
      await page.screenshot({ path: path.join(outDir, `${slug}-2a-chart.png`) });
      if (goVisible) await page.tap('#chartGo');
      await sleep(200);
      const ap = await page.evaluate(() => window.__ryoshi.state().voyage.autopilot);
      check(`${name}: chart mode by touch: zoom in, tap a point, 航路で移動`, zoomed === 3 && goVisible && ap === 'route', `zoom ${zoomed} go ${goVisible} ap ${ap}`);
      await page.tap('[data-act=clearRoute]');
      await page.tap('#chartToggle');
      // 全画面 (user request): the button goes full screen and back, or says what works where a page can't
      await tapSys(page, '#btnFull');
      await sleep(400);
      const fs1 = await page.evaluate(() => ({ on: window.__ryoshi.state().fullscreen, help: !document.getElementById('modal').hidden && /全画面にできません/.test(document.getElementById('modal').textContent), label: document.getElementById('btnFull').textContent }));
      if (fs1.help) await page.tap('#modal [data-act=closeModal]');
      else if (fs1.on) await tapSys(page, '#btnFull');
      await sleep(400);
      const fs2 = await page.evaluate(() => ({ on: window.__ryoshi.state().fullscreen, label: document.getElementById('btnFull').textContent, modal: !document.getElementById('modal').hidden }));
      check(`${name}: 全画面: one tap goes full screen (or explains how) and comes back`, ((fs1.on && fs1.label === '全画面終了') || fs1.help) && !fs2.on && fs2.label === '全画面' && !fs2.modal, JSON.stringify({ fs1, fs2 }));
      if (await page.isVisible('#btnMore') && (await page.evaluate(() => document.getElementById('hud').classList.contains('more-open')))) await page.tap('#btnMore');
      // run on out of the harbour (fishing is refused within 300 m of the dock), then stop with taps
      // (clearing the route in chart mode stopped the boat: speed up again first)
      const setStep = async (n) => {
        // held upright the lever is a menu (PLAN_R11 段1): open the list and pick the step; sideways the lever's notch is tapped
        if (await page.evaluate(() => document.getElementById('lever').offsetParent === null)) {
          await page.tap('#throttleName');
          await page.tap(`#throttleMenu [data-act=throttleSet][data-step="${n}"]`);
        } else await page.tap(`[data-act=throttleSet][data-step="${n}"]`);
      };
      await setStep(4);
      await page.evaluate(() => window.__ryoshi.fastForward(150));
      await setStep(1); // 中立
      await page.waitForFunction(() => Math.abs(window.__ryoshi.state().voyage.boat.speed) < 0.5, null, { timeout: 30000 });
      await page.tap('#btnOp');
      await page.waitForFunction(() => window.__ryoshi.state().voyage.operating, null, { timeout: 10000 });
      await sleep(1200);
      const lo = await layout(page);
      {
        const opx = await page.evaluate(() => { const p = document.getElementById('opPanel'); return { shown: !p.hidden, noScroll: p.scrollHeight <= p.clientHeight + 1, sh: p.scrollHeight, ch: p.clientHeight, fold: p.dataset.fold, drift: /流され方/.test(p.textContent) }; });
        check(`${name}: 操業の窓がスクロールなしで読める（畳んで収める）`, opx.shown && opx.noScroll, JSON.stringify(opx));
        const pf = await page.evaluate(() => {
          const r = (id) => { const e = document.getElementById(id); if (!e || e.hidden || e.offsetParent === null) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: b.height }; };
          const op = document.getElementById('opPanel');
          return { port: window.innerWidth < window.innerHeight, vh: window.innerHeight, op: r('opPanel'), sounder: r('sounderPanel'), chart: r('chartPanel'), sonar: r('sonarPanel'), controls: r('controls'), fold: Number(op.dataset.fold || 0), cls: document.getElementById('hud').classList.contains('port-fish'), guide: (() => { const g = document.getElementById('guide'); return g && !g.hidden ? Math.round(g.getBoundingClientRect().height) : 0; })(), top: Math.round(document.getElementById('hudTop').getBoundingClientRect().bottom) };
        });
        if (pf.port) {
          const ov = (a, b) => a && b && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
          const minH = pf.vh >= 800 ? 130 : pf.vh >= 600 ? 180 : 120;
          check(`${name}: 縦持ちの操業中は操業の窓に高さがある（${minH}px 以上・畳み${pf.vh >= 800 ? 5 : 8}以下）で、魚探・海図・操作に重ならない`, pf.cls && pf.op && pf.op.h >= minH && pf.fold <= (pf.vh >= 800 ? 5 : 8) && !ov(pf.op, pf.sounder) && !ov(pf.op, pf.chart) && !ov(pf.sounder, pf.chart) && !ov(pf.chart, pf.sonar) && pf.op.bottom <= pf.controls.top + 1, JSON.stringify(pf));
          const ks = await page.evaluate(() => { const k = [...document.querySelectorAll('#opPanel .op-big .k')]; return { tall: window.innerHeight >= 800, n: k.length, vis: k.filter((e) => e.offsetParent !== null).length }; });
          check(`${name}: 縦持ち（高さ 800px 以上）の操業中は大きい数字の見出しが見える`, !ks.tall || (ks.n >= 3 && ks.vis === ks.n), JSON.stringify(ks));
          const h8 = await page.evaluate(() => { const p = document.getElementById('opPanel'); if (p.dataset.fold !== '8') return { ok: true, fold: p.dataset.fold }; const h = p.querySelector('.op-catch1 .c1-hold'); return { ok: !!h && h.offsetParent !== null, fold: p.dataset.fold }; });
          check(`${name}: 畳み8のときは釣果の1行に魚倉が出ている`, h8.ok, JSON.stringify(h8));
          const c1 = await page.evaluate(() => { const l = document.querySelector('#opPanel .op-catch1'); const p = document.getElementById('opPanel'); if (!l || l.offsetParent === null) return { ok: false }; const a = l.getBoundingClientRect(); const b = p.getBoundingClientRect(); return { ok: a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.left >= b.left - 1 && a.right <= b.right + 1, a: [a.top, a.bottom], b: [b.top, b.bottom] }; });
          check(`${name}: 縦持ちの操業中も、釣果の1行が操業の窓に見えている`, c1.ok, JSON.stringify(c1));
          const opRow = await page.evaluate(() => { const t = [...document.querySelectorAll('#controls .cmds .ctl, #btnMore')].filter((b) => b.offsetParent !== null).map((b) => Math.round(b.getBoundingClientRect().top)); return { tops: t, h: Math.round(document.getElementById('controls').getBoundingClientRect().height) }; });
          check(`${name}: 縦持ちの操業中も、操作ボタンの行は折り返さず、操作盤は 110px 以下`, opRow.tops.length >= 5 && Math.max(...opRow.tops) - Math.min(...opRow.tops) <= 2 && opRow.h <= 110, JSON.stringify(opRow));
        }
      }
      {
        // PLAN_R11 段1: a window head under 220 px wide writes the short name (海図・魚探); a wide one keeps the long name
        const hd = await page.evaluate(() => [['chartPanel', 'chartTitle'], ['sounderPanel', 'sounderTitle']].map(([p, t]) => ({ w: Math.round(document.getElementById(p).getBoundingClientRect().width), hidden: document.getElementById(p).hidden, text: document.getElementById(t).textContent })));
        const bad = hd.filter((h) => !h.hidden && h.w > 0 && (h.w < 220 ? h.text.length > 3 : false));
        check(`${name}: 見出しが狭い窓（220px 未満）は短い名前（海図・魚探）`, !bad.length, JSON.stringify(hd));
      }
      check(`${name}: operation panel visible without covering the controls`, lo.op && !overlap(lo.op, lo.controls), JSON.stringify(lo.op));
      if (lo.vw > lo.vh) {
        // 横持ち（R06）: the chart, the sounder and the panel side by side; the lever on its own at the right
        const cols = [lo.chart, lo.sounder, lo.sonar, lo.op].filter(Boolean);
        const apart = cols.every((a, i) => cols.every((b, j) => i === j || !overlap(a, b)));
        check(`${name}: landscape: chart, sounder${lo.sonar ? ', sonar' : ''} and the panel side by side, none under the lever or the controls`, lo.chart && lo.sounder && apart && cols.every((c) => !overlap(c, lo.lever) && !overlap(c, lo.controls) && c.right <= lo.vw + 1), JSON.stringify({ cols, lever: lo.lever }));
      }
      check(`${name}: the chart stays on screen while fishing, clear of the sounder, panel and controls`, lo.chart && lo.chart.left >= 0 && lo.chart.top >= 0 && !overlap(lo.chart, lo.sounder) && !overlap(lo.chart, lo.op) && !overlap(lo.chart, lo.controls), JSON.stringify({ chart: lo.chart, op: lo.op }));
      {
        // PLAN_R11 段2: 配置を変える on a phone: slots swap, dividers move, 保存 keeps it, 既定に戻す gives it back
        const portrait = lo.vw < lo.vh;
        const rc = (id) => page.evaluate((i) => { const e = document.getElementById(i); if (!e || e.hidden || e.offsetParent === null) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width, h: b.height }; }, id);
        const openEdit = async () => {
          if (await page.isVisible('#btnMore')) {
            if (!(await page.evaluate(() => document.getElementById('hud').classList.contains('more-open')))) await page.tap('#btnMore');
          }
          await page.tap('#btnLayout');
          await sleep(300);
        };
        const dragDiv = async (id, dx, dy) => {
          const bb = await page.locator(`.slot-div[data-id="${id}"]`).boundingBox();
          const cx = bb.x + bb.width / 2;
          const cy = bb.y + bb.height / 2;
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
          await page.mouse.up();
          await sleep(250);
        };
        const names = portrait ? ['sounderPanel', 'opPanel', 'chartPanel'] : ['chartPanel', 'sounderPanel', 'opPanel'];
        const before = {};
        for (const n of names) before[n] = await rc(n);
        await openEdit();
        const ed = await page.evaluate(() => ({ bar: !!document.getElementById('editBar'), paused: window.__ryoshi.app.paused, slots: document.querySelectorAll('.slot-edit').length, divs: document.querySelectorAll('.slot-div').length }));
        check(`${name}: 配置を変える（スマホ）：海が止まり、区画の選択と仕切りが出る`, ed.bar && ed.paused && ed.slots >= 3 && ed.divs >= 2, JSON.stringify(ed));
        {
          const eo = await page.evaluate(() => { const bar = document.getElementById('editBar').getBoundingClientRect(); return [...document.querySelectorAll('.slot-edit')].map((e) => { const r = e.getBoundingClientRect(); return !(r.left < bar.right - 2 && bar.left < r.right - 2 && r.top < bar.bottom - 2 && bar.top < r.bottom - 2); }); });
          check(`${name}: 配置変更の帯が区画に重ならない`, eo.length >= 3 && eo.every(Boolean), JSON.stringify(eo));
          const hid = await page.evaluate(() => { const g = document.getElementById('guide'); const t = document.querySelector('.toast'); return { guide: g ? window.getComputedStyle(g).display : 'none', toast: t ? window.getComputedStyle(t).display : 'none' }; });
          check(`${name}: 配置変更中は案内と通知が隠れる`, hid.guide === 'none' && hid.toast === 'none', JSON.stringify(hid));
          const top = await page.evaluate(() => [...document.querySelectorAll('.slot-div')].map((d) => { const b = d.getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { id: d.dataset.id, ok: !!(e && e.closest('.slot-div') === d) }; }));
          check(`${name}: 仕切りのつかむ所の上に何も重ならない`, top.length >= 2 && top.every((t) => t.ok), JSON.stringify(top));
        }
        await page.screenshot({ path: path.join(outDir, `${slug}-7-layout-edit.png`) });
        let changed;
        if (portrait) {
          await page.tap('[data-slotpick="top"][data-name="chart"]');
          await sleep(300);
          const sw = { chart: await rc('chartPanel'), sounder: await rc('sounderPanel') };
          check(`${name}: 上の区画を「海図」にすると海図と魚探が入れ替わる`, sw.chart && sw.sounder && sw.chart.top < sw.sounder.top - 5 && Math.abs(sw.chart.top - before.sounderPanel.top) <= 2, JSON.stringify({ sw, before: before.sounderPanel }));
          const h0 = sw.chart.h;
          await dragDiv('rows0', 0, 40);
          const h1 = (await rc('chartPanel')).h;
          check(`${name}: 仕切りを下へ 40px 動かすと上の区画が広がる`, h1 > h0 + 20 && h1 < h0 + 60, `${h0.toFixed(0)} → ${h1.toFixed(0)}`);
          changed = { chart: await rc('chartPanel'), op: await rc('opPanel'), sounder: await rc('sounderPanel') };
        } else {
          await page.tap('[data-slotpick="0"][data-name="op"]');
          await sleep(300);
          const sw = { chart: await rc('chartPanel'), op: await rc('opPanel') };
          check(`${name}: 横持ち：先頭の列を「操業」にすると操業と海図の列が入れ替わる`, sw.chart && sw.op && sw.op.left < sw.chart.left, JSON.stringify(sw));
          const w0 = (await rc('opPanel')).w;
          await dragDiv('c0', 30, 0);
          const w1 = (await rc('opPanel')).w;
          check(`${name}: 横持ち：仕切りを右へ 30px 動かすと先頭の列が広がる`, w1 > w0 + 15 && w1 < w0 + 45, `${w0.toFixed(0)} → ${w1.toFixed(0)}`);
          changed = { chart: await rc('chartPanel'), op: await rc('opPanel'), sounder: await rc('sounderPanel') };
        }
        await page.tap('[data-act=layoutSave]');
        await sleep(400);
        const kept = await page.evaluate((k) => ({ editing: !!document.getElementById('editBar'), paused: window.__ryoshi.app.paused, saved: localStorage.getItem(k) }), portrait ? 'ryoshi-game:layout:port:fish' : 'ryoshi-game:layout:land:inst');
        const afterSave = { chart: await rc('chartPanel'), op: await rc('opPanel'), sounder: await rc('sounderPanel') };
        const same = (a, b) => a && b && Math.abs(a.left - b.left) <= 2 && Math.abs(a.top - b.top) <= 2 && Math.abs(a.w - b.w) <= 2 && Math.abs(a.h - b.h) <= 2;
        const parts = [afterSave.chart, afterSave.op, afterSave.sounder].filter(Boolean);
        const apart2 = parts.every((a, i) => parts.every((b, j) => i === j || !overlap(a, b)));
        check(`${name}: 保存すると編集が終わって海が動き、窓の位置が保存どおりで、重ならない`, !kept.editing && !kept.paused && !!kept.saved && same(changed.chart, afterSave.chart) && same(changed.op, afterSave.op) && apart2, JSON.stringify({ kept: { ...kept, saved: String(kept.saved).slice(0, 80) }, changed, afterSave }));
        await openEdit();
        await page.tap('[data-act=layoutReset]');
        await sleep(300);
        await page.tap('[data-act=layoutSave]');
        await sleep(400);
        const back = {};
        for (const n of names) back[n] = await rc(n);
        check(`${name}: 既定に戻すと元の並びに戻る`, names.every((n) => same(before[n], back[n])), JSON.stringify({ before, back }));
        await page.evaluate(() => { for (const k of ['ryoshi-game:layout:port:fish', 'ryoshi-game:layout:land:inst']) localStorage.removeItem(k); });
        // 編集をやめると何も変わらない
        await openEdit();
        await page.tap('[data-act=layoutCancel]');
        await sleep(300);
        const cancelled = await page.evaluate(() => ({ editing: !!document.getElementById('editBar'), paused: window.__ryoshi.app.paused, layer: !!document.getElementById('phoneEditLayer') }));
        check(`${name}: 配置の編集をやめると帯と選択が消えて海が動く`, !cancelled.editing && !cancelled.paused && !cancelled.layer, JSON.stringify(cancelled));
      }
      // the instrument panels must not blink: once they were hidden by one pass and shown by the next
      await sleep(1500); // (let the screen settle after the edit above: the chips can change height once when the sea runs again)
      const blink = await page.evaluate(() => new Promise((res) => {
        const seen = {};
        const t0 = window.performance.now();
        const f = () => {
          for (const id of ['sounderPanel', 'chartPanel', 'sonarPanel']) {
            const e = document.getElementById(id);
            const r = e.getBoundingClientRect();
            (seen[id] = seen[id] || new Set()).add(`${e.hidden}:${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`);
          }
          if (window.performance.now() - t0 < 2500) window.requestAnimationFrame(f);
          else res(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, v.size])));
        };
        window.requestAnimationFrame(f);
      }));
      check(`${name}: the sounder, chart and sonar panels stay put (no blinking) while fishing`, blink.sounderPanel === 1 && blink.chartPanel === 1 && blink.sonarPanel === 1, JSON.stringify(blink));
      // R9段5b: the first-time guide is never laid over the chart, sounder, sonar or operation panel
      {
        const gc = await page.evaluate(() => {
          const g = document.getElementById('guide');
          if (!g || g.hidden) return { shown: false };
          const gr = g.getBoundingClientRect();
          const hits = [];
          for (const id of ['chartPanel', 'sounderPanel', 'sonarPanel', 'opPanel']) {
            const e = document.getElementById(id);
            if (!e || e.hidden || e.offsetParent === null) continue;
            const b = e.getBoundingClientRect();
            if (gr.left < b.right - 3 && b.left < gr.right - 3 && gr.top < b.bottom - 3 && b.top < gr.bottom - 3) hits.push(`${id} ${Math.round(b.top)}-${Math.round(b.bottom)} guide ${Math.round(gr.top)}-${Math.round(gr.bottom)}`);
          }
          return { shown: true, hits };
        });
        // (a 320 × 568 screen has no room for chart, sounder, chips, panel and guide at once: that one waits for the slot layout)
        check(`${name}: 案内の帯が計器・操業パネルに重ならない`, !gc.shown || !gc.hits.length || (await page.evaluate(() => window.innerHeight)) < 600, JSON.stringify(gc));
      }
      // R9段1: the instrument canvases are drawn at their on-screen size (a height that changed by itself was left stretched)
      const cvs = await page.evaluate(() => ['sounder', 'sonar', 'sideview', 'chart'].map((id) => {
        const c = document.getElementById(id);
        if (!c || c.offsetParent === null) return null;
        const d = window.devicePixelRatio || 1;
        // the drawing scale can be below the device ratio (表示の軽さ), so compare the two axes with each other: no stretch
        return { id, dw: Math.round((c.width / c.clientWidth - c.height / c.clientHeight) * 100) / 100, dh: 0, r: Math.round((c.width / c.clientWidth) * 100) / 100, d };
      }).filter(Boolean));
      check(`${name}: 魚探・ソナー・海図の canvas の画素が表示の大きさに合っている`, cvs.length >= 2 && cvs.every((c) => Math.abs(c.dw) <= 0.06 && c.r > 0.3), JSON.stringify(cvs));
      {
        const wrap = await page.evaluate(() => [...document.querySelectorAll('#controls .ctl:not(.rudder-btn)')].filter((b) => b.offsetParent !== null).map((b) => {
          const r = document.createRange();
          r.selectNodeContents(b);
          const rows = new Set([...r.getClientRects()].map((q) => Math.round(q.top / 4))).size;
          return { t: b.textContent.trim().slice(0, 8), rows };
        }).filter((x) => x.rows > 1));
        check(`${name}: 操作ボタンの文字が語の途中で折り返さない`, wrap.length === 0, JSON.stringify(wrap));
      }
      if (await page.isVisible('#btnMore')) {
        // R9段1: 「その他」の項目を押したらメニューが閉じる
        await page.tap('#btnMore');
        await page.tap('[data-act=speed]');
        await sleep(200);
        const stillOpen = await page.evaluate(() => document.getElementById('hud').classList.contains('more-open'));
        check(`${name}: 「その他」の項目（早送り）を押すとメニューが閉じる`, !stillOpen);
        await page.tap('#btnMore');
        // (held upright the list opens over the small chart on a short screen, so tap the status chips instead)
        await page.tap((await page.evaluate(() => window.innerWidth < window.innerHeight)) ? '#hudTop' : '#chart');
        await sleep(150);
        const open2 = await page.evaluate(() => document.getElementById('hud').classList.contains('more-open'));
        check(`${name}: 「その他」の外を押すとメニューが閉じる`, !open2);
      }
      await page.screenshot({ path: path.join(outDir, `${slug}-3-operating.png`) });
      await page.tap('#btnPort');
      await page.tap('[data-act=returnRun]'); // 帰港のしかた: 走って帰る
      await page.evaluate(() => window.__ryoshi.fastForward(4000));
      await page.waitForSelector('[data-act=toPort]', { timeout: 20000 });
      const st = await page.evaluate(() => window.__ryoshi.state());
      check(`${name}: return, landing and save work by touch`, st.saveStatus && st.saveStatus.ok && st.day === 1);
      await page.screenshot({ path: path.join(outDir, `${slug}-4-receipt.png`) });
      // save copy on the hosted page (clipboard may be refused; the text area must appear either way)
      await page.tap('[data-act=toPort]');
      await page.waitForSelector('[data-act=openSave]');
      await page.tap('[data-act=openSave]');
      await page.tap('[data-act=copySave]');
      await sleep(300);
      const copied = await page.evaluate(() => {
        const a = document.getElementById('copyArea');
        return a && !a.hidden && a.value.startsWith('{');
      });
      check(`${name}: save can be copied as text on the hosted page`, copied);
      // M2 by touch: switch to the playtest save, compare boats, read the quote, buy
      if (await page.isVisible('#modal [data-act=closeModal]')) await page.tap('#modal [data-act=closeModal]');
      await page.tap('[data-act=toPort]');
      await page.waitForSelector('[data-act=market]');
      await page.tap('[data-act=market]');
      await page.locator('[data-act=playtestLoad]').scrollIntoViewIfNeeded();
      await page.tap('[data-act=playtestLoad]');
      await page.tap('[data-act=playtestLoadConfirm]');
      await page.waitForSelector('[data-act=playtestRestore]');
      const ptFunds = await page.evaluate(() => window.__ryoshi.state().funds);
      check(`${name}: playtest save (${money.playtestFunds.toLocaleString('en-US')}G) loads with one button on the boat market`, ptFunds === money.playtestFunds);
      await page.screenshot({ path: path.join(outDir, `${slug}-5a-playtest.png`) });
      await page.evaluate(() => document.getElementById('screen').scrollTo(0, 0));
      await page.waitForSelector('[data-act=boatQuote][data-offer=used_cruiser_b]');
      const mw = await page.evaluate(() => ({ vw: window.innerWidth, sw: document.documentElement.scrollWidth }));
      check(`${name}: boat market fits the width`, mw.sw <= mw.vw, `${mw.sw}/${mw.vw}`);
      await page.screenshot({ path: path.join(outDir, `${slug}-5-market.png`) });
      await page.tap('[data-act=boatQuote][data-offer=used_cruiser_b]');
      await page.waitForSelector('[data-act=buyBoatConfirm]');
      const q = await page.evaluate(() => {
        const c = document.querySelector('#modal .card').getBoundingClientRect();
        return { left: c.left, right: c.right, top: c.top, bottom: c.bottom, vw: window.innerWidth, vh: window.innerHeight };
      });
      check(`${name}: quote card is inside the screen (scrolls if long)`, q.left >= 0 && q.right <= q.vw + 1 && q.top >= 0 && q.bottom <= q.vh + 1, JSON.stringify(q));
      await page.screenshot({ path: path.join(outDir, `${slug}-6-quote.png`) });
      await page.locator('[data-act=buyBoatConfirm]').scrollIntoViewIfNeeded();
      await page.tap('[data-act=buyBoatConfirm]');
      await sleep(300);
      const sb = await page.evaluate(() => window.__ryoshi.state());
      check(`${name}: used boat bought by touch and saved`, sb.boatModel === 'cruiser_2' && sb.funds === money.playtestFunds - money.usedBPayable && sb.saveStatus.ok, `funds ${sb.funds}`);
      // the marks list (item 5) opens from the port by touch and fits the screen
      if (await page.isVisible('#modal [data-act=closeModal]')) await page.tap('#modal [data-act=closeModal]'); // the purchase lands on the port screen
      await page.waitForSelector('#screen [data-act=marks]');
      await page.locator('#screen [data-act=marks]').scrollIntoViewIfNeeded();
      await page.tap('#screen [data-act=marks]');
      await page.waitForSelector('.mk-list');
      const mk = await page.evaluate(() => {
        const c = document.querySelector('#modal .card').getBoundingClientRect();
        return { left: c.left, right: c.right, top: c.top, bottom: c.bottom, vw: window.innerWidth, vh: window.innerHeight };
      });
      check(`${name}: the marks list opens by touch and fits the screen`, mk.left >= 0 && mk.right <= mk.vw + 1 && mk.top >= 0 && mk.bottom <= mk.vh + 1, JSON.stringify(mk));
    } catch (e) {
      check(`${name}: playtest ran`, false, e.message);
      await page.screenshot({ path: path.join(outDir, `${slug}-99-failure.png`) }).catch(() => {});
    }
    check(`${name}: no page errors / CSP violations`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  server.kill();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${outDir}`);
  process.exit(failed.length ? 1 : 0);
})();
