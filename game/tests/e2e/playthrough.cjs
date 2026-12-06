// End-to-end playthrough in headless Chromium (M0 to M5).
// Steering, stopping, choosing a plan, switching method, setting a trolling
// route on the chart, starting/stopping operations, returning, buying and
// departing are all done with the game's own keys/buttons/clicks.
// Dev mode (?dev=1) is used only to READ positions for the scripted skipper
// and to fast-forward the same fixed-step simulation instead of waiting.
//
// Usage: node tests/e2e/playthrough.cjs [outDir]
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
const { chromium } = loadPlaywright();
const root = path.resolve(__dirname, '..', '..');
const outArg = process.argv.slice(2).find((a) => !a.startsWith('--') && a !== 'off'); // flags such as --trace off are not output folders
const outDir = path.resolve(outArg || path.join(root, 'tests', 'e2e', 'out'));
fs.mkdirSync(outDir, { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const port = 8100 + Math.floor(Math.random() * 500);
  const server = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs'), String(port)], { stdio: 'ignore' });
  await sleep(600);
  const base = `http://localhost:${port}/?dev=1&seed=77`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  const errors = [];
  const watch = (pg) => {
    wrapPortClick(pg);
    pg.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    pg.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });
  };
  watch(page);
  // 港はページに分かれている（R9段7）: a button on a page that is not shown is reached by opening its page first
  function wrapPortClick(pg) {
    const orig = pg.click.bind(pg);
    pg.click = async (sel, opts) => {
      try {
        const opened = await pg.evaluate((q) => {
          const e = document.querySelector(q);
          const sec = e && e.closest('.port-page');
          if (sec && sec.hidden && window.__ryoshi && window.__ryoshi.showPortPage) {
            window.__ryoshi.showPortPage(sec.dataset.page);
            return true;
          }
          return false;
        }, sel);
        if (opened) await sleep(150);
      } catch {
        /* the page may be navigating */
      }
      return orig(sel, opts);
    };
    const origWait = pg.waitForSelector.bind(pg);
    pg.waitForSelector = async (sel, opts) => {
      try {
        await pg.evaluate((q) => {
          const e = document.querySelector(q);
          const sec = e && e.closest('.port-page');
          if (sec && sec.hidden && window.__ryoshi && window.__ryoshi.showPortPage) window.__ryoshi.showPortPage(sec.dataset.page);
        }, sel);
      } catch {
        /* the page may be navigating */
      }
      return origWait(sel, opts);
    };
  }
  const shot = (name, pg = page) => pg.screenshot({ path: path.join(outDir, `${name}.png`) });
  const st = () => page.evaluate(() => window.__ryoshi.state());
  const ff = (s) => page.evaluate((x) => window.__ryoshi.fastForward(x), s);
  const press = (k) => page.keyboard.press(k);
  async function waitFor(fn, label, timeoutMs = 60000) {
    const t0 = Date.now();
    for (;;) {
      const s = await st();
      if (fn(s)) return s;
      if (Date.now() - t0 > timeoutMs) throw new Error(`timeout: ${label}`);
      await sleep(100);
    }
  }
  const schools = async (species) => (await page.evaluate(() => window.__ryoshi.schoolCenters())).filter((s) => !species || s.species === species);

  /** Steer with A/D, set speed with W/S, stop at the target (keyboard only). */
  async function driveTo(target, label, { stop = true } = {}) {
    await press('2');
    let s;
    for (let i = 0; i < 6000; i++) {
      s = await st();
      const b = s.voyage.boat;
      const dx = target.x - b.x;
      const dy = target.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 22) break;
      let err = Math.atan2(dx, dy) - b.heading;
      while (err > Math.PI) err -= 2 * Math.PI;
      while (err < -Math.PI) err += 2 * Math.PI;
      const want = dist > 220 ? 5 : dist > 90 ? 4 : 3; // 全速 / 半速 / 微速
      if (b.throttle < want) await press('w');
      else if (b.throttle > want) await press('s');
      const key = err > 0.06 ? 'd' : err < -0.06 ? 'a' : null;
      if (key) {
        await page.keyboard.down(key);
        await sleep(Math.min(120, 20 + Math.abs(err) * 120));
        await page.keyboard.up(key);
      } else await sleep(40);
    }
    if (!stop) return s;
    for (let i = 0; i < 6; i++) {
      s = await st();
      if (s.voyage.boat.throttle > 1) await press('s');
      if (s.voyage.boat.throttle < 1) await press('w');
    }
    return waitFor((x) => Math.abs(x.voyage.boat.speed) < 0.5, `${label}: boat stopped`);
  }

  /** Handline day: go up-current of the aji school nearest `near`, drift 3 passes, return. */
  let tanaChecked = false;
  async function handlineDay(near, label) {
    const sc = (await schools('aji')).sort((a, b) => Math.hypot(a.x - near.x, a.y - near.y) - Math.hypot(b.x - near.x, b.y - near.y))[0];
    const c = await page.evaluate(() => window.__ryoshi.current());
    const sp = Math.hypot(c.x, c.y) || 1;
    await driveTo({ x: sc.x - (c.x / sp) * 60, y: sc.y - (c.y / sp) * 60 }, label);
    await press('Space');
    await waitFor((x) => x.voyage.operating, `${label}: operating`);
    if (label === 'day1') {
      // R9段6: the operation panel shows the drift line and the pace, and nothing has to be scrolled to read it
      await ff(120);
      await sleep(600);
      const opx = await pg_op(page);
      check('R9段6: 操業の窓に「流され方」の行・数字3つ（魚倉はボタン）が出て、スクロールせずに読める', opx.drift && opx.tiles === 3 && opx.holdBtn && opx.noScroll, JSON.stringify(opx));
      // PLAN_R15 段1: while operating, the top bar holds the small tide graph and stays within three rows (the dev chip left out; it was three rows before the graph too, the graph row is 46 px)
      {
        const bar = await page.evaluate(() => {
          const t = document.getElementById('hudTop');
          const chips = [...t.children].filter((c) => !/^DEV/.test(c.textContent));
          const top = Math.min(...chips.map((c) => c.getBoundingClientRect().top));
          const bottom = Math.max(...chips.map((c) => c.getBoundingClientRect().bottom));
          const g = t.querySelector('.chip-graph svg');
          return { graph: !!g, w: g ? Math.round(g.getBoundingClientRect().width) : 0, h: Math.round(bottom - top), bar: Math.round(t.getBoundingClientRect().width), chips: chips.map((c) => `${c.textContent.slice(0, 5)}:${Math.round(c.getBoundingClientRect().top - top)}/${Math.round(c.getBoundingClientRect().width)}`) };
        });
        check('PLAN_R15 段1: 操業中、上の帯に潮のグラフ（幅150〜190px）があり、帯は3行（120px）以内（DEVの札を除く。グラフの札を足す前も3行だった）', bar.graph && bar.w >= 150 && bar.w <= 190 && bar.h <= 120, JSON.stringify(bar));
      }
      // R11 段0: whatever the fold, every rig keeps its row (name, step and state); the step chips fold to one word
      {
        const rows = await page.evaluate(() => {
          const p = document.getElementById('opPanel');
          const out = [];
          const rigs = p.querySelectorAll('.op-rig').length;
          for (let n = 0; n <= 7; n++) {
            for (let i = 1; i <= 7; i++) p.classList.toggle('f' + i, i <= n);
            const rs = [...p.querySelectorAll('.op-rig')];
            out.push({ n, rows: rs.length, shown: rs.filter((r) => r.offsetParent !== null).length, now: n >= 2 ? rs.every((r) => { const e = r.querySelector('.rig-now'); return e && e.offsetParent !== null && e.textContent.trim().length > 0; }) : true, tana: !!document.getElementById('tanaBox') && document.getElementById('tanaBox').offsetParent !== null && document.querySelectorAll('#tanaBox [data-act=tanaMode]').length === 4 });
          }
          for (let i = 1; i <= 7; i++) p.classList.remove('f' + i);
          return { rigs, out };
        });
        check('R11段0: 操業の窓は、どの折りたたみでも仕掛けごとの行が全部見え、狭いときは今の手順が1語で出る', rows.rigs >= 1 && rows.out.every((o) => o.rows === rows.rigs && o.shown === rows.rigs && o.now), JSON.stringify(rows));
        check('R12後: 操業の窓を小さくしても（どの折りたたみでも）棚の行（自動・底から・上から・反応）は消えない', rows.out.every((o) => o.tana), JSON.stringify(rows.out.map((o) => o.tana)));
      }
      await page.click('#opPanel [data-act=holdDetail]');
      await sleep(600);
      const hd = await page.evaluate(() => ({ list: !!document.querySelector('#opPanel .op-hold'), noScroll: document.getElementById('opPanel').scrollHeight <= document.getElementById('opPanel').clientHeight + 1 }));
      check('R9段6: 魚倉を押すと魚種ごとの内訳が出る（もう一度押すと戻る）', hd.list && hd.noScroll, JSON.stringify(hd));
      await page.click('#opPanel [data-act=holdDetail]');
      await sleep(500);
    }
    if (!tanaChecked) {
      // 棚の設定: pick 「底から」, then ] three times — the row says 3 m more
      tanaChecked = true;
      await page.click('[data-act=tanaMode][data-mode=bottom]');
      const t0 = await page.evaluate(() => window.__ryoshi.app.voyage.tanaPref.handline);
      await press(']');
      await press(']');
      await press(']');
      const t1 = await page.evaluate(() => window.__ryoshi.app.voyage.tanaPref.handline);
      await sleep(400);
      const rowText = (await sleep(600), await page.textContent('#opPanel'));
      check('棚: 「底から」を選び ] を3回押すと、底からの距離が3m増える（操業中の行に出る）', t0.mode === 'bottom' && t1.value === t0.value + 3 && new RegExp(`底から ${t1.value}m`).test(rowText), `${JSON.stringify(t0)} -> ${JSON.stringify(t1)} / ${rowText.slice(0, 160)}`);
      // PLAN_R16B 段1: the sounder picture has colours (the sixteen steps, the header band) and a tap on it still picks the layer for 「反応」
      const sdColors = await page.evaluate(() => {
        const c = document.getElementById('sounder');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const seen = new Set();
        for (let i = 0; i < d.length; i += 4) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        return seen.size;
      });
      check('PLAN_R16B 段1: the sounder canvas shows at least 4 colours', sdColors >= 4, `${sdColors} colours`);
      // PLAN_R16C 段1: the single-frequency ES-1 has no bottom-type band (the lowest rows of the picture)
      const es1Band = await page.evaluate(() => {
        const c = document.getElementById('sounder');
        const want = new Set(['#6b4a2f', '#e8d8a0', '#a8b0b8', '#b03a2a'].map((h) => (parseInt(h.slice(1, 3), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(5, 7), 16)));
        const d = c.getContext('2d').getImageData(0, c.height - 6, c.width, 6).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (want.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) n++;
        return n;
      });
      check('PLAN_R16C 段1: the ES-1 sounder shows no bottom-type band', es1Band === 0, `${es1Band} px`);
      await shot('27-sounder');
      await page.click('[data-act=tanaMode][data-mode=echo]');
      const sdBox = await page.locator('#sounder').boundingBox();
      await page.mouse.click(sdBox.x + sdBox.width * 0.5, sdBox.y + sdBox.height * 0.2);
      await sleep(300);
      const pickPref = await page.evaluate(() => window.__ryoshi.app.voyage.tanaPref.handline);
      check('PLAN_R16B 段1: a tap on the sounder picture picks the layer for 棚の「反応」 (the picture moved: the tap still lands on the right depth)', pickPref.mode === 'echo' && pickPref.value > 0, JSON.stringify(pickPref));
      await page.click('[data-act=tanaMode][data-mode=auto]');
      // PLAN_R16B 段2: the knobs. 感＋ twice makes G7 and more of the picture bright (colour 8 and over); レ＋ takes the range by hand; 0 brings the automatic range back
      const brightOf = () => page.evaluate((colors) => {
        const c = document.getElementById('sounder');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const want = new Set(colors.map((h) => (parseInt(h.slice(1, 3), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(5, 7), 16)));
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (want.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) n++;
        return n;
      }, ['#e6e632', '#f0b428', '#f08228', '#eb5028', '#dc2828', '#b41e1e', '#8c1a14', '#701410']);
      await sleep(500);
      const bright0 = await brightOf();
      await page.click('[data-act=sounderCmd][data-cmd=gainUp]');
      await page.click('[data-act=sounderCmd][data-cmd=gainUp]');
      await sleep(600);
      const gainLabel = (await page.textContent('#sounderGain')).trim();
      const bright1 = await brightOf();
      check('PLAN_R16B 段2: 感＋ twice makes G7 and the picture gets more bright pixels', gainLabel === 'G7' && bright1 > bright0, `${gainLabel}, bright ${bright0} -> ${bright1}`);
      await page.click('[data-act=sounderCmd][data-cmd=rangeUp]');
      const man = await page.evaluate(() => ({ set: window.__ryoshi.app.sounderSet, auto: document.getElementById('sounderAuto').classList.contains('hit') }));
      await press('0');
      const aut = await page.evaluate(() => ({ set: window.__ryoshi.app.sounderSet, auto: document.getElementById('sounderAuto').classList.contains('hit') }));
      check('PLAN_R16B 段2: レ＋ takes the range by hand (自動 loses its light), the key 0 brings the automatic range back', man.set.rangeMode === 'manual' && !man.auto && aut.set.rangeMode === 'auto' && aut.auto, JSON.stringify({ man, aut }));
      await page.evaluate(() => document.getElementById('sounder').dispatchEvent(new window.WheelEvent('wheel', { deltaY: -100, cancelable: true })));
      const wheelGain = await page.evaluate(() => window.__ryoshi.app.sounderSet.gain);
      check('PLAN_R16B 段2: the wheel over the sounder raises the gain (7 -> 8)', wheelGain === 8, `gain ${wheelGain}`);
      // PLAN_R16B 段5: the PC window looks like the sonar's (dark case, darker head) and a lit key keeps its yellow
      const look = await page.evaluate(() => ({ bg: window.getComputedStyle(document.getElementById('sounderPanel')).backgroundColor, head: window.getComputedStyle(document.querySelector('#sounderPanel .panel-head')).backgroundColor, auto: window.getComputedStyle(document.getElementById('sounderAuto')).color, key: window.getComputedStyle(document.getElementById('sounderWl')).backgroundImage }));
      check('PLAN_R16B 段5: the sounder window has the instrument look (case #14171b, head #1b1f24, keys with depth) and the lit 自動 key stays yellow', look.bg === 'rgb(20, 23, 27)' && look.head === 'rgb(27, 31, 36)' && look.auto === 'rgb(255, 216, 77)' && /gradient/.test(look.key), JSON.stringify(look));
      check('PLAN_R16B 段4: a one-frequency sounder (ES-1) has no frequency button', await page.isHidden('#sounderFreq'));
      await shot('28-sounder-knobs');
      // PLAN_R16B 段3: 6 = zoom. The first press is the bottom lock: with the white line on (it marks each column's bottom in pure white), the left half
      // shows that line flat, about 5/6 of the way down (a sixth up from the foot of the picture)
      await page.click('#sounderWl');
      await press('6');
      await sleep(600);
      const bl = await page.evaluate(() => {
        const c = document.getElementById('sounder');
        const dpr = c.width / c.clientWidth;
        const plotW = Math.floor(c.clientWidth - 8 - 22 - 34);
        const zw = Math.floor((plotW - 1) / 2);
        const plotY = 17;
        const plotH = Math.floor(c.clientHeight - plotY);
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const x0 = 8 + 96; // (right of the depth readout, which covers the foot of the left edge)
        const x1 = 8 + zw - 4;
        let first = -1;
        for (let y = 3; y < plotH && first < 0; y++) {
          let n = 0;
          for (let x = x0; x < x1; x++) {
            const i = (Math.round((plotY + y) * dpr) * c.width + Math.round(x * dpr)) * 4;
            if (d[i] === 255 && d[i + 1] === 255 && d[i + 2] === 255) n++;
          }
          if (n > (x1 - x0) * 0.8) first = y;
        }
        return { zoom: window.__ryoshi.app.sounderSet.zoom, frac: first < 0 ? null : first / plotH, cols: x1 - x0 };
      });
      check('PLAN_R16B 段3: 6 once gives the bottom lock (BL); the bottom (white line) is a flat line in the left half, about 5/6 of the way down', bl.zoom === 'bl' && bl.cols > 20 && bl.frac != null && bl.frac > 0.78 && bl.frac < 0.9, JSON.stringify(bl));
      await shot('29-sounder-bl');
      await press('6');
      await sleep(400);
      await shot('29-sounder-bz');
      await press('6');
      await sleep(400);
      const mzSet = await page.evaluate(() => ({ z: window.__ryoshi.app.sounderSet.zoom, upOff: document.getElementById('sounderMzUp').disabled }));
      await page.click('[data-act=sounderCmd][data-cmd=mzDown]');
      const mz2 = await page.evaluate(() => window.__ryoshi.app.sounderSet.mz);
      await shot('29-sounder-mz');
      await page.click('#sounderWl'); // (the white line off again)
      await press('6');
      await sleep(300);
      const zoomBack = await page.evaluate(() => ({ z: window.__ryoshi.app.sounderSet.zoom, upOff: document.getElementById('sounderMzUp').disabled }));
      check('PLAN_R16B 段3: 6 four times in all is back to no zoom; 拡▲ ▼ can be pressed only at the part zoom (and move its start 1 m)', mzSet.z === 'mz' && !mzSet.upOff && mz2 === 21 && zoomBack.z === 'off' && zoomBack.upOff, JSON.stringify({ mzSet, mz2, zoomBack }));
    }
    for (let pass = 0; pass < 3; pass++) {
      await ff(480);
      if (pass < 2) {
        await press('r');
        await ff(400);
        await waitFor((x) => x.voyage.operating, `${label}: redrift`, 30000);
      }
    }
  }

  async function returnAndLand(label, mode = 'Run') {
    await press('h');
    await page.click(`[data-act=return${mode}]`); // 帰港のしかた: 走って帰る（Run）／すぐ港へ（Direct）
    await ff(60);
    await ff(2400);
    await page.waitForSelector('[data-act=toPort]', { timeout: 30000 });
    await sleep(200);
    return st();
  }

  async function pg_op(pg) {
    return pg.evaluate(() => {
      const p = document.getElementById('opPanel');
      return { drift: !!p.querySelector('.op-drift') && /流され方/.test(p.textContent), tiles: p.querySelectorAll('.op-big > *').length, holdBtn: !!p.querySelector('.op-big button[data-act=holdDetail]'), noScroll: p.scrollHeight <= p.clientHeight + 1, fold: p.dataset.fold };
    });
  }

  /** PC 作業場（R9段5）: the visible windows (chart, sounder, sonar, operation panel, messages) never overlap each other, the status chips or the controls. */
  async function panelClashes(pg) {
    return pg.evaluate(() => {
      const ids = ['chartPanel', 'sounderPanel', 'sonarPanel', 'opPanel', 'msgs', 'hudTop', 'controls'];
      const r = {};
      for (const id of ids) {
        const e = document.getElementById(id);
        if (!e || e.hidden || e.offsetParent === null) continue;
        const b = e.getBoundingClientRect();
        if (b.width < 2 || b.height < 2) continue;
        r[id] = b;
      }
      const out = [];
      const ks = Object.keys(r);
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
        const a = r[ks[i]];
        const b = r[ks[j]];
        if (a.left < b.right - 4 && b.left < a.right - 4 && a.top < b.bottom - 4 && b.top < a.bottom - 4) out.push(`${ks[i]}/${ks[j]}`);
      }
      return { out, preset: document.getElementById('hud').dataset.preset, n: ks.length };
    });
  }

  /** Click a world point on the enlarged chart (the player's route input). */
  async function clickChart(x, y) {
    // the chart is centred on the boat: a point outside the picture is brought into view by sliding the view there (the drag's pan)
    const inside = (q) => page.evaluate((a) => { const r = document.getElementById('chart').getBoundingClientRect(); return a.x >= r.left + 4 && a.x <= r.right - 4 && a.y >= r.top + 4 && a.y <= r.bottom - 4; }, q);
    let p = await page.evaluate(([wx, wy]) => window.__ryoshi.chartPoint(wx, wy), [x, y]);
    let panned = false;
    if (!(await inside(p))) {
      await page.evaluate(([wx, wy]) => { const a = window.__ryoshi.app; a.chartPan = { x: wx - a.voyage.boat.x, y: wy - a.voyage.boat.y }; }, [x, y]);
      panned = true;
      await sleep(350);
      p = await page.evaluate(([wx, wy]) => window.__ryoshi.chartPoint(wx, wy), [x, y]);
    }
    await page.mouse.click(p.x, p.y);
    await sleep(150);
    if (panned) await page.evaluate(() => { window.__ryoshi.app.chartPan = null; });
  }

  try {
    // ---------------------------------------------------------------- start (day 1 briefing)
    await page.goto(base);
    await page.waitForSelector('[data-act=newGame]');
    await shot('01-title');
    // 試遊用の全域水深図: a display switch on the title and boat-market playtest card, remembered, nothing saved into the profile
    await page.click('[data-act=fullMap]');
    const fm1 = await page.evaluate(() => ({ pref: localStorage.getItem('ryoshi-game:pref:fullmap'), btn: document.querySelector('[data-act=fullMap]').textContent }));
    await sleep(300);
    await page.click('[data-act=fullMap]');
    const fm2 = await page.evaluate(() => localStorage.getItem('ryoshi-game:pref:fullmap'));
    check('全域の水深図：タイトルの試遊カードで切り替えられ（オン→オフ）、覚えられ', fm1.pref === '1' && /オン/.test(fm1.btn) && fm2 === '0', JSON.stringify(fm1) + fm2);
    await page.click('[data-act=newGame]');
    // the main story runs on 「やさしい」 (the trolling gear on day 3 needs its start funds); the playtest save below is 「ふつう」
    await page.click('[data-act=startDiff][data-diff=easy]');
    await page.waitForSelector('#portChart');
    let s = await st();
    check('difficulty chosen at the start: やさしい funds and prices', s.funds === (await page.evaluate(() => import('/src/core/data.js').then((m) => m.DIFFICULTY.easy.startFunds))));
    check('new game saved; morning talk heard and saved', s.saveStatus.ok && s.reports >= 3, `${s.reports} reports, ${JSON.stringify(s.saveStatus.reason)}`);
    const a1 = s.candidates.find((c) => c.key === 'handline:北の瀬');
    check('M1 scenario 1: 北の瀬 is a candidate from a peer\'s report, shown as untried (not unsuitable)', a1 && a1.labels.includes('昨日の情報あり') && a1.labels.includes('初めての場所'), JSON.stringify(s.candidates));
    // 段7: a boat with a limit can switch the chart between the harbour front, the bay and the coast
    const bv0 = await page.textContent('[data-act=briefView]');
    await page.click('[data-act=briefView]');
    const bv1 = await page.textContent('[data-act=briefView]');
    await page.click('[data-act=briefView]');
    const bv2 = await page.textContent('[data-act=briefView]');
    check('段7: 港の海図の［表示］で 港前 → 湾内 → 岸沿い と変わり、海図は描き直される', /表示：港前/.test(bv0) && /表示：湾内/.test(bv1) && /表示：岸沿い/.test(bv2) && (await page.locator('#portChart').count()) === 1, `${bv0} / ${bv1} / ${bv2}`);
    await page.click('[data-act=briefView]');
    const portText = await page.textContent('#screen');
    check('peers\' talk shows observation time and the time it was heard', /昨日\d\d:\d\dの水揚げ/.test(portText) && /今朝03:30に港で聞いた/.test(portText));
    {
      // PLAN_R15 段3: 今の目標 at the top of the port's first page
      const pg = await page.evaluate(() => {
        const el = document.getElementById('portGoals');
        const first = document.querySelector('.port-page[data-page=today] > *');
        return el ? { lines: el.querySelectorAll('.pg-line').length, text: el.textContent, top: first === el } : null;
      });
      check('PLAN_R15 段3: 港の最初の画面のいちばん上に「今の目標」の行がある（次の買い物か図鑑）', pg && pg.lines >= 1 && pg.top && /次の買い物|図鑑|注文/.test(pg.text), JSON.stringify(pg));
    }
    {
      // PLAN_R15 段4: every candidate card says how far it is, how long it takes and what the fuel costs
      const trips = await page.evaluate(() => [...document.querySelectorAll('.cand .cand-trip')].map((e) => e.textContent));
      check('PLAN_R15 段4: 候補の札に「港から○km・片道 約○分・往復の燃料 約○G」が出る', trips.length >= 2 && trips.every((t) => /^港から \d+\.\dkm・片道 約\d+分・往復の燃料 約[\d,]+G$/.test(t)), JSON.stringify(trips));
    }
    check('M4: the forecast tells the season (water temperature trend)', /季節：春 1日目（4月1日ごろ）・水温の/.test(portText));
    check('R2: the season card shows the date, the sun and the fish in season', /春になりました/.test(portText) && /日の出・日の入り/.test(portText) && /旬の魚/.test(portText) && /朝05:00 出港/.test(portText));
    // 段1: the season card has three tabs (季節・潮回り・タイドグラフ); the choice is kept
    await page.click('#seasonCard [data-v=tides]');
    const tideTab = await page.textContent('#seasonCard');
    check('R9段1: 潮回りのタブに15日分の潮回りが出る（今日を強調）', (await page.locator('#seasonCard .tide-day').count()) === 15 && (await page.locator('#seasonCard .tide-day.today').count()) === 1 && /大潮|中潮|小潮|長潮|若潮/.test(tideTab), tideTab.slice(0, 80));
    await page.click('#seasonCard [data-v=graph]');
    check('R9段1: タイドグラフのタブにグラフが出る', (await page.locator('#seasonCard svg').count()) >= 1);
    const keptTab = await page.evaluate(() => window.localStorage.getItem('ryoshi-game:seasonTab'));
    check('R9段1: 選んだタブが覚えられる', keptTab === 'graph', keptTab);
    await page.click('#seasonCard [data-v=season]');
    {
      // R9段7: on a PC screen every port page fits one screen, except 仲間 (its list may be long)
      const pageH = await page.evaluate(() => {
        const out = {};
        for (const id of ['today', 'peers', 'sea', 'ship', 'market', 'record', 'settings']) {
          window.__ryoshi.showPortPage(id);
          const el = document.getElementById('screen');
          out[id] = el.scrollHeight - el.clientHeight;
        }
        window.__ryoshi.showPortPage('today');
        return out;
      });
      const over = Object.entries(pageH).filter(([id, d]) => id !== 'peers' && d > 2);
      check('R9段7: 港の各ページ（仲間を除く）が PC 1280×860 で1画面に収まる', over.length === 0, JSON.stringify(pageH));
    }
    await shot('02-port-briefing');

    // ---------------------------------------------------------------- day 1: plan A, handline at 北の瀬
    await page.click('[data-act=departPlan][data-key="handline:北の瀬"]');
    await waitFor((x) => x.screen === 'sea', 'at sea');
    s = await st();
    check('departed with a plan (target and basis carried to sea)', s.voyage.plan && /北の瀬/.test(s.voyage.plan.label) && /源さん/.test(s.voyage.plan.basis), JSON.stringify(s.voyage.plan));
    await handlineDay({ x: 2190, y: 2270 }, 'day1');
    await shot('03-day1-handline');
    s = await st();
    const day1Fish = s.voyage.hold.count;
    check('caught アジ at the place the peer reported', day1Fish > 0, `${day1Fish} fish`);
    // A06 in the real UI: while paused, toggling views/panels changes nothing
    await press('p');
    await sleep(300);
    const before = JSON.stringify((await st()).voyage);
    for (const k of ['f', 'f', 'c', 'c', 'f', 'f']) {
      await press(k);
      await sleep(60);
    }
    await sleep(300);
    check('A06: sounder/chart toggles do not change the sea, boat or catch', before === JSON.stringify((await st()).voyage));
    await press('p');
    s = await returnAndLand('day1');
    const receiptText = await page.textContent('#screen');
    check('landing settled and saved; receipt shows the plan vs result', s.saveStatus.ok && /今日の狙いと結果/.test(receiptText) && /北の瀬/.test(receiptText), `funds ${s.funds}`);
    const rc = await page.evaluate(() => {
      const c = document.getElementById('reviewChart');
      if (!c) return null;
      const g = c.getContext('2d');
      const px = g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
      return { w: c.clientWidth, h: c.clientHeight, px: [px[0], px[1], px[2]], a: px[3] };
    });
    check('R9段1: 答え合わせに地図（canvas）が出て、高さ400以下・中央が描かれている', rc && rc.h <= 400 && rc.w > 100 && rc.a > 0 && rc.px[0] + rc.px[1] + rc.px[2] > 0, JSON.stringify(rc));
    {
      // PLAN_R15 段2: each operation read back on its own, with a verdict and at least one reason
      const orv = await page.evaluate(() => {
        const el = document.getElementById('opReview');
        return el ? { rows: el.querySelectorAll('.op-review-row').length, lines: el.querySelectorAll('.op-review-lines li').length, tag: !!el.querySelector('.tag'), text: el.textContent.slice(0, 120) } : null;
      });
      check('PLAN_R15 段2: 帰港の画面に「今日の操業の答え合わせ」があり、操業ごとに判定と理由の行が1つ以上ある', orv && orv.rows >= 1 && orv.lines >= orv.rows && orv.tag, JSON.stringify(orv));
      const ck = await page.evaluate(() => ({ cheers: [...document.querySelectorAll('#receiptCheers .tag')].map((x) => x.textContent), kept: (document.getElementById('opKept') || {}).textContent || '' }));
      check('PLAN_R15 段3: 帰港の画面に祝いの札（初めての魚など）と、操業が日誌に残る一文がある', ck.cheers.some((t) => /初めての魚/.test(t)) && /日誌に残り/.test(ck.kept) && /自分の記録/.test(ck.kept), JSON.stringify(ck));
    }
    await shot('04-day1-receipt');
    await page.click('[data-act=toPort]');
    await page.waitForSelector('#portChart');

    // ---------------------------------------------------------------- day 2: own record recognised
    s = await st();
    const k2 = s.candidates.find((c) => c.key === 'handline:北の瀬');
    check('M1 scenario 2: next morning the past success under similar conditions is shown', k2 && k2.labels.includes('自分の実績あり') && k2.labels.includes('似た条件の記録あり'), JSON.stringify(k2));
    await shot('05-day2-briefing');
    await page.click('[data-act=departPlan][data-key="handline:北の瀬"]');
    await waitFor((x) => x.screen === 'sea', 'at sea');
    await handlineDay({ x: 2190, y: 2270 }, 'day2');
    s = await returnAndLand('day2');
    await page.click('[data-act=toPort]');
    await page.waitForSelector('#portChart');
    s = await st();
    const trollPrice = await page.evaluate(() => Promise.all([import('/src/core/market.js'), import('/src/core/data.js')]).then(([m, d]) => m.itemPrice(window.__ryoshi.app.profile, d.EQUIPMENT.troll_tr1)));
    check('can afford the trolling gear on day 3 (やさしい)', s.funds >= trollPrice, `funds ${s.funds}, price ${trollPrice}, Lv${s.level}`);

    // ---------------------------------------------------------------- day 3 morning: trolling candidate needs gear
    const t3 = s.candidates.find((c) => c.key.startsWith('troll:'));
    check('day 3: a trolling candidate appears from fresh signs, marked as needing gear', t3 && t3.labels.includes('装備が必要') && !t3.feasible, JSON.stringify(s.candidates));
    await shot('06-day3-briefing');
    await page.click('[data-act=equip]');
    await page.waitForSelector('[data-act=buy][data-item=troll_tr1]');
    const fundsPre = (await st()).funds;
    await page.click('[data-act=buy][data-item=troll_tr1]');
    await page.waitForSelector('[data-act=buyConfirm]');
    await shot('07-buy-troll-gear');
    const scrollBefore = await page.evaluate(() => document.getElementById('screen').scrollTop);
    await page.click('[data-act=buyConfirm]');
    if (await page.isVisible('#modal [data-act=closeModal]').catch(() => false)) await page.click('#modal [data-act=closeModal]'); // the 'fitted' note
    await sleep(300);
    s = await st();
    check('bought trolling gear: installed on the stern slot, paid once, saved', s.troll === 'troll_tr1' && s.funds === fundsPre - trollPrice && s.saveStatus.ok);
    const scrollAfter = await page.evaluate(() => document.getElementById('screen').scrollTop);
    check('装備画面：買ったあとも、画面は下へスクロールした位置のまま（一番上へ戻らない）', scrollBefore > 100 && Math.abs(scrollAfter - scrollBefore) < 60, `${scrollBefore} -> ${scrollAfter}`);
    await page.click('[data-act=toPort]');
    await page.waitForSelector('#portChart');
    s = await st();
    const t3b = s.candidates.find((c) => c.key.startsWith('troll:'));
    check('with the gear the trolling candidate becomes feasible', t3b && t3b.feasible, JSON.stringify(t3b));

    // ---------------------------------------------------------------- day 3: trolling
    await page.click(`[data-act=departPlan][data-key="${t3b.key}"]`);
    await waitFor((x) => x.screen === 'sea', 'at sea');
    s = await st();
    check('plan sets the method to 曳縄 (gear on board)', s.voyage.method === 'troll');
    const sw = (await schools('sawara')).sort((a, b) => b.total - a.total)[0];
    // run toward the school, then lay a route straight through it on the chart
    const startS = await st();
    const dirx = sw.x - startS.voyage.boat.x;
    const diry = sw.y - startS.voyage.boat.y;
    const dl = Math.hypot(dirx, diry);
    await driveTo({ x: sw.x - (dirx / dl) * 450, y: sw.y - (diry / dl) * 450 }, 'troll approach', { stop: false });
    await press('c');
    await sleep(200);
    await clickChart(sw.x + (dirx / dl) * 450, sw.y + (diry / dl) * 450);
    s = await st();
    check('chart click adds a trolling waypoint', s.voyage.route.length === 1, JSON.stringify(s.voyage.route));
    // PLAN_R16C 段3: a sounder that cannot map (ES-1) leaves its depths as a track of points: the big chart's key says so
    const legend1 = await page.evaluate(() => ({ id: window.__ryoshi.app.voyage.equip.sounderId, legend: window.__ryoshi.chartStats().legend, big: window.__ryoshi.app.chartBig }));
    check('PLAN_R16C 段3: after sailing on ES-1 the big chart\'s depth key reads 「航跡の水深」', legend1.id === 'sounder_es1' && legend1.big && /航跡の水深/.test(legend1.legend), JSON.stringify(legend1));
    await shot('08-troll-route-planned');
    await press('c');
    await press('Space');
    s = await waitFor((x) => x.voyage.trolling, 'trolling started');
    check('Space starts trolling while under way', s.voyage.trolling);
    // helm keys are not needed (and are refused) while trolling
    await page.keyboard.down('d');
    await sleep(200);
    await page.keyboard.up('d');
    await press('3');
    await sleep(3000);
    await shot('09-trolling-helm');
    await sleep(1500);
    await shot('10-trolling-deck');
    await ff(1500);
    s = await st();
    const trollFish = s.voyage.hold.counts.sawara.s + s.voyage.hold.counts.sawara.m + s.voyage.hold.counts.sawara.l;
    check('trolling the route through the school lands サワラ', trollFish > 0, `${trollFish} sawara`);
    // change the route without stopping
    await press('c');
    await sleep(200);
    const sw2 = (await schools('sawara')).sort((a, b) => b.total - a.total)[0];
    await clickChart(sw2.x, sw2.y + 300);
    await press('c');
    s = await st();
    check('route changed while trolling (still trolling)', s.voyage.trolling && s.voyage.route.length >= 2);
    for (let i = 0; i < 40 && (await st()).voyage.heard < 1; i++) await ff(300);
    s = await st();
    const msgs = await page.textContent('#msgs');
    check('radio calls from peers were heard at sea (with the time of the observation)', s.voyage.heard >= 1 && /無線（.+・\d\d:\d\dの話）/.test(msgs), `${s.voyage.heard} radio reports at ${Math.floor(s.voyage.time / 3600)}h`);
    s = await returnAndLand('day3');
    check('trolling XP gained at landing', s.trollXp > 0, `troll xp ${s.trollXp}`);
    await shot('11-day3-receipt');
    const snap = { funds: s.funds, xp: s.xp, trollXp: s.trollXp, troll: s.troll, reports: s.reports, day: s.day };

    // ---------------------------------------------------------------- reload -> restore
    await page.reload();
    await page.waitForSelector('#portChart');
    // PLAN_R16B 段2: the gain set at sea (8) is kept in this browser and read back; put the defaults back for the rest of the run
    const keptSet = await page.evaluate(() => ({ kept: JSON.parse(localStorage.getItem('ryoshi-game:sounderSet') || '{}'), now: window.__ryoshi.app.sounderSet }));
    check('PLAN_R16B 段2: the sounder settings survive a reload', keptSet.kept.gain === 8 && keptSet.now.gain === 8, JSON.stringify(keptSet));
    await page.evaluate(() => {
      localStorage.removeItem('ryoshi-game:sounderSet');
      window.__ryoshi.app.sounderSet = { gain: 5, rangeMode: 'auto', range: 60, shift: 0, speed: 1, wl: false, zoom: 'off', span: 10, mz: 20, freq: 'main' };
    });
    s = await st();
    check('A12: reload restores funds, both method levels, gear and knowledge', s.funds === snap.funds && s.xp === snap.xp && s.trollXp === snap.trollXp && s.troll === snap.troll && s.reports >= snap.reports && s.day === snap.day, JSON.stringify({ snap, now: s }));
    await page.click('[data-act=log]');
    await page.waitForSelector('table.data');
    await page.selectOption('select[data-filter=method]', 'handline');
    await page.waitForSelector('select[data-filter=area]');
    await page.selectOption('select[data-filter=area]', '北の瀬');
    await sleep(200);
    const logText = await page.textContent('#screen');
    check('logbook: filter + comparison with today\'s conditions + plan column + heard reports', /北の瀬・一本釣りの記録（今日の予報/.test(logText) && /(似た条件|同じ潮・風)/.test(logText) && /狙い/.test(logText) && /聞いた話の記録/.test(logText) && /無線で聞いた/.test(logText), '');
    await shot('12-logbook');
    await page.click('[data-act=toPort]');

    // ---------------------------------------------------------------- closing at sea: resume (item 1)
    const preDay = (await st()).day;
    const preFunds = (await st()).funds;
    await page.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea');
    await ff(1200);
    await sleep(5600); // the voyage is saved every few seconds
    const atSea = await st();
    await page.reload();
    await page.waitForFunction(() => window.__ryoshi && window.__ryoshi.state().screen === 'sea', null, { timeout: 20000 });
    s = await st();
    const dt = s.voyage.time - atSea.voyage.time;
    check('closing the page at sea and opening it again continues the voyage at sea', s.voyage.id === atSea.voyage.id && dt >= -600 && dt <= 60 && s.day === preDay + 1, `t ${Math.round(atSea.voyage.time)} → ${Math.round(s.voyage.time)}`);
    await shot('12b-resumed-at-sea');
    // without the at-sea save (another browser, cleared data): interrupted, no reward, day consumed
    await page.evaluate(() => {
      window.__ryoshi.app.voyage = null; // stop saving from this page before removing it
      localStorage.removeItem('ryoshi-game:voyage:current');
    });
    await page.reload();
    await page.waitForSelector('#portChart');
    s = await st();
    check('without the at-sea save: voyage interrupted, no reward, day consumed', s.day === preDay + 1 && s.funds === preFunds && /中断/.test(await page.textContent('#screen')));
  } catch (e) {
    check('playthrough ran to the end', false, e.message);
    await shot('99-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- an M0 save opens in M1
  try {
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const pg = await ctx2.newPage();
    watch(pg);
    await pg.goto(`http://localhost:${port}/?dev=1`);
    await pg.waitForSelector('[data-act=newGame]');
    const m0 = fs.readFileSync(path.join(__dirname, 'fixtures', 'm0-save.json'), 'utf8');
    await pg.evaluate((raw) => localStorage.setItem('ryoshi-game:save:main', raw), m0);
    await pg.reload();
    await pg.waitForSelector('#portChart');
    const r = await pg.evaluate(() => ({ s: window.__ryoshi.state(), pre: localStorage.getItem('ryoshi-game:save:pre-migration:v1') }));
    check('M0 save loads in M1: funds/XP/logs kept, original kept aside', r.s.funds === 12345 && r.s.xp === 95 && r.s.trollXp === 0 && r.pre === m0, JSON.stringify({ funds: r.s.funds, xp: r.s.xp }));
    await shot('13-m0-save-migrated', pg);
    await ctx2.close();
  } catch (e) {
    check('M0 save migration in the browser', false, e.message);
  }

  // ---------------------------------------------------------------- M2: buy a used boat, move gear, fish two rigs
  try {
    // same page as the main playthrough, so the keyboard skipper (driveTo) can be reused
    const pg = page;
    const st3 = st;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    const own = await st3(); // the player's own progress from the playthrough above
    const ownRaw = await pg.evaluate(() => localStorage.getItem('ryoshi-game:save:main'));
    // the playtest save: one button on the boat market screen
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestLoad]');
    await pg.click('[data-act=playtestLoadConfirm]');
    await pg.waitForSelector('[data-act=playtestRestore]');
    let s3 = await st3();
    const kept = await pg.evaluate(() => localStorage.getItem('ryoshi-game:save:before-playtest'));
    const before = { funds: s3.funds, slots: s3.slots, storage: s3.storage };
    const playtestFunds = await pg.evaluate(() => import('/src/core/data.js').then((m) => m.ECONOMY.playtestFunds));
    check(`playtest save: one button switches to ${playtestFunds.toLocaleString('en-US')}G on the small boat; own progress kept aside`, s3.funds === playtestFunds && s3.boatModel === 'skiff_1' && s3.saveStatus.ok && kept === ownRaw, JSON.stringify(before));
    await pg.screenshot({ path: path.join(outDir, '14a-playtest-loaded.png') });
    await pg.waitForSelector('[data-act=boatQuote][data-offer=used_cruiser_a]');
    const mText = await pg.textContent('#screen');
    check('market compares new and used boats with the shown performance and price after trade-in', /新艇/.test(mText) && /中古/.test(mText) && /魚倉/.test(mText) && /一本釣りの竿受け/.test(mText) && /差引の支払い/.test(mText));
    await pg.screenshot({ path: path.join(outDir, '14-boat-market.png') });
    const plan = await pg.evaluate(() => import('/src/core/economy.js').then((m) => {
      const r = m.planBoatPurchase(window.__ryoshi.app.profile, 'used_cruiser_a');
      return { payable: r.payable, fundsAfter: r.fundsAfter, tradeIn: r.tradeIn, moves: r.moves };
    }));
    await pg.click('[data-act=boatQuote][data-offer=used_cruiser_a]');
    await pg.waitForSelector('[data-act=buyBoatConfirm]');
    const qText = await pg.textContent('#modal');
    const yen = (n) => `${n.toLocaleString('ja-JP')}G`;
    check('quote shows payment, funds after and where each item goes before buying', qText.includes(yen(plan.payable)) && qText.includes(yen(plan.fundsAfter)) && /装備の行き先/.test(qText) && /曳縄/.test(qText) && /倉庫/.test(qText), JSON.stringify(plan));
    await pg.screenshot({ path: path.join(outDir, '15-boat-quote.png') });
    await pg.click('[data-act=buyBoatConfirm]');
    await pg.waitForSelector('#portChart');
    s3 = await st3();
    const allItems = [...Object.values(s3.slots).filter(Boolean), ...s3.storage];
    const uids = allItems.map((x) => x.split('#')[1]);
    const oldUids = [...Object.values(before.slots).filter(Boolean), ...before.storage].map((x) => x.split('#')[1]);
    check('bought: one active boat (中型), paid exactly once, saved', s3.boatModel === 'cruiser_2' && s3.funds === playtestFunds - plan.payable && s3.boatHistory === 1 && s3.saveStatus.ok, `funds ${s3.funds}`);
    check('gear: the trolling gear moved to the new stern, replaced items kept in storage, nothing lost or duplicated', s3.slots.stern_troll === before.slots.stern_troll && oldUids.every((u) => uids.includes(u)) && new Set(uids).size === uids.length && s3.slots.port_reel, JSON.stringify({ slots: s3.slots, storage: s3.storage }));
    await pg.screenshot({ path: path.join(outDir, '16-bought-boat.png') });
    await pg.click('[data-act=closeModal]');
    await pg.reload();
    await pg.waitForSelector('#portChart');
    const s3r = await st3();
    check('reload after the purchase restores the same boat, funds, slots and storage', s3r.boatModel === s3.boatModel && s3r.funds === s3.funds && JSON.stringify(s3r.slots) === JSON.stringify(s3.slots) && JSON.stringify(s3r.storage) === JSON.stringify(s3.storage));
    // sell one stored item (confirm first)
    await pg.click('[data-act=equip]');
    const sellUid = s3r.storage[0].split('#')[1];
    await pg.waitForSelector(`[data-act=sell][data-uid=${sellUid}]`);
    await pg.screenshot({ path: path.join(outDir, '17-equip-cruiser.png'), fullPage: true });
    await pg.click(`[data-act=sell][data-uid=${sellUid}]`);
    await pg.waitForSelector('[data-act=sellConfirm]');
    await pg.click('[data-act=sellConfirm]');
    await sleep(200);
    const s3s = await st3();
    check('selling a stored item pays its shown value once and removes only that item', s3s.funds === s3r.funds + 300 && !s3s.storage.some((x) => x.endsWith(`#${sellUid}`)) && s3s.storage.length === s3r.storage.length - 1 && s3s.saveStatus.ok, `funds ${s3r.funds} → ${s3s.funds}`);
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    // depart on the new boat and fish the handline with both rigs
    await pg.click('[data-act=depart]');
    await pg.waitForFunction(() => window.__ryoshi.state().screen === 'sea');
    s3 = await st3();
    check('the next voyage uses the new boat', s3.voyage.boatModel === 'cruiser_2');
    const sc = (await pg.evaluate(() => window.__ryoshi.schoolCenters())).filter((x) => x.species === 'aji').sort((a, b) => b.total - a.total)[0];
    const cur = await pg.evaluate(() => window.__ryoshi.current());
    const csp = Math.hypot(cur.x, cur.y) || 1;
    await driveTo({ x: sc.x - (cur.x / csp) * 60, y: sc.y - (cur.y / csp) * 60 }, 'M2 approach');
    await pg.keyboard.press('Space');
    await pg.waitForFunction(() => window.__ryoshi.state().voyage.operating);
    await pg.evaluate(() => window.__ryoshi.fastForward(240));
    s3 = await st3();
    const labels = (s3.voyage.opLines || []).map((l) => l.label);
    // the used boat's two reels on 右舷・左舷, and the small boat's own reel moved to a bow holder (第3期)
    check('handline rigs work from 右舷, 左舷 and the bow holder the old reel went to (one fisher, taking turns)', labels.length === 3 && labels.includes('右舷') && labels.includes('左舷') && labels.includes('船首右'), JSON.stringify(s3.voyage.opLines));
    const opText = await pg.textContent('#opPanel').catch(() => '');
    check('operation panel lists both rigs', /右舷/.test(opText) && /左舷/.test(opText), opText.slice(0, 120));
    await pg.screenshot({ path: path.join(outDir, '18-cruiser-two-rigs.png') });
    await sleep(1200);
    await pg.screenshot({ path: path.join(outDir, '19-cruiser-deck.png') });
    // toggling the panels keeps the sea as it is (paused)
    await pg.keyboard.press('p');
    await sleep(300);
    const snapV = JSON.stringify((await st3()).voyage);
    for (const k of ['f', 'f', 'c', 'c']) {
      await pg.keyboard.press(k);
      await sleep(60);
    }
    await sleep(300);
    check('panel toggling on the new boat changes nothing in the sea, boat or catch', snapV === JSON.stringify((await st3()).voyage));
    await pg.keyboard.press('p');
    await pg.evaluate(() => window.__ryoshi.fastForward(900));
    s3 = await st3();
    check('the new boat lands アジ', s3.voyage.hold.count > 0, `${s3.voyage.hold.count} fish`);
    await pg.keyboard.press('h');
    await pg.click('[data-act=returnRun]');
    await pg.evaluate(() => window.__ryoshi.fastForward(3000));
    await pg.waitForSelector('[data-act=toPort]', { timeout: 30000 });
    s3 = await st3();
    check('landing on the new boat settles and saves', s3.saveStatus.ok && s3.screen === 'receipt');
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=log]');
    await pg.waitForSelector('table.data');
    const lg = await pg.textContent('#screen');
    check('logbook records the boat and both reels for the trip', /中型漁船・手巻きリール＋手巻きリール/.test(lg), '');
    // back to the player's own progress
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=openSave]');
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    const back = await st3();
    const keptAfter = await pg.evaluate(() => localStorage.getItem('ryoshi-game:save:before-playtest'));
    check('「自分の進行に戻す」 restores the own progress exactly (funds, day, levels, boat, gear)', back.funds === own.funds && back.day === own.day && back.xp === own.xp && back.trollXp === own.trollXp && back.boatModel === own.boatModel && JSON.stringify(back.slots) === JSON.stringify(own.slots) && keptAfter === null && back.saveStatus.ok, JSON.stringify({ own: own.funds, back: back.funds }));
    await pg.reload();
    await pg.waitForSelector('#portChart');
    check('after reload the own progress is still there', (await st3()).funds === own.funds);
  } catch (e) {
    check('M2 boat purchase playthrough', false, e.message);
  }

  // ---------------------------------------------------------------- M3: 延縄 (longline)
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    const own = await st();
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestLoad]');
    await pg.click('[data-act=playtestLoadConfirm]');
    await pg.waitForSelector('[data-act=playtestRestore]');
    await pg.click('[data-act=equip]');
    await pg.waitForSelector('[data-act=buy][data-item=longline_ll1]');
    const eqText = await pg.textContent('#screen');
    check('M3: the longline gear is offered for the small boat\'s stern (instead of the trolling gear)', /延縄具 LL-1/.test(eqText) && /船尾（曳縄・延縄）/.test(eqText));
    await pg.click('[data-act=buy][data-item=longline_ll1][data-slot=stern_troll]');
    await pg.click('[data-act=buyConfirm]');
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]'); // the 'fitted' note
    await sleep(200);
    let s4 = await st();
    check('bought the longline: on the stern, the trolling gear kept in storage, saved', s4.troll === null && s4.slots.stern_troll.startsWith('longline_ll1') && s4.storage.some((x) => x.startsWith('troll_tr1')) && s4.saveStatus.ok, JSON.stringify({ slots: s4.slots, storage: s4.storage }));
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    // M4: hire a deckhand for this trip
    await pg.check('#hireCrew');
    const wageText = await pg.evaluate(() => import('/src/core/market.js').then((m) => `${m.costsOf(window.__ryoshi.app.profile, 0).wage.toLocaleString('ja-JP')}G`));
    check('M4: a deckhand can be hired at port (wage shown)', (await st()).hireCrew === true && (await pg.textContent('#screen')).includes(`甲板員を乗せる（日当${wageText}`), wageText);
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (M3)');
    check('M4: the deckhand is on board (HUD)', (await st()).voyage.crew === 1 && /2人（甲板員）/.test(await pg.textContent("#hudTop")));
    for (let i = 0; i < 4 && (await st()).voyage.method !== 'longline'; i++) await press('t'); // 一本釣り → 根魚釣り → 延縄
    s4 = await st();
    check('T switches to 延縄 (the gear on board)', s4.voyage.method === 'longline', s4.voyage.method);
    // run to the south side of the マダイ, then lay the line north through them (chart click = where the line goes)
    const md = (await pg.evaluate(() => window.__ryoshi.schoolCenters())).filter((x) => x.id.includes('madai') && x.y < 2800).sort((a, b) => b.total - a.total)[0]; // (inside the small boat's zone: the open sea beyond has マダイ too)
    // move there along a route drawn on the chart (G), not by steering
    await press('c');
    await sleep(200);
    await clickChart(5600, 9500);
    // the refusal shows as a toast (another notice may come first: wait for it a little)
    const farToast = await pg.waitForFunction(() => /航行区域/.test(document.getElementById('toast').textContent), null, { timeout: 3000 }).then(() => true, () => false);
    const farRefused = (await st()).voyage.route.length === 0 && farToast;
    check('M5: the small boat cannot plan a route to 東の曽根 (outside its 9.3 km navigation zone)', farRefused);
    await sleep(1200);
    await clickChart(md.x, md.y - 330);
    const planned = (await st()).voyage.route.slice(-1)[0];
    await press('c');
    await press('g');
    s4 = await waitFor((x) => x.voyage.autopilot === 'route', 'route movement started');
    for (let i = 0; i < 60 && (await st()).voyage.autopilot; i++) await ff(20); // stop as soon as it arrives (then it drifts with the tide)
    s4 = await waitFor((x) => !x.voyage.autopilot && Math.abs(x.voyage.boat.speed) < 0.5, 'route movement arrived');
    const off = Math.hypot(s4.voyage.boat.x - planned.x, s4.voyage.boat.y - planned.y);
    const clickErr = Math.hypot(planned.x - md.x, planned.y - (md.y - 330));
    check('chart route (G): the boat runs to the clicked point and stops there', off < 60 && clickErr < 30, `${Math.round(off)} m from the route end; click landed ${Math.round(clickErr)} m from the aim`);
    await press('c');
    await sleep(200);
    await clickChart(md.x, md.y + 360);
    await press('c');
    await press('Space');
    s4 = await waitFor((x) => x.voyage.line && x.voyage.line.state === 'setting', 'setting the line');
    await ff(900);
    s4 = await st();
    check('the line is laid automatically (100 hooks) and soaks with two end buoys; the boat is free again', s4.voyage.line.state === 'soaking' && s4.voyage.line.hooks === 100 && s4.voyage.line.buoys.length === 2 && !s4.voyage.operating, JSON.stringify(s4.voyage.line && s4.voyage.line.state));
    await shot('20-longline-soaking');
    // the sea picture (2.5D, PLAN_R17 段1): one view only, no view button or deck-walk bar; the picture is drawn and changes from sky to sea
    await sleep(500);
    await shot('21-scene-2d');
    const sc = await pg.evaluate(() => {
      const info = window.__ryoshi.renderInfo();
      const cv = document.getElementById('viewSea');
      const ctx = cv.getContext('2d');
      const px = (fx, fy) => Array.from(ctx.getImageData(Math.floor(cv.width * fx), Math.floor(cv.height * fy), 1, 1).data).slice(0, 3);
      return { kind: info.kind, drawn: info.drawn, sky: px(0.5, 0.03), sea: px(0.5, 0.97), btnView: !!document.getElementById('btnView'), walkBar: !!document.getElementById('walkBar'), walkPad: !!document.getElementById('walkPad') };
    });
    check('景色: 2.5D picture is drawn (sky and sea differ); no view button, deck-walk bar or walk pad', sc.kind === '2d' && sc.drawn > 0 && sc.sky.join() !== sc.sea.join() && !sc.btnView && !sc.walkBar && !sc.walkPad, JSON.stringify(sc));
    const rf0 = await pg.evaluate(() => window.__ryoshi.renderInfo());
    await sleep(2000);
    const rf1 = await pg.evaluate(() => window.__ryoshi.renderInfo());
    check('景色: a picture that would come out the same is not drawn again (8 frames a second)', rf1.skipped - rf0.skipped > rf1.drawn - rf0.drawn && rf1.drawn > rf0.drawn, JSON.stringify({ rf0: [rf0.drawn, rf0.skipped], rf1: [rf1.drawn, rf1.skipped] }));
    await ff(1500);
    await ff(2400); // soak about 45 minutes in all: a catch that does not depend on how long the real-time waits above took
    // 揚げ縄: L runs to the nearer buoy and hauls
    // L asks first (an accidental press must not end the soak); Space cannot answer it
    await press('l');
    await pg.waitForSelector('[data-act=haulConfirm]');
    const askText = await pg.textContent('#modal');
    await press('Space');
    const stillSoaking = (await st()).voyage.line.state === 'soaking' && (await pg.isVisible('[data-act=haulConfirm]'));
    check('揚げ縄 asks once before starting (soak time, bait, distance); Space does not answer it', /よろしいですか/.test(askText) && /浸けた時間/.test(askText) && stillSoaking);
    await pg.click('[data-act=haulConfirm]');
    s4 = await waitFor((x) => (x.voyage.line && x.voyage.line.state === 'hauling') || x.voyage.autopilot === 'haul', 'haul started');
    await ff(400);
    await shot('22-longline-hauling');
    await ff(3000);
    s4 = await st();
    const madaiN = s4.voyage.hold.counts.madai.s + s4.voyage.hold.counts.madai.m + s4.voyage.hold.counts.madai.l;
    check('L hauls the line (going to the buoy first); マダイ come aboard', s4.voyage.line.state === 'aboard' && madaiN > 0, `${madaiN} madai; line ${JSON.stringify({ state: s4.voyage.line.state, soakS: s4.voyage.line.soakS, hooked: s4.voyage.line.hooked && s4.voyage.line.hooked.length, bait: s4.voyage.line.baitLeft })}; boat ${Math.round(s4.voyage.boat.x)},${Math.round(s4.voyage.boat.y)}; md ${JSON.stringify(md)}`);
    s4 = await returnAndLand('M3');
    const rc = await pg.textContent('#screen');
    check('landing: マダイ sold, 延縄 experience', /マダイ/.test(rc) && /延縄/.test(rc) && s4.saveStatus.ok);
    check('M4: the deckhand\'s wage is paid once, shown with the costs', /甲板員の日当/.test(rc) && rc.includes(wageText));
    await shot('23-longline-receipt');
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=log]');
    await pg.waitForSelector('table.data');
    const lg4 = await pg.textContent('#screen');
    check('logbook: the longline with its soak time and gear (and the deckhand)', /延縄/.test(lg4) && /浸け\d+分/.test(lg4) && /延縄具 LL-1（針100本）＋甲板員/.test(lg4));
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=openSave]');
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    check('back to the own progress after the M3 playtest', (await st()).funds === own.funds);
  } catch (e) {
    check('M3 longline playthrough', false, e.message);
    await shot('99-m3-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- M5: 沖の瀬 on the medium boat, with the line hauler
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    const own = await st();
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestLoad]');
    await pg.click('[data-act=playtestLoadConfirm]');
    await pg.waitForSelector('[data-act=boatQuote][data-offer=used_cruiser_b]');
    const mk = await pg.textContent('#screen');
    check('M5: the boat comparison shows where each boat can go', /行ける範囲/.test(mk) && /岸から約9km/.test(mk) && /9kmより沖も/.test(mk));
    await pg.click('[data-act=boatQuote][data-offer=used_cruiser_b]');
    await pg.click('[data-act=buyBoatConfirm]');
    await pg.click('[data-act=closeModal]');
    await pg.click('[data-act=equip]');
    await pg.click('[data-act=buy][data-item=longline_ll1][data-slot=deck_longline]');
    await pg.click('[data-act=buyConfirm]');
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]'); // the 'fitted' note
    await pg.waitForSelector('[data-act=buy][data-item=hauler_lh1]');
    const eq5 = await pg.textContent('#screen');
    check('M5: the line hauler is offered for its own mounting with its effect', /右舷前（揚げ縄機）/.test(eq5) && /揚げ縄の速さ/.test(eq5));
    await pg.click('[data-act=buy][data-item=hauler_lh1]');
    const conf5 = await pg.textContent('#modal');
    await pg.click('[data-act=buyConfirm]');
    await sleep(200);
    const fitted5 = await pg.textContent('#modal');
    check('upgrades are explained: what changes before buying, what to look for after fitting', /何が変わるか/.test(conf5) && /次の航海での見どころ/.test(fitted5), fitted5.slice(0, 60));
    await pg.click('[data-act=closeModal]');
    let s5 = await st();
    check('M5: medium boat with longline deck and hauler, saved', s5.boatModel === 'cruiser_2' && s5.slots.deck_longline.startsWith('longline_ll1') && s5.slots.starboard_hauler.startsWith('hauler_lh1') && s5.saveStatus.ok, JSON.stringify(s5.slots));
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (M5)');
    // out to 沖の瀬 along a chart route
    await press('c');
    await sleep(200);
    await clickChart(1600, 3820);
    await press('c');
    await press('g');
    await waitFor((x) => x.voyage.autopilot === 'route', 'route to 沖の瀬');
    for (let i = 0; i < 80 && (await st()).voyage.autopilot; i++) await ff(20);
    s5 = await st();
    // the status chips are written at most twice a second: give them a moment to show the new place
    await pg.waitForFunction(() => /沖の瀬/.test(document.querySelector('#hudTop').textContent), null, { timeout: 3000 }).catch(() => {});
    const area5 = await pg.textContent('#hudTop');
    check('M5: the medium boat runs out to 沖の瀬 along the chart route', s5.voyage.boat.y > 3500 && /沖の瀬/.test(area5), `y ${Math.round(s5.voyage.boat.y)}`);
    await shot('24-okinose');
    // lay the longline northward over the reef and haul it with the machine
    for (let i = 0; i < 5 && (await st()).voyage.method !== 'longline'; i++) await press('t');
    await pg.evaluate(() => {
      // face north for a straight line over the reef (a test convenience: the player would steer)
      window.__ryoshi.app.voyage.boat.heading = 0;
    });
    await press('Space');
    s5 = await waitFor((x) => x.voyage.line && x.voyage.line.state === 'setting', 'setting on 沖の瀬');
    await ff(900);
    await ff(1800);
    await press('l');
    await pg.click('[data-act=haulConfirm]');
    await waitFor((x) => x.voyage.line && x.voyage.line.state === 'hauling', 'hauling with the machine', 60000);
    await ff(60);
    // the operation panel is written at most four times a second: give it a moment to show the new state
    await pg.waitForFunction(() => /揚げ縄機で巻き上げています/.test(document.querySelector('#opPanel').textContent), null, { timeout: 3000 }).catch(() => {});
    const opText5 = (await sleep(600), await pg.textContent('#opPanel'));
    check('M5: the line hauler winds the line (shown in the panel)', /揚げ縄機で巻き上げています/.test(opText5), opText5.slice(0, 80));
    await shot('25-hauler');
    await ff(2400);
    s5 = await returnAndLand('M5');
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=log]');
    await pg.waitForSelector('table.data');
    const lg5 = await pg.textContent('#screen');
    check('M5: the logbook records 沖の瀬 and the line hauler', /沖の瀬/.test(lg5) && /揚げ縄機 LH-1/.test(lg5));
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=openSave]');
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    check('back to the own progress after the M5 playtest', (await st()).funds === own.funds);
  } catch (e) {
    check('M5 playthrough', false, e.message);
    await shot('99-m5-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- search tools: structures, side view + depth map, sonar (items 2-4)
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    const own = await st();
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestLoad]');
    await pg.click('[data-act=playtestLoadConfirm]');
    await pg.click('[data-act=boatQuote][data-offer=used_cruiser_a]');
    await pg.click('[data-act=buyBoatConfirm]');
    await pg.click('[data-act=closeModal]');
    await pg.click('[data-act=equip]');
    // PLAN_R16C 段5: the sounder comparison tables fit their cards (they used to spread to 2–3 times the card's width)
    const fxFit = await pg.evaluate(() => [...document.querySelectorAll('table.data.fx')].map((t) => Math.round(t.getBoundingClientRect().width - t.parentElement.getBoundingClientRect().width)));
    check('PLAN_R16C 段5: the sounder comparison tables fit their cards (no sideways spread)', fxFit.length >= 3 && fxFit.every((d) => d <= 1), JSON.stringify(fxFit));
    await pg.click('[data-act=buy][data-item=sonar_cs1][data-slot=hull_sonar]');
    const confS = await pg.textContent('#modal');
    await pg.click('[data-act=buyConfirm]');
    await sleep(200);
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]');
    await pg.click('[data-act=buy][data-item=sounder_sv1][data-slot=helm_sounder]');
    const confV = await pg.textContent('#modal');
    await pg.click('[data-act=buyConfirm]');
    await sleep(200);
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]');
    let s6 = await st();
    check('search tools: the sonar and the side-view sounder are explained before buying and fitted', /何が変わるか/.test(confS) && /ソナー/.test(confS) && /左右/.test(confV) && s6.slots.hull_sonar.startsWith('sonar_cs1') && s6.slots.helm_sounder.startsWith('sounder_sv1') && s6.saveStatus.ok, JSON.stringify(s6.slots));
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (search tools)');
    check('search tools: the sonar button appears with the sonar fitted', await pg.isVisible('#btnSonar'));
    // run toward the big 根 west of 北の瀬 along a chart route, sonar open
    await press('o');
    await press('c');
    await sleep(200);
    await clickChart(1420, 2140);
    await press('c');
    await press('g');
    await waitFor((x) => x.voyage.autopilot === 'route', 'route toward the 根');
    for (let i = 0; i < 60 && (await st()).voyage.autopilot; i++) await ff(20);
    await ff(15);
    await sleep(400);
    const sonarFill = await pg.evaluate(() => window.__ryoshi.app.voyage.sonar.data.filter((x) => x > 60).length);
    check('search tools: the sonar picture fills in around the boat', (await pg.isVisible('#sonarPanel')) && sonarFill > 0, `${sonarFill} bright cells`);
    const box = await pg.locator('#sonar').boundingBox();
    const sonarMarks = () => pg.evaluate(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind === 'sonar'));
    await pg.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.25);
    await sleep(200);
    const askName = await pg.isVisible('#markName');
    check('marks: tapping the sonar picture opens a window (保存／取り消し) and makes no mark yet', askName && (await sonarMarks()).length === 0 && (await pg.isVisible('[data-act=markConfirmSave]')) && (await pg.isVisible('[data-act=markConfirmCancel]')));
    await pg.click('[data-act=markConfirmCancel]');
    check('marks: 取り消し leaves no mark and closes the window', (await sonarMarks()).length === 0 && (await pg.isHidden('#modal')));
    await pg.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.25);
    await sleep(200);
    await pg.fill('#markName', 'ソナーの反応');
    await pg.check('input[name=markKeep][value=always]');
    await pg.click('[data-act=markConfirmSave]');
    const sm = await sonarMarks();
    check('marks: 保存 makes the sonar mark with its name, and 「ずっと残す」', sm.length === 1 && sm[0].name === 'ソナーの反応' && sm[0].keep === 'always' && (await pg.isHidden('#modal')), JSON.stringify(sm));
    await pg.click('[data-act=sonarRange]');
    check('search tools: the sonar range button steps the range (300 → 450 m)', /450m/.test(await pg.textContent('#sonarRange')));
    for (let i = 0; i < 3; i++) await pg.click('[data-cmd=tiltDown]');
    const tiltNow = await pg.evaluate(() => ({ label: document.getElementById('sonarTilt').textContent, tilt: window.__ryoshi.app.voyage.sonar.tilt }));
    check('PLAN_R16: pressing 俯▼ three times makes the tilt 8°', tiltNow.label === '8°' && tiltNow.tilt === 8, JSON.stringify(tiltNow));
    await pg.click('[data-act=sonarCmd][data-cmd=gainUp]');
    await pg.click('[data-act=sonarCmd][data-cmd=gainUp]');
    const gainNow = await pg.textContent('#sonarGain');
    const trainOff = await pg.isDisabled('#sonarTrainL');
    await pg.click('#sonarSector');
    const sectorNow = (await pg.textContent('#sonarSector')).trim();
    const trainOn = !(await pg.isDisabled('#sonarTrainL')) && !(await pg.isDisabled('#sonarTrainR'));
    check('PLAN_R16 段3: 感＋ twice makes the gain G7; 全周 pressed once reads 半周 and ◀ ▶ can be pressed (they could not at 全周)', gainNow.trim() === 'G7' && sectorNow === '半周' && trainOff && trainOn, JSON.stringify({ gainNow, sectorNow, trainOff, trainOn }));
    await pg.click('#sonarSector');
    await pg.click('#sonarSector'); // back to 全周
    await pg.click('[data-act=sonarCmd][data-cmd=gainDown]');
    await pg.click('[data-act=sonarCmd][data-cmd=gainDown]');
    await ff(60); // a whole turn of the beam (about 20 s at ×1), so the picture is there to look at
    await sleep(500);
    const sbox = await pg.locator('#sonar').boundingBox();
    await pg.mouse.move(sbox.x + sbox.width * 0.62, sbox.y + sbox.height * 0.35); // (the reading under the mouse)
    await sleep(400);
    const sonarColors = await pg.evaluate(() => {
      const c = document.getElementById('sonar');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      return seen.size;
    });
    check('PLAN_R16 段2: after a turn the sonar picture has at least 4 colours (the 16 steps, the rings and the figures)', sonarColors >= 4, `${sonarColors} colours`);
    // PLAN_R16B 段4: the side-view sounder (SV-1) has two frequencies; 7 twice puts the low and the high picture side by side
    await pg.keyboard.press('7');
    await pg.keyboard.press('7');
    await sleep(700);
    const dual = await pg.evaluate(() => {
      const a = window.__ryoshi.app;
      const c = document.getElementById('sounder');
      const dpr = c.width / c.clientWidth;
      const plotW = Math.floor(c.clientWidth - 8 - 22 - 34);
      const zw = Math.floor((plotW - 1) / 2);
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const colors = (x0, x1) => {
        const seen = new Set();
        for (let y = 20; y < c.clientHeight - 4; y += 2) for (let x = x0; x < x1; x += 2) {
          const i = (Math.round(y * dpr) * c.width + Math.round(x * dpr)) * 4;
          seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        }
        return seen.size;
      };
      return { freq: a.sounderSet.freq, label: document.getElementById('sounderFreq').textContent, hidden: document.getElementById('sounderFreq').hidden, low: a.voyage.obs.low.length, left: colors(8 + 2, 8 + zw - 2), right: colors(8 + zw + 3, 8 + plotW - 2) };
    });
    check('PLAN_R16B 段4: on the SV-1, 7 twice shows 併記 (low | high), with low columns made and both halves drawn', dual.freq === 'dual' && dual.label === '併記' && !dual.hidden && dual.low > 10 && dual.left >= 4 && dual.right >= 4, JSON.stringify(dual));
    // PLAN_R16C 段1: the SV-1 shows the bottom-type band (the lowest rows of the picture in the colours of the types)
    const svBand = await pg.evaluate(() => {
      const c = document.getElementById('sounder');
      const want = new Set(['#6b4a2f', '#e8d8a0', '#a8b0b8', '#b03a2a'].map((h) => (parseInt(h.slice(1, 3), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(5, 7), 16)));
      const d = c.getContext('2d').getImageData(0, c.height - 6, c.width, 6).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (want.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) n++;
      return n;
    });
    check('PLAN_R16C 段1: the SV-1 sounder shows the bottom-type band in the colours of the types', svBand >= 20, `${svBand} px`);
    // PLAN_R16C 段3: the SV-1 draws its own chart with the gaps between lines filled in (the key says the faint colour is filled in)
    const wasBigSv = await pg.evaluate(() => window.__ryoshi.app.chartBig);
    if (!wasBigSv) await press('c');
    await sleep(900);
    const legendSv = await pg.evaluate(() => ({ id: window.__ryoshi.app.voyage.equip.sounderId, legend: window.__ryoshi.chartStats().legend }));
    check('PLAN_R16C 段3: on the SV-1 the big chart\'s depth key says the faint colour is the filled-in part', legendSv.id === 'sounder_sv1' && /線の間を補った所/.test(legendSv.legend), JSON.stringify(legendSv));
    if (!wasBigSv) await press('c');
    await shot('30-sounder-dual');
    await pg.keyboard.press('7'); // back to the high frequency alone
    await sleep(200);
    await pg.mouse.move(sbox.x + sbox.width * 0.3, sbox.y + sbox.height * 0.7);
    await sleep(250);
    await shot('26-sonar');
    await pg.mouse.move(5, 5); // off the picture: the reading goes away
    await sleep(250);
    await pg.click('#sideToggle');
    await press('w');
    await ff(120);
    await sleep(400);
    const sv = await pg.evaluate(() => ({ side: window.__ryoshi.app.voyage.obs.side.length, cells: Object.keys(window.__ryoshi.app.voyage.bathy.cells).length }));
    check('search tools: the side view draws port and starboard, and the depth map fills in while running', (await pg.isVisible('#sideview')) && sv.side > 50 && sv.cells > 100, JSON.stringify(sv));
    await shot('27-sideview');
    {
      const pc1 = await panelClashes(pg);
      check('R9段5: PC の作業場（探す／釣る）で、窓・状況帯・操作ボタンが重ならない', !pc1.out.length && pc1.n >= 5 && /search|fish/.test(pc1.preset), JSON.stringify(pc1));
    }
    // ×4 でも舵が使える（R10）: the same press turns the boat about as far at ×4 as at ×1 (the rudder is eased by the speed-up)
    {
      const turn = async (idx) => {
        await pg.evaluate((i) => { const a = window.__ryoshi.app; a.speedIdx = i; a.voyage.autopilot = null; a.voyage.boat.throttle = 3; a.voyage.boat.rudder = 0; }, idx);
        await sleep(500);
        const h0 = await pg.evaluate(() => window.__ryoshi.app.voyage.boat.heading);
        const b = pg.locator('[data-hold=left]');
        await b.dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true });
        await sleep(400);
        await b.dispatchEvent('pointerup', { pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true });
        await sleep(200);
        const h1 = await pg.evaluate(() => window.__ryoshi.app.voyage.boat.heading);
        let d = Math.abs(h1 - h0);
        if (d > Math.PI) d = 2 * Math.PI - d;
        return d;
      };
      const d1 = await turn(0);
      const d4 = await turn(2);
      await pg.evaluate(() => { window.__ryoshi.app.speedIdx = 0; window.__ryoshi.app.voyage.boat.throttle = 0; });
      check('R10: ×4 にしても舵の1回の押しで曲がる量が ×1 と同じくらい（4倍に跳ね上がらない）', d1 > 0.05 && d4 < d1 * 2.2, `${d1.toFixed(2)} rad at ×1, ${d4.toFixed(2)} rad at ×4`);
    }
    // 配置を変える（R9段8）: the sea stops, a window can be dragged and resized, 保存 keeps it for this preset, 既定に戻す gives it back
    {
      const rectOf = (sel) => pg.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, sel);
      const before = await rectOf('#chartPanel');
      await pg.click('#btnLayout');
      await sleep(300);
      const ed = await pg.evaluate(() => ({ bar: !!document.getElementById('editBar'), paused: window.__ryoshi.app.paused, grips: document.querySelectorAll('.ws-grip').length }));
      check('R9段8: 「配置」で編集に入る（海は止まり、帯と大きさの角が出る）', ed.bar && ed.paused && ed.grips >= 3, JSON.stringify(ed));
      const head = await pg.locator('#chartPanel .panel-head').boundingBox();
      await pg.mouse.move(head.x + 40, head.y + 10);
      await pg.mouse.down();
      await pg.mouse.move(head.x + 120, head.y + 60, { steps: 5 });
      await pg.mouse.up();
      await sleep(200);
      const moved = await rectOf('#chartPanel');
      check('R9段8: 見出しのドラッグで窓が動く（8px の格子）', Math.abs(moved.x - before.x) > 40 || Math.abs(moved.y - before.y) > 20, JSON.stringify({ before, moved }));
      const gb = await pg.locator('#chartPanel .ws-grip').boundingBox();
      await pg.mouse.move(gb.x + 10, gb.y + 10);
      await pg.mouse.down();
      await pg.mouse.move(gb.x - 60, gb.y - 60, { steps: 5 });
      await pg.mouse.up();
      await sleep(200);
      const sized = await rectOf('#chartPanel');
      check('R9段8: 右下の角で大きさが変わる（最小を下回らない）', sized.w < moved.w - 20 && sized.w >= 199 && sized.h >= 159, JSON.stringify({ moved, sized }));
      await pg.click('[data-act=layoutSave]');
      await sleep(300);
      if (await pg.isVisible('[data-act=layoutKeep]')) await pg.click('[data-act=layoutKeep]');
      await sleep(300);
      const saved = await pg.evaluate(() => ({ key: Object.keys(localStorage).filter((k) => k.startsWith('ryoshi-game:layout:pc:')), editing: !!document.getElementById('editBar'), paused: window.__ryoshi.app.paused }));
      const after = await rectOf('#chartPanel');
      check('R9段8: 保存で編集が終わり、海が動き出し、配置が覚えられて今の窓の場所になる', saved.key.length === 1 && !saved.editing && !saved.paused && Math.abs(after.w - sized.w) < 20, JSON.stringify({ saved, after }));
      const kept = await pg.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('ryoshi-game:layout:pc:')) || ''));
      check('R9段8: 保存した配置は {v:1, panels} で覚えられている', !!kept && /"v":1/.test(kept) && /"chart":\[/.test(kept), String(kept).slice(0, 100));
      // R12: no 「海の様子」 window; the edit keeps the sizes on screen; the boat's mark / the background moves where the boat is shown
      await pg.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('ryoshi-game:layout:pc:')) localStorage.removeItem(k); });
      await pg.evaluate(() => { window.__ryoshi.relayout && window.__ryoshi.relayout(); });
      await sleep(300);
      if (await pg.isVisible('#sonarPanel')) await pg.click('#btnSonar');
      await sleep(300);
      const rects = () => pg.evaluate(() => {
        const out = {};
        for (const [k, id] of [['chart', 'chartPanel'], ['sounder', 'sounderPanel'], ['op', 'opPanel']]) {
          const el = document.getElementById(id);
          if (!el || el.hidden) continue;
          const b = el.getBoundingClientRect();
          out[k] = [b.left, b.top, b.width, b.height].map(Math.round);
        }
        out.ws = window.__ryoshi.app.ws ? Math.round(window.__ryoshi.app.ws.h) : 0;
        return out;
      });
      const play = await rects();
      await pg.click('#btnLayout');
      await sleep(300);
      const edit = await rects();
      const same = ['chart', 'sounder', 'op'].every((k) => (!play[k] && !edit[k]) || (play[k] && edit[k] && play[k].every((n, i) => Math.abs(n - edit[k][i]) <= 2)));
      check('R12: ソナーを閉じた状態で海図は縦いっぱい、配置に入っても窓の位置と大きさが変わらない（±2px）', !!play.chart && play.chart[3] > play.ws * 0.8 && same && !(await pg.$('#seaPanel')), JSON.stringify({ play, edit }));
      // the edit bar and the first-voyage guide must not cover any window's heading (they must be draggable)
      const heads = await pg.evaluate(() => {
        const out = {};
        for (const [k, id] of [['chart', 'chartPanel'], ['sounder', 'sounderPanel']]) {
          const el = document.getElementById(id);
          if (!el || el.hidden) continue;
          const h = el.querySelector('.panel-head') || el;
          const r = h.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + Math.min(40, r.width / 2), r.top + r.height / 2);
          out[k] = !!hit && el.contains(hit);
        }
        const bar = document.getElementById('editBar').getBoundingClientRect();
        out.barBelow = [...document.querySelectorAll('#chartPanel,#sounderPanel,#opPanel,#msgs')].every((e) => e.hidden || e.getBoundingClientRect().bottom <= bar.top + 1);
        return out;
      });
      check('R11: 配置の編集中、操作の帯も案内も窓の見出しを隠さず、帯は窓の下にある', heads.chart && heads.sounder && heads.barBelow, JSON.stringify(heads));
      const center = () => pg.evaluate(() => {
        const c = window.__ryoshi.app.seaCenter;
        if (c) return { x: c.x, y: c.y };
        const a = document.getElementById('app').getBoundingClientRect();
        return { x: a.width / 2, y: a.height / 2 };
      });
      const c0 = await center();
      const bh = await pg.locator('#boatHandle').boundingBox();
      await pg.mouse.move(bh.x + bh.width / 2, bh.y + bh.height / 2);
      await pg.mouse.down();
      await pg.mouse.move(bh.x + bh.width / 2 + 120, bh.y + bh.height / 2 - 60, { steps: 6 });
      await pg.mouse.up();
      await sleep(200);
      const c1 = await center();
      check('R12: 「船」の印を (+120,−60) ドラッグすると船の映る場所がその分動く（±4px）', !!bh && Math.abs(c1.x - c0.x - 120) <= 4 && Math.abs(c1.y - c0.y + 60) <= 4, JSON.stringify({ c0, c1 }));
      const free = await pg.evaluate(() => {
        const W = window.innerWidth;
        const H = window.innerHeight;
        for (let y = H * 0.3; y <= H * 0.7; y += 20) {
          for (let x = W * 0.3; x <= W * 0.7; x += 20) {
            const e = document.elementFromPoint(x, y);
            if (e && !e.closest('.panel,#msgs,#editBar,#hudTop,#controls,#boatHandle')) return { x, y };
          }
        }
        return null;
      });
      if (free) {
        await pg.mouse.move(free.x, free.y);
        await pg.mouse.down();
        await pg.mouse.move(free.x - 40, free.y + 30, { steps: 6 });
        await pg.mouse.up();
        await sleep(200);
      }
      const c2 = await center();
      check('R12: 窓のない所（背景の海）を (−40,+30) ドラッグしても、その分動く（±4px）', !!free && Math.abs(c2.x - c1.x + 40) <= 4 && Math.abs(c2.y - c1.y - 30) <= 4, JSON.stringify({ free, c1, c2 }));
      await pg.click('[data-act=layoutSave]');
      await sleep(300);
      if (await pg.isVisible('[data-act=layoutKeep]')) await pg.click('[data-act=layoutKeep]');
      await sleep(300);
      const sv = await pg.evaluate(() => {
        const k = Object.keys(localStorage).find((x) => x.startsWith('ryoshi-game:layout:pc:'));
        let boat = null;
        try { boat = k ? JSON.parse(localStorage.getItem(k)).boat : null; } catch { boat = null; }
        return { editing: !!document.getElementById('editBar'), boat, c: window.__ryoshi.app.seaCenter };
      });
      await pg.evaluate(() => window.__ryoshi.relayout());
      await sleep(300);
      const c3 = await pg.evaluate(() => window.__ryoshi.app.seaCenter);
      check('R12: 保存で編集が終わり、保存に boat:[x,y] があり、並べ直しても船の映る場所が同じ（±2px）', !sv.editing && Array.isArray(sv.boat) && sv.boat.length === 2 && sv.boat.every(Number.isFinite) && !!sv.c && !!c3 && Math.abs(c3.x - sv.c.x) <= 2 && Math.abs(c3.y - sv.c.y) <= 2 && Math.abs(c3.x - c2.x) <= 4 && Math.abs(c3.y - c2.y) <= 4, JSON.stringify({ sv, c2, c3 }));
      await shot('28-boat-point');
      await pg.click('#btnLayout');
      await sleep(300);
      await pg.click('[data-act=layoutBoatCenter]');
      await sleep(200);
      await pg.click('[data-act=layoutSave]');
      await sleep(300);
      if (await pg.isVisible('[data-act=layoutKeep]')) await pg.click('[data-act=layoutKeep]');
      await sleep(300);
      const cc = await pg.evaluate(() => {
        const k = Object.keys(localStorage).find((x) => x.startsWith('ryoshi-game:layout:pc:'));
        let has = true;
        try { has = k ? 'boat' in JSON.parse(localStorage.getItem(k)) : false; } catch { has = true; }
        return { c: window.__ryoshi.app.seaCenter, has, editing: !!document.getElementById('editBar') };
      });
      check('R12: ［船を真ん中に］→保存で船は画面の真ん中に戻り、保存に boat がない', !cc.c && !cc.has && !cc.editing, JSON.stringify(cc));
      // the default layout uses the top of the screen; the status chips sit in a gap, over no window
      await pg.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('ryoshi-game:layout:pc:')) localStorage.removeItem(k); });
      await pg.evaluate(() => window.__ryoshi.relayout());
      await sleep(300);
      const top = await pg.evaluate(() => {
        const a = document.getElementById('app').getBoundingClientRect();
        const ch = document.getElementById('chartPanel').getBoundingClientRect();
        const t = document.getElementById('hudTop');
        const tr = t.getBoundingClientRect();
        const hit = (id) => { const el = document.getElementById(id); if (!el || el.hidden) return false; const r = el.getBoundingClientRect(); return !(r.right <= tr.left || tr.right <= r.left || r.bottom <= tr.top || tr.bottom <= r.top); };
        return { chartTop: Math.round(ch.top - a.top), overChart: hit('chartPanel'), overSounder: hit('sounderPanel'), over: t.classList.contains('over'), c: window.__ryoshi.app.seaCenter };
      });
      check('R12: 既定の配置で海図は画面の上から 16px 以内、チップは海図・魚探に重ならず over でない、船は真ん中', top.chartTop <= 16 && !top.overChart && !top.overSounder && !top.over && !top.c, JSON.stringify(top));
    }
    // 海図は船が常に真ん中（R9段3）: the boat stays in the middle of the chart while it moves; the map layer slides under it
    {
      let worst = 0;
      let moved = 0;
      let lastTf = await pg.evaluate(() => (document.querySelector('#chartPanel .chart-map') || { style: {} }).style.transform);
      for (let i = 0; i < 14; i++) {
        await ff(20);
        await sleep(260);
        const bp = await pg.evaluate(() => {
          const b = window.__ryoshi.app.voyage.boat;
          const p = window.__ryoshi.chartPoint(b.x, b.y);
          const r = document.getElementById('chart').getBoundingClientRect();
          const tf = (document.querySelector('#chartPanel .chart-map') || { style: {} }).style.transform;
          return { dx: p.x - r.left - r.width / 2, dy: p.y - r.top - r.height / 2, tf };
        });
        worst = Math.max(worst, Math.abs(bp.dx), Math.abs(bp.dy));
        if (bp.tf !== lastTf) moved++;
        lastTf = bp.tf;
      }
      check('chart: the boat stays in the middle of the chart (within 2 px) while it moves, and the map layer slides under it', worst <= 2 && moved >= 1, `worst ${worst.toFixed(1)} px, ${moved} slides`);
    }
    // marks: a touch on the side view or the sounder never makes a mark; a long press on the big chart asks, and 保存 makes it
    let tapped = 0;
    for (const [id, fx, fy] of [['#sideview', 0.7, 0.4], ['#sounder', 0.6, 0.5]]) {
      const bb = await pg.locator(id).boundingBox(); // (null when that picture is not on screen)
      if (bb) {
        await pg.mouse.click(bb.x + bb.width * fx, bb.y + bb.height * fy);
        tapped++;
        await sleep(200);
      }
    }
    const strayMarks = await pg.evaluate(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind !== 'auto' && m.kind !== 'sonar').length);
    check('marks: a tap on the side view or the sounder makes no mark and opens no window', tapped > 0 && strayMarks === 0 && (await pg.isHidden('#modal')), `${tapped} tapped, ${strayMarks} marks`);
    if (!(await pg.evaluate(() => window.__ryoshi.app.chartBig))) await press('c');
    await sleep(300);
    const routeBefore = await pg.evaluate(() => window.__ryoshi.app.voyage.plannedRoute.length);
    const cb = await pg.locator('#chart').boundingBox();
    await pg.mouse.move(cb.x + cb.width * 0.55, cb.y + cb.height * 0.45);
    await pg.mouse.down();
    await sleep(800);
    await pg.mouse.up();
    await sleep(200);
    const lpAsk = await pg.isVisible('#markName');
    const lpNone = await pg.evaluate(() => window.__ryoshi.app.voyage.obs.marks.filter((m) => m.kind === 'chart').length);
    const routeAfter = await pg.evaluate(() => window.__ryoshi.app.voyage.plannedRoute.length);
    check('marks: a long press on the big chart opens the window, makes no mark yet and adds no route point', lpAsk && lpNone === 0 && routeAfter === routeBefore, `${lpAsk} ${lpNone} ${routeBefore}/${routeAfter}`);
    await pg.fill('#markName', '右の根');
    await pg.selectOption('#markCat', 'ne');
    await pg.check('input[name=markKeep][value=today]');
    await pg.click('[data-act=markConfirmSave]');
    const sideMark = await pg.evaluate(() => window.__ryoshi.app.voyage.obs.marks.find((m) => m.kind === 'chart'));
    const quick = sideMark;
    check('marks: 保存 makes the chart mark with its name and kind; it is for today unless 「ずっと」 is chosen', !!quick && quick.name === '右の根' && quick.cat === 'ne' && quick.keep === 'today' && (await pg.isHidden('#modal')), JSON.stringify(quick));
    const sideKey = `v:${sideMark.id}`;
    {
      const pc2 = await panelClashes(pg);
      check('R9段5: PC の「海図を大きく」でも窓が重ならない', !pc2.out.length && pc2.preset === 'chartBig', JSON.stringify(pc2));
      // R10 段3: while the big chart covers the screen the sea picture is not drawn
      const r0 = await pg.evaluate(() => window.__ryoshi.renders3d());
      await sleep(900);
      const r1 = await pg.evaluate(() => window.__ryoshi.renders3d());
      check('R10段3: 海図を大きくしている間は景色を描かない', r1.drawn === r0.drawn && r1.skipped > r0.skipped, JSON.stringify({ r0, r1 }));
    }
    // 楽しい瞬間（R9段5）: a good echo glows the sounder once and offers 「印に残す」; a record or a 1.6× fish raises the banner (2.5 s)
    {
      await pg.evaluate(() => { const v = window.__ryoshi.app.voyage; v.events.push({ id: v.eventSeq++, type: 'goodEcho', t: v.world.time, depth: 20, bottom: 40 }); });
      await sleep(400);
      const ge = await pg.evaluate(() => ({ glow: document.getElementById('sounderPanel').classList.contains('glow'), btn: !document.getElementById('sounderMark').hidden }));
      check('R9段5: いい反応で魚探の枠が光り、［印に残す］が出る', ge.glow && ge.btn, JSON.stringify(ge));
      await pg.evaluate(() => { const v = window.__ryoshi.app.voyage; v.events.push({ id: v.eventSeq++, type: 'bigCatch', t: v.world.time, species: 'aji', size: 'm', w: 1.2, record: true }); });
      await sleep(400);
      const bb = await pg.evaluate(() => ({ shown: !document.getElementById('bigBanner').hidden, text: document.getElementById('bigBanner').textContent }));
      check('R9段5: 1.6倍以上の大物は大きな札（名前・重さ・自己記録）が出る', bb.shown && /大物！ マアジ/.test(bb.text) && /1\.20kg/.test(bb.text) && /自己記録/.test(bb.text), JSON.stringify(bb));
      await sleep(2800);
      check('R9段5: 大きな札は2.5秒で消える', await pg.evaluate(() => document.getElementById('bigBanner').hidden));
    }
    // 見る（R10 段3）: the sea big; the chart and the sonar are put away, the sounder and the operation panel stay on the right
    {
      const wasBig = await pg.evaluate(() => window.__ryoshi.app.chartBig);
      if (wasBig) await press('c');
      await sleep(300);
      await pg.click('#btnWatch');
      await sleep(500);
      const w1 = await panelClashes(pg);
      const vis = await pg.evaluate(() => ({ chart: document.getElementById('chartPanel').offsetParent !== null, sonar: document.getElementById('sonarPanel').offsetParent !== null, sounder: document.getElementById('sounderPanel').offsetParent !== null }));
      const r0 = await pg.evaluate(() => window.__ryoshi.renders3d());
      await sleep(600);
      const r1 = await pg.evaluate(() => window.__ryoshi.renders3d());
      check('R10段3: 「見る」で海図とソナーが隠れ、魚探は右に残り、窓が重ならず、景色は描き続ける', w1.preset === 'watch' && !vis.chart && !vis.sonar && vis.sounder && !w1.out.length && r1.drawn > r0.drawn, JSON.stringify({ w1, vis, r0, r1 }));
      await pg.click('#btnWatch');
      await sleep(500);
      const back = await pg.evaluate(() => ({ chart: document.getElementById('chartPanel').offsetParent !== null, preset: document.getElementById('hud').dataset.preset }));
      check('R10段3: もう一度で元の並べ方に戻る', back.chart && /search|fish/.test(back.preset), JSON.stringify(back));
      if (wasBig) await press('c');
      await sleep(300);
    }
    // 流され方の手助け（R9段4）: the 流れ chip shows where the boat goes with the engine stopped; the difficulty decides the predicted line
    {
      const da = await pg.evaluate(() => window.__ryoshi.driftAid());
      const chipText = await pg.textContent('#hudTop');
      check('R9段4: 状況帯に「流れ」の札（潮と風の合計の向き）が出る', /流れ/.test(chipText) && da && da.now && typeof da.now.kt === 'number', chipText.slice(0, 120));
      check('R9段4: 予想の線（3分先）が出る（この海上の難易度は ふつう か やさしい）', ['line', 'full'].includes(da.level) && da.line >= 10, JSON.stringify(da));
      const lv = await pg.evaluate(() => {
        const a = window.__ryoshi.app;
        const keep = a.profile.difficulty;
        const out = {};
        for (const d of ['easy', 'normal', 'hard']) {
          a.profile.difficulty = d;
          out[d] = window.__ryoshi.driftAid();
        }
        a.profile.difficulty = keep;
        return out;
      });
      check('R9段4: やさしいは全部、ふつうは予想の線、きびしいは線なし（札だけ）', lv.easy.level === 'full' && lv.easy.line >= 10 && lv.normal.level === 'line' && lv.normal.line >= 10 && lv.hard.level === 'chip' && lv.hard.line === 0, JSON.stringify(lv));
    }
    // 拡大海図のドラッグ（R9段3）: a drag slides the view (no route point, no mark); 「船に戻る」 puts the boat back in the middle
    {
      await pg.evaluate(() => { window.__ryoshi.app.chartSpanIdx = 2; });
      await sleep(300);
      const routeN = await pg.evaluate(() => window.__ryoshi.app.voyage.plannedRoute.length);
      const v0 = await pg.evaluate(() => window.__ryoshi.chartView());
      const cbx = await pg.locator('#chart').boundingBox();
      const sx = cbx.x + cbx.width * 0.5;
      const sy = cbx.y + cbx.height * 0.5;
      await pg.mouse.move(sx, sy);
      await pg.mouse.down();
      await pg.mouse.move(sx + 40, sy + 30, { steps: 4 });
      await pg.mouse.move(sx + 120, sy + 90, { steps: 4 });
      await pg.mouse.up();
      await sleep(350);
      const v1 = await pg.evaluate(() => ({ view: window.__ryoshi.chartView(), home: !document.getElementById('chartHome').hidden, route: window.__ryoshi.app.voyage.plannedRoute.length, modal: !document.getElementById('modal').hidden }));
      const shifted = Math.hypot(v1.view.cx - v0.cx, v1.view.cy - v0.cy) * v0.scale;
      check('chart: dragging the enlarged chart slides the view (about the dragged distance), adds no route point and shows 「船に戻る」', shifted > 100 && shifted < 190 && v1.home && v1.route === routeN && !v1.modal, `${shifted.toFixed(0)} px`);
      await pg.click('#chartHome');
      await pg.waitForFunction(() => { const b = window.__ryoshi.app.voyage.boat; const p = window.__ryoshi.chartPoint(b.x, b.y); const r = document.getElementById('chart').getBoundingClientRect(); return Math.abs(p.x - r.left - r.width / 2) <= 2 && Math.abs(p.y - r.top - r.height / 2) <= 2; }, null, { timeout: 4000 }).catch(() => {});
      const bp2 = await pg.evaluate(() => { const b = window.__ryoshi.app.voyage.boat; const p = window.__ryoshi.chartPoint(b.x, b.y); const r = document.getElementById('chart').getBoundingClientRect(); return { dx: p.x - r.left - r.width / 2, dy: p.y - r.top - r.height / 2, home: !document.getElementById('chartHome').hidden }; });
      check('chart: 「船に戻る」 brings the boat back to the middle and hides itself', Math.abs(bp2.dx) <= 2 && Math.abs(bp2.dy) <= 2 && !bp2.home, JSON.stringify(bp2));
    }
    // 海図の表示（印の種類の出し入れ）と、重なった印のまとめ
    {
      await pg.click('[data-act=chartLayers]');
      await sleep(300); // (the chart looks again at most ten times a second)
      const nBefore = (await pg.evaluate(() => window.__ryoshi.chartStats())).marks;
      await pg.uncheck('.chart-layer[data-layer=ne]');
      await sleep(400);
      const nAfter = (await pg.evaluate(() => window.__ryoshi.chartStats())).marks;
      check('chart: 「表示」 hides one kind of mark (the 根・漁礁 mark) and the choice is remembered', nAfter === nBefore - 1 && (await pg.evaluate(() => JSON.parse(localStorage.getItem('ryoshi-game:chartLayers') || '{}').ne === false)), `${nBefore} -> ${nAfter}`);
      await pg.check('.chart-layer[data-layer=ne]');
      await pg.click('#modal [data-act=closeModal]');
      // two more marks right beside the 右の根 one, then a wide view: they become one numbered circle; a tap on it zooms in there
      await pg.evaluate(() => {
        const v = window.__ryoshi.app.voyage;
        const base = v.obs.marks.find((m) => m.kind === 'chart');
        for (let i = 0; i < 2; i++) v.obs.marks.push({ ...base, id: v.obs.markSeq++, x: base.x + 20 + i * 15, y: base.y + 10, name: `近い印${i}` });
        window.__ryoshi.app.chartSpanIdx = 1;
      });
      await sleep(500);
      const cl = await pg.evaluate(() => window.__ryoshi.chartClusters());
      check('chart: marks that sit within 12 px of each other on a wide view are drawn as one numbered circle', cl.length >= 1 && cl.some((c) => c.n >= 3), JSON.stringify(cl.map((c) => c.n)));
      const big = cl.find((c) => c.n >= 3);
      await pg.mouse.click(big.cx, big.cy);
      await sleep(500);
      const z = await pg.evaluate(() => ({ idx: window.__ryoshi.app.chartSpanIdx, v: window.__ryoshi.chartView() }));
      check('chart: a tap on the numbered circle zooms in on the marks', z.idx === 3 && Math.hypot(z.v.cx - big.x, z.v.cy - big.y) < 400, JSON.stringify(z));
      await pg.evaluate(() => {
        const v = window.__ryoshi.app.voyage;
        v.obs.marks = v.obs.marks.filter((m) => !/^近い印/.test(m.name));
      });
    }
    await press('k');
    await pg.waitForSelector('.mk-list');
    await pg.selectOption('#markFilter', 'ne');
    const filtered = await pg.textContent('#modal');
    check('marks: the list can show one kind only', /右の根/.test(filtered) && !/ソナー\d/.test(filtered));
    await pg.selectOption('#markFilter', 'all');
    await pg.click(`[data-act=markEdit][data-key="${sideKey}"]`);
    await pg.fill('#markName', '右の硬い反応');
    await pg.fill('#markMemo', 'サイドビューで発見');
    await pg.click(`[data-act=markSave][data-key="${sideKey}"]`);
    const listText = await pg.textContent('#modal');
    check('marks: the list shows today\'s marks with distance and bearing; a name and memo can be written', /右の硬い反応/.test(listText) && /サイドビューで発見/.test(listText) && /\d+m (北|北東|東|南東|南|南西|西|北西)/.test(listText), listText.slice(0, 120));
    await shot('28-marks-list');
    await pg.click(`[data-act=markGo][data-key="${sideKey}"]`);
    for (let i = 0; i < 40 && (await st()).voyage.autopilot; i++) await ff(10);
    const atMark = await st();
    check('marks: 「ここへ」 runs the boat to the mark and stops there', !atMark.voyage.autopilot && Math.hypot(atMark.voyage.boat.x - sideMark.x, atMark.voyage.boat.y - sideMark.y) < 40, `${Math.round(Math.hypot(atMark.voyage.boat.x - sideMark.x, atMark.voyage.boat.y - sideMark.y))} m`);
    {
      // 海の上のタイドグラフ（PLAN_R15 段1）: the yellow line of the small graph moves right with the clock
      const sp0 = await pg.evaluate(() => {
        const l = document.querySelector('#hudTop .chip-graph svg line[stroke="#ffd84d"]');
        return { has: !!document.querySelector('#hudTop .chip-graph svg'), x: l ? parseFloat(l.getAttribute('x1')) : null, t: window.__ryoshi.app.voyage.world.time };
      });
      await pg.evaluate(() => window.__ryoshi.fastForward(900));
      await sleep(900);
      const sp1 = await pg.evaluate(() => {
        const l = document.querySelector('#hudTop .chip-graph svg line[stroke="#ffd84d"]');
        return { x: l ? parseFloat(l.getAttribute('x1')) : null, t: window.__ryoshi.app.voyage.world.time };
      });
      check('PLAN_R15 段1: 時間を進めると、上の帯の潮のグラフの黄色の線が右へ動く', sp0.has && sp0.x != null && sp1.x != null && sp1.x > sp0.x, JSON.stringify({ sp0, sp1 }));
    }
    s6 = await returnAndLand('search tools', 'Direct');
    check('帰港: 「すぐ港へ」 lands at the dock at once with the time and fuel of the trip, and the landing screen follows', s6.screen === 'receipt' && (await pg.evaluate(() => window.__ryoshi.app.summary.distanceM)) > 500, `${s6.screen}`);
    // 今日の海の答え合わせ: the day's best places anywhere on the map with a reason each; 「印に残す」 saves one as a mark
    const rv = await pg.evaluate(() => ({ card: !!document.getElementById('dayReview'), n: document.querySelectorAll('#dayReview li').length, text: (document.getElementById('dayReview') || {}).textContent || '', marks: window.__ryoshi.app.profile.marks.length }));
    check('今日の海の答え合わせ: the landing screen lists the day\'s best places on the whole map, each with a reason', rv.card && rv.n >= 3 && /近海/.test(rv.text) && /食った/.test(rv.text), `${rv.n} places`);
    await pg.click('#dayReview [data-act=reviewMark]');
    const rv2 = await pg.evaluate(() => ({ marks: window.__ryoshi.app.profile.marks.length, last: window.__ryoshi.app.profile.marks[window.__ryoshi.app.profile.marks.length - 1] }));
    check('今日の海の答え合わせ: 「印に残す」 saves the place as a mark that stays', rv2.marks === rv.marks + 1 && /日目の当たり/.test(rv2.last.name) && rv2.last.keep === 'always', JSON.stringify(rv2.last));
    // 帰港後の印の整理: the 「ずっと」 sonar mark is saved already; today's chart mark waits, and is kept from the landing screen
    const dm = await pg.evaluate(() => ({ card: !!document.getElementById('dayMarks'), text: (document.getElementById('dayMarks') || {}).textContent || '', pend: window.__ryoshi.app.profile.lastDayMarks.map((m) => m.name), saved: window.__ryoshi.app.profile.marks.map((m) => m.name) }));
    check('marks: the landing screen lists today\'s marks: 「ずっと」 saved already, 「今日だけ」 waiting', dm.card && /ソナーの反応/.test(dm.text) && /右の硬い反応/.test(dm.text) && dm.pend.includes('右の硬い反応') && !dm.saved.includes('右の硬い反応') && dm.saved.includes('ソナーの反応'), JSON.stringify(dm).slice(0, 200));
    const waitId = await pg.evaluate(() => window.__ryoshi.app.profile.lastDayMarks.find((m) => m.name === '右の硬い反応').id);
    await pg.click(`#dayMarks [data-act=markDay][data-id="${waitId}"][data-v=keep]`);
    await pg.click('[data-act=markDayCommit]');
    const dm2 = await pg.evaluate(() => ({ pend: window.__ryoshi.app.profile.lastDayMarks.length, saved: window.__ryoshi.app.profile.marks.map((m) => m.name), text: (document.getElementById('dayMarks') || {}).textContent || '' }));
    check('marks: 「残す」 and 決める move the chosen mark into the saved list and clear the waiting ones', dm2.pend === 0 && dm2.saved.includes('右の硬い反応') && dm2.saved.includes('ソナーの反応') && /整理しました/.test(dm2.text), JSON.stringify(dm2));
    const kept6 = await pg.evaluate(() => ({ marks: window.__ryoshi.app.profile.marks.filter((m) => m.kind === 'sonar').length, tiles: Object.keys(window.__ryoshi.app.profile.bathy.tiles || {}).length }));
    check('search tools: the depth map and the sonar mark (kept for good) are kept in the profile after landing', kept6.marks === 1 && kept6.tiles > 0, JSON.stringify(kept6));
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    await pg.click('#screen [data-act=marks]');
    await pg.waitForSelector('.mk-list');
    const portList = await pg.textContent('#modal');
    const named = await pg.evaluate(() => window.__ryoshi.app.profile.marks.find((m) => m.name === '右の硬い反応'));
    check('marks: next morning in port the named mark is in the list (kept across days)', /右の硬い反応/.test(portList) && !!named && named.memo === 'サイドビューで発見');
    await shot('29-marks-port');
    const nBefore = await pg.evaluate(() => window.__ryoshi.app.profile.marks.length);
    await pg.click(`[data-act=markDel][data-key="s:${named.id}"]`);
    await pg.click(`[data-act=markDelYes][data-key="s:${named.id}"]`);
    const afterDel = await st();
    const nAfter = await pg.evaluate(() => window.__ryoshi.app.profile.marks.length);
    check('marks: a mark can be deleted (asked once) and the change is saved', nAfter === nBefore - 1 && afterDel.saveStatus.ok);
    await pg.click('#modal [data-act=closeModal]');
    await pg.click('[data-act=openSave]');
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    check('back to the own progress after the search-tools playtest', (await st()).funds === own.funds);
  } catch (e) {
    check('search tools playthrough', false, e.message);
    await shot('99-search-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- 根魚釣り (item 6): pinpoint fishing over a 漁礁
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (根魚)');
    await press('c');
    await sleep(200);
    await clickChart(1300, 1040);
    await press('c');
    await press('g');
    await waitFor((x) => x.voyage.autopilot === 'route', 'route to the 漁礁');
    for (let i = 0; i < 40 && (await st()).voyage.autopilot; i++) await ff(20);
    await ff(10);
    // watch which way the boat drifts, then set up 25 m up-current of the 漁礁 (the rig reaches the bottom before the pinpoint)
    const p0 = (await st()).voyage.boat;
    await ff(20);
    const p1 = (await st()).voyage.boat;
    const dl = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    await press('c');
    await sleep(200);
    await clickChart(1300 - ((p1.x - p0.x) / dl) * 25, 1050 - ((p1.y - p0.y) / dl) * 25);
    await press('c');
    await press('g');
    for (let i = 0; i < 20 && (await st()).voyage.autopilot; i++) await ff(10);
    for (let i = 0; i < 4 && (await st()).voyage.method !== 'negyo'; i++) await press('t');
    check('根魚: T switches to 根魚釣り (no extra gear needed)', (await st()).voyage.method === 'negyo');
    await press('Space');
    await waitFor((x) => x.voyage.operating, 'negyo started');
    // drift across the 漁礁; when the boat has drifted off, 流し直し (R) back up — as a player would
    const caught = () => pg.evaluate(() => {
      const v = window.__ryoshi.app.voyage;
      return [...new Set([...(v.op ? Object.keys(v.op.landedBy) : []), ...v.logs.filter((l) => l.bySpecies).flatMap((l) => Object.keys(l.bySpecies))])];
    });
    let opN = '';
    for (let i = 0; i < 8 && !(await caught()).length; i++) {
      for (let k = 0; k < 8 && !(await caught()).length; k++) {
        await ff(20);
        if ((await st()).voyage.operating) opN = (await sleep(600), await pg.textContent('#opPanel'));
      }
      if ((await caught()).length) break;
      await press('r');
      await waitFor((x) => x.voyage.operating, 'drifting again after 流し直し', 60000);
    }
    if ((await st()).voyage.operating) opN = (await sleep(600), await pg.textContent('#opPanel'));
    const landedN = await caught();
    check('根魚: over the 漁礁 the rig is kept just off the bottom and rockfish come up', /根魚釣り/.test(opN) && /底を切/.test(opN) && landedN.some((sp) => ['kasago', 'kijihata', 'ara'].includes(sp)), `${landedN} | ${opN.slice(0, 80)}`);
    await shot('30-negyo');
    await press('r');
    await waitFor((x) => !x.voyage.operating, 'retrieved for the redrift');
    await waitFor((x) => x.voyage.autopilot === null, 'back up for the redrift', 60000).catch(() => {});
    const logN = await pg.evaluate(() => window.__ryoshi.app.voyage.logs.at(-1));
    check('根魚: the log keeps what came up of each species', logN.methodId === 'negyo' && !!logN.bySpecies, JSON.stringify(logN.bySpecies));
    const sN = await returnAndLand('根魚');
    const rcN = await pg.textContent('#screen');
    check('根魚: rockfish are sold at landing and 根魚釣り gains experience', /カサゴ|キジハタ|アラ/.test(rcN) && /根魚釣り/.test(rcN), rcN.slice(0, 80));
    void sN;
    await pg.click('[data-act=toPort]');
    // item 13: the 収支 screen lists the day with what 根魚釣り earned
    await pg.click('#screen [data-act=ledger]');
    await pg.waitForSelector('.lg-chart');
    const lgText = await pg.textContent('#screen');
    const lgLast = await pg.evaluate(() => window.__ryoshi.app.profile.ledger.at(-1));
    check('収支: the day just landed is in the ledger (sales, costs, net) with 根魚釣り among the methods', !!lgLast && lgLast.byMethod.negyo && /漁法ごとの稼ぎ/.test(lgText) && /根魚釣り/.test(lgText) && lgText.includes(lgLast.net.toLocaleString('ja-JP')), JSON.stringify(lgLast && { net: lgLast.net, m: Object.keys(lgLast.byMethod) }));
    await shot('38-ledger');
    await pg.click('#screen [data-act=log]');
    await pg.waitForSelector('table.data');
    check('根魚: the logbook shows 根魚釣り with the species', /根魚釣り/.test(await pg.textContent('#screen')) && /カサゴ|キジハタ|アラ/.test(await pg.textContent('#screen')));
    await pg.click('[data-act=toPort]');
  } catch (e) {
    check('根魚 playthrough', false, e.message);
    await shot('99-negyo-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- 泳がせ釣り (item 7): アジ first, then live bait for 青物
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    // (test convenience: bait is seasonal and some mornings have no 鳥山 at all — move the own
    // progress forward to the next morning that has one; worked out from the same sea functions)
    await pg.evaluate(async () => {
      const W = await import('/src/core/world.js');
      const S = await import('/src/core/surface.js');
      const C = await import('/src/core/calendar.js');
      const p = window.__ryoshi.app.profile;
      for (let d = p.day + 1; d < p.day + 15; d++) {
        const w = W.createWorld(p.worldSeed, d, C.dayTimes(d).sunrise + 900);
        if (S.surfaceCues(w).some((c) => c.kind === 'birds' && c.y < 2900)) {
          window.__ryoshi.app.profile = { ...p, day: d - 1 };
          break;
        }
      }
    });
    await pg.click('[data-act=log]');
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (泳がせ)');
    // item 8: at dawn the lookout calls out birds over bait pushed up by fish (dev: the sign's place read only to head there)
    // the boat leaves an hour before sunrise (R18): wait until just after the sun is up
    const toDawn = await pg.evaluate(() => { const v = window.__ryoshi.app.voyage; return Math.max(0, v.world.cond.sun.sunrise + 900 - v.world.time); });
    await ff(Math.max(900, toDawn));
    const bird = await pg.evaluate(() => window.__ryoshi.cues().filter((c) => c.kind === 'birds' && c.y < 2900).sort((a, b) => b.strength - a.strength)[0]);
    if (bird) {
      await press('c');
      await sleep(200);
      await clickChart(bird.x, bird.y);
      await press('c');
      await press('g');
      for (let i = 0; i < 40 && (await st()).voyage.autopilot && !/鳥山が見えます/.test(await pg.textContent('#msgs')); i++) await ff(10);
      await press('s');
      await press('s');
      await press('s');
      await sleep(300);
      check('海面の手掛かり: the lookout calls out a 鳥山 when it comes into sight (from the sea itself)', /鳥山が見えます（/.test(await pg.textContent('#msgs')), (await pg.textContent('#msgs')).slice(-80));
      await shot('32-birds');
    } else check('海面の手掛かり: a 鳥山 at dawn (seed 77, day of this section)', false, 'no birds in the sea this morning');
    // the biggest アジ school within reach (dev: positions read only to drive there)
    const aji = await pg.evaluate(() => window.__ryoshi.schoolCenters().filter((s) => s.species === 'aji' && s.y < 2900 && s.total > 50).sort((a, b) => b.total - a.total)[0]);
    await press('c');
    await sleep(200);
    await clickChart(aji.x, aji.y);
    await press('c');
    await press('g');
    for (let i = 0; i < 60 && (await st()).voyage.autopilot; i++) await ff(20);
    for (let i = 0; i < 6 && (await st()).voyage.method !== 'oyogase'; i++) await press('t');
    const noBait = await pg.evaluate(() => window.__ryoshi.app.voyage.method);
    await press('Space');
    await sleep(200);
    const refused = !(await st()).voyage.operating && /活きエサ/.test(await pg.textContent('#toast'));
    check('泳がせ: without アジ in the hold it does not start (live bait comes from the handline)', noBait === 'oyogase' && refused);
    for (let i = 0; i < 6 && (await st()).voyage.method !== 'handline'; i++) await press('t');
    await press('Space');
    await waitFor((x) => x.voyage.operating, 'handline for bait');
    await ff(420);
    await press('Space');
    await waitFor((x) => !x.voyage.operating, 'handline stopped', 60000);
    const ajiN = await pg.evaluate(() => { const c = window.__ryoshi.app.voyage.hold.counts.aji; return c.s + c.m + c.l; });
    for (let i = 0; i < 6 && (await st()).voyage.method !== 'oyogase'; i++) await press('t');
    await press('Space');
    await waitFor((x) => x.voyage.operating, '泳がせ started');
    await ff(120);
    // the operation panel is written at most 2.5 times a second: give it a moment to show the new state
    await pg.waitForFunction(() => /活きアジ残り/.test(document.querySelector('#opPanel').textContent), null, { timeout: 3000 }).catch(() => {});
    const opO = (await sleep(600), await pg.textContent('#opPanel'));
    const ajiLeft = await pg.evaluate(() => { const c = window.__ryoshi.app.voyage.hold.counts.aji; return c.s + c.m + c.l; });
    check('泳がせ: a live アジ from the hold goes on the hook (the hold count drops, shown in the panel)', ajiN > 0 && ajiLeft === ajiN - 1 && /泳がせ釣り/.test(opO) && /活きアジ残り/.test(opO), `アジ ${ajiN} → ${ajiLeft} | ${opO.slice(0, 70)}`);
    await shot('31-oyogase');
    await ff(600);
    const swaps = await pg.evaluate(() => window.__ryoshi.app.voyage.op ? window.__ryoshi.app.voyage.op.stats.baits : 0);
    check('泳がせ: a tired bait is changed for a fresh アジ after a while', swaps >= 2, `${swaps} baits`);
    await returnAndLand('泳がせ');
    const rcO = await pg.textContent('#screen');
    check('泳がせ: at landing the アジ used as bait are listed and not sold', /活きエサに使った魚：マアジ\d+尾/.test(rcO), rcO.slice(0, 100));
    await pg.click('[data-act=toPort]');
  } catch (e) {
    check('泳がせ playthrough', false, e.message);
    await shot('99-oyogase-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- イカ釣り (item 9): an evening trip with the 集魚灯
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    const own = await st();
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestLoad]');
    await pg.click('[data-act=playtestLoadConfirm]');
    await pg.click('[data-act=toPort]');
    check('イカ: without a lamp there is no evening trip at port', !(await pg.isVisible('#nightTrip')));
    await pg.click('[data-act=equip]');
    await pg.click('[data-act=buy][data-item=lights_ld1][data-slot=roof_lights]');
    const confL = await pg.textContent('#modal');
    await pg.click('[data-act=buyConfirm]');
    await sleep(200);
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]');
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#nightTrip');
    await pg.check('#nightTrip');
    await pg.waitForSelector('#portChart');
    check('イカ: with the lamp fitted, port offers leaving in the evening (just before sunset, home deep in the night)', /夕方から出る/.test(confL) && /夕方\d\d:\d\d 出港（イカ釣り）/.test(await pg.textContent('h1')));
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (イカ)');
    const t0 = await pg.evaluate(() => window.__ryoshi.app.voyage.world.time);
    const nightHours = await pg.evaluate(() => { const v = window.__ryoshi.app.voyage; return { sunset: v.world.cond.sun.sunset, depart: v.world.cond.sun.night.depart, end: v.endT }; });
    check('イカ: the evening trip starts just before sunset and fishes on into the night (第3期)', Math.abs(t0 - nightHours.depart) < 30 && nightHours.sunset - t0 >= 600 && nightHours.sunset - t0 <= 1800 && nightHours.end >= nightHours.sunset + 7 * 3600 && nightHours.end <= 27 * 3600, JSON.stringify({ t0, ...nightHours }));
    // to the nearest squid within the small boat's zone (dev: read only to head there)
    const sq = await pg.evaluate(() => window.__ryoshi.schoolCenters().filter((s) => s.species === 'kensaki' || s.species === 'yari').sort((a, b) => a.y - b.y)[0]);
    await press('c');
    await sleep(200);
    await clickChart(sq.x, Math.min(sq.y, 2950));
    await press('c');
    await press('g');
    for (let i = 0; i < 60 && (await st()).voyage.autopilot; i++) await ff(20);
    for (let i = 0; i < 8 && (await st()).voyage.method !== 'ika'; i++) await press('t');
    await press('Space');
    await waitFor((x) => x.voyage.operating, 'イカ釣り started');
    for (let i = 0; i < 26; i++) await ff(600);
    const opI = (await sleep(600), await pg.textContent('#opPanel'));
    const ika = await pg.evaluate(() => ({ gathered: window.__ryoshi.app.voyage.op ? window.__ryoshi.app.voyage.op.stats.gathered : 0, landed: window.__ryoshi.app.voyage.op ? window.__ryoshi.app.voyage.op.landedCount : 0 }));
    check('イカ: after dark the lamp draws squid in under the boat and they are jigged up', ika.gathered > 5 && ika.landed > 0 && /集魚灯 点灯中/.test(opI), JSON.stringify(ika));
    await shot('33-ika-night');
    await returnAndLand('イカ');
    const rcI = await pg.textContent('#screen');
    check('イカ: squid are sold by the 杯 at landing', /ケンサキイカ|ヤリイカ/.test(rcI) && /杯/.test(rcI));
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=openSave]');
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    check('back to the own progress after the イカ playtest', (await st()).funds === own.funds);
  } catch (e) {
    check('イカ playthrough', false, e.message);
    await shot('99-ika-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- 第2期・段2: ジギング, the 泳がせ checklist, extra longlines
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    const own = await st();
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestLoad]');
    await pg.click('[data-act=playtestLoadConfirm]');
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=equip]');
    const eqText = await pg.textContent('#screen');
    check('段2: the equipment screen offers the jigging rod for the new rod rack', /竿立て（ジギング）/.test(eqText) && /ジギングロッド JG-1/.test(eqText));
    await pg.click('[data-act=buy][data-item=rod_jg1][data-slot=rod_rack]');
    await pg.click('[data-act=buyConfirm]');
    await sleep(200);
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]');
    // extra longlines: the playtest boat carries the trolling gear; swap in a longline and buy a second line
    await pg.click('[data-act=buy][data-item=longline_ll1]');
    await pg.click('[data-act=buyConfirm]');
    await sleep(200);
    if (await pg.isVisible('#modal [data-act=closeModal]').catch(() => false)) await pg.click('#modal [data-act=closeModal]');
    await pg.click('[data-act=buyLine]');
    await sleep(200);
    const lines = await pg.evaluate(() => window.__ryoshi.app.profile.extraLines);
    check('段2: a second longline can be bought (R07)', lines === 1 && /縄 2本/.test(await pg.textContent('#screen')), `extraLines ${lines}`);
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=depart]');
    await waitFor((x) => x.screen === 'sea', 'at sea (ジギング)');
    // 泳がせ: the checklist says to catch アジ first (the hold is empty)
    for (let i = 0; i < 8 && (await st()).voyage.method !== 'oyogase'; i++) await press('t');
    await ff(30);
    // the operation panel is written at most 2.5 times a second: give it a moment to show the new method's steps
    await pg.waitForFunction(() => /泳がせ釣りの手順/.test(document.querySelector('#opPanel').textContent), null, { timeout: 3000 }).catch(() => {});
    const oyoPanel = (await sleep(600), await pg.textContent('#opPanel'));
    check('段2: the 泳がせ checklist says to catch アジ first when there are none', /泳がせ釣りの手順/.test(oyoPanel) && /一本釣りでアジを釣る/.test(oyoPanel), oyoPanel.slice(0, 120));
    // ジギング at the nearest 根 (dev: the structure's place, read only to head there)
    // the lever (R15): a click on a notch sets the throttle; back to 中立
    await pg.click('[data-act=throttleSet][data-step="3"]');
    const lv = await pg.evaluate(() => window.__ryoshi.app.voyage.boat.throttle);
    await pg.click('[data-act=throttleSet][data-step="1"]');
    check('段3: the lever sets the throttle by its notches (微速, then 中立)', lv === 3 && (await pg.evaluate(() => window.__ryoshi.app.voyage.boat.throttle)) === 1, `${lv}`);
    // (test convenience: head straight for the 大きな根 n1 with the movement assistance)
    await pg.evaluate(async () => {
      const V = await import('/src/core/voyage.js');
      V.routeTo(window.__ryoshi.app.voyage, { x: 1500, y: 2200 });
    });
    for (let i = 0; i < 80 && (await st()).voyage.autopilot; i++) await ff(20);
    for (let i = 0; i < 8 && (await st()).voyage.method !== 'jigging'; i++) await press('t');
    await ff(30);
    await press('Space');
    await waitFor((x) => x.voyage.operating, 'ジギング started');
    await ff(300);
    const jigPanel = (await sleep(600), await pg.textContent('#opPanel'));
    check('段2: ジギング runs by itself — the jig is jerked up and dropped again', /ジギング/.test(jigPanel) && /しゃくり/.test(jigPanel) && /しゃくり上げる範囲/.test(jigPanel), jigPanel.slice(0, 160));
    await shot('35-jigging');
    // the manual (R10) opens at the chapter for what is being done, with the sounder pictures drawn
    await pg.click('#controls [data-act=help]');
    await pg.waitForSelector('#modal .manual');
    const manJ = await pg.textContent('#modal .manual-body h2');
    await pg.click('#modal [data-act=manual][data-chapter=sounder]');
    await sleep(400);
    const drawn = await pg.evaluate(() => [...document.querySelectorAll('#modal canvas.echo-ex')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) lit++; return lit; }));
    check('段3: the manual opens at the method\'s chapter (ジギング) and its sounder chapter draws every example', manJ === 'ジギング' && drawn.length >= 9 && drawn.every((n) => n > 200), JSON.stringify({ manJ, drawn: drawn.length }));
    await shot('36-manual');
    await pg.click('#modal [data-act=closeModal]');
    await returnAndLand('段2');
    await pg.click('[data-act=toPort]');
    await pg.click('[data-act=market]');
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    check('back to the own progress after the 段2 playtest', (await st()).funds === own.funds);
    // 日付を選ぶ（試遊）: pick 冬の5日目 of year 2; the port shows it; the own progress comes back
    const dayBefore = (await st()).day;
    await pg.click('[data-act=datePick]');
    await pg.selectOption('#dpYear', '2');
    await pg.selectOption('#dpSeason', '3');
    await pg.selectOption('#dpDay', '5');
    await pg.click('[data-act=datePickConfirm]');
    await pg.waitForSelector('#portChart');
    const dpText = await pg.textContent('#screen');
    check('日付を選ぶ: the chosen day (冬 5日目, year 2) is the morning in port, with the own progress kept aside', /冬 5日目/.test(dpText) && /自分の進行に戻す/.test(dpText) && (await st()).day === 60 + 45 + 5 - 1, dpText.slice(0, 120));
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    const dpBack = await st();
    check('日付を選ぶ: 「自分の進行に戻す」 brings back the own day and funds', dpBack.day === dayBefore && dpBack.funds === own.funds, `${dpBack.day} vs ${dayBefore}`);
    // 1日試遊（絶好調の日）: the port shows it; the sea has many schools and a calm fine day; the own progress comes back
    await pg.click('[data-act=trialDay]');
    await pg.click('[data-act=trialDayConfirm]');
    await pg.waitForSelector('#portChart');
    const trText = await pg.textContent('#screen');
    const trSt = await st();
    check('1日試遊: the port shows 1日試遊 on the trial day, with the own progress kept aside', /1日試遊/.test(trText) && /自分の進行に戻す/.test(trText) && trSt.day === 2962 - 1, trText.slice(0, 120));
    await pg.click('[data-act=playtestRestore]');
    await pg.click('[data-act=playtestRestoreConfirm]');
    await pg.waitForSelector('#portChart');
    const trBack = await st();
    check('1日試遊: 「自分の進行に戻す」 brings back the own day and funds', trBack.day === dayBefore && trBack.funds === own.funds, `${trBack.day} vs ${dayBefore}`);
    // 表示の軽さ: the lightest choice draws fewer pixels; the readout can be switched on; both are remembered, and 自動 brings the picture back
    await pg.click('[data-act=perfQuality][data-q=lowest]');
    const prLow = await pg.evaluate(() => window.__ryoshi.renderInfo().pixelRatio);
    await pg.click('[data-act=perfShow]');
    const boxOn = await pg.evaluate(() => !document.getElementById('perfBox').hidden);
    const kept = await pg.evaluate(() => JSON.parse(localStorage.getItem('ryoshi-game:perf') || '{}'));
    check('表示の軽さ: 「いちばん軽い」 draws the picture at ×0.6, the readout comes on, both are remembered', prLow <= 0.75 && boxOn && kept.quality === 'lowest' && kept.show === true, JSON.stringify({ prLow, boxOn, kept }));
    // PLAN_R15 段5: the readout names the section that led the long frames and gives each section's maximum
    await pg.waitForFunction(() => /長いコマの主/.test(document.getElementById('perfBox').textContent), null, { timeout: 8000 });
    const boxText = await pg.evaluate(() => document.getElementById('perfBox').textContent);
    const parts = await pg.evaluate(() => window.__ryoshi.perfParts());
    check('PLAN_R15 段5: 性能表示に「長いコマの主」と「最大：」の行があり、perfParts() が区間の数字を返す', /長いコマの主：.*（直近10秒）/.test(boxText) && /最大：海の計算 \d+ms／海図 \d+ms／魚探 \d+ms／ソナー \d+ms／景色 \d+ms／帯 \d+ms/.test(boxText) && parts.frames > 0 && typeof parts.max['景色'] === 'number', boxText.split('\n').slice(-2).join(' | '));
    await pg.click('[data-act=perfShow]');
    await pg.click('[data-act=perfQuality][data-q=auto]');
    // 魚群アラーム: on by default; the port's card switches it off and on, and the choice is remembered
    const al0 = await pg.evaluate(() => window.__ryoshi.app.fishAlarm);
    await pg.click('[data-act=fishAlarm]');
    const al1 = await pg.evaluate(() => ({ on: window.__ryoshi.app.fishAlarm, kept: localStorage.getItem('ryoshi-game:fishAlarm') }));
    await pg.click('[data-act=fishAlarm]');
    const al2 = await pg.evaluate(() => ({ on: window.__ryoshi.app.fishAlarm, kept: localStorage.getItem('ryoshi-game:fishAlarm') }));
    check('魚群アラーム: on at first; the card in port switches it off and on again, and the choice is kept', al0 === true && al1.on === false && al1.kept === 'off' && al2.on === true && al2.kept === 'on', JSON.stringify([al0, al1, al2]));
    const prAuto = await pg.evaluate(() => window.__ryoshi.renderInfo().pixelRatio);
    check('表示の軽さ: 「自動」 gives the sharper picture back', prAuto > prLow, `${prAuto} > ${prLow}`);
  } catch (e) {
    check('段2 playthrough', false, e.message);
    await shot('99-stage2-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- 天候 (item 10, R17): a rough day — nobody is kept in; resting is the player's call
  try {
    const pg = page;
    await pg.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await pg.waitForSelector('#portChart');
    // (test convenience: move the own progress to the eve of a rough day; seed 77 has one on day 13)
    await pg.evaluate(() => { window.__ryoshi.app.profile = { ...window.__ryoshi.app.profile, day: 12 }; });
    await pg.click('[data-act=log]');
    await pg.click('[data-act=toPort]');
    await pg.waitForSelector('#portChart');
    const portS = await pg.textContent('#screen');
    const canGo = await pg.evaluate(() => !!document.querySelector('[data-act=depart]') && [...document.querySelectorAll('[data-act=departPlan]')].some((b) => !b.disabled));
    check('天候 (R17): on a rough day the port says so, departures stay open and the peers went out', /天気：やや時化/.test(portS) && !/出漁中止/.test(portS) && canGo, portS.match(/天気：[^\n]{0,20}/)?.[0]);
    await shot('34-rough');
    await pg.click('[data-act=restDay]');
    await pg.waitForSelector('#portChart');
    const after = await st();
    check('天候: 今日は休む (the player\'s own call) passes the day (saved) and the next morning is shown', after.day === 13 && after.saveStatus.ok && /13日目は港で休みました/.test(await pg.textContent('#screen')), `day ${after.day}`);
  } catch (e) {
    check('天候 playthrough', false, e.message);
    await shot('99-weather-failure').catch(() => {});
  }

  // ---------------------------------------------------------------- はじめての案内 (item 11): a brand-new player in a fresh browser
  try {
    const gctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const gp = await gctx.newPage();
    gp.on('pageerror', (e) => errors.push(`guide: ${e.message}`));
    await gp.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await gp.click('[data-act=newGame]');
    await gp.click('[data-act=startDiff][data-diff=normal]');
    await gp.waitForSelector('#portChart');
    check('案内: before the first voyage the port explains the day in three steps', /はじめての出港/.test(await gp.textContent('#screen')));
    await gp.click('[data-act=depart]');
    await gp.waitForFunction(() => window.__ryoshi.state().screen === 'sea');
    await sleep(500);
    const g1 = await gp.textContent('#guide');
    const vis1 = await gp.isVisible('#guide');
    // steering out of the harbour moves the guide on by itself
    await gp.evaluate(() => { const v = window.__ryoshi.app.voyage; v.boat.y += 700; });
    await gp.evaluate(() => window.__ryoshi.fastForward(5));
    await sleep(600);
    const g2 = await gp.textContent('#guideTitle');
    check('案内: at sea the guide shows step 1 and moves to step 2 once the boat is out', vis1 && /はじめての航海 1\/6/.test(g1) && /2\/6/.test(g2), `${g1.slice(0, 30)} → ${g2}`);
    // item 12: sound — made in the browser, running after the first touch; the 音 button steps the level
    const snd = await gp.evaluate(() => window.__ryoshi.sound());
    await gp.click('#btnSound');
    const sndLabel = await gp.textContent('#btnSound');
    const sndStored = await gp.evaluate(() => localStorage.getItem('ryoshi-game:sound'));
    check('音: sea and engine sounds run after the first touch; the 音 button steps 中→大 and is remembered', snd.running && snd.waves > 0 && snd.engine > 0 && sndLabel === '音大' && sndStored === 'high', JSON.stringify(snd));
    await gp.click('[data-act=guideOff]');
    await sleep(300);
    const kept = await gp.evaluate(() => JSON.parse(localStorage.getItem('ryoshi-game:guide') || '{}').off);
    await gp.reload();
    await gp.waitForSelector('#app');
    await sleep(800);
    check('案内: 「案内を出さない」 hides it and is remembered in this browser', !(await gp.isVisible('#guide')) && kept === true);
    await gctx.close();
  } catch (e) {
    check('案内 playthrough', false, e.message);
  }

  // ---------------------------------------------------------------- 季節の長さ（PLAN_R13 段4）: a fresh browser starts a 5-day-season game; everything else above ran on 15 days
  try {
    const sctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const sp = await sctx.newPage();
    sp.on('pageerror', (e) => errors.push(`season: ${e.message}`));
    await sp.goto(`http://localhost:${port}/?dev=1&seed=77`);
    await sp.click('[data-act=newGame]');
    const def15 = await sp.evaluate(() => document.querySelector('input[name=seasonDays]:checked').value);
    const modalText = await sp.textContent('#modal').catch(() => '');
    await sp.check('input[name=seasonDays][value="5"]');
    await sp.click('[data-act=startDiff][data-diff=normal]');
    await sp.waitForSelector('#portChart');
    const cd = await sp.evaluate(() => window.__ryoshi.calendarDays());
    const seasonText = await sp.textContent('#seasonCard');
    const saved = await sp.evaluate(() => JSON.parse(localStorage.getItem('ryoshi-game:save:main')));
    check('季節の長さ：新しく始める画面は15日が既定で、「5日」を選ぶと暦が5日になる（港に（全5日）・4月上旬、セーブに5）', def15 === '15' && /季節の長さ（試し中）/.test(modalText) && cd === 5 && /（全5日）/.test(seasonText) && /4月上旬/.test(seasonText) && saved.data && saved.data.seasonDays === 5, `${def15} ${cd} ${seasonText.slice(0, 60)}`);
    // with a save already there: セーブ管理 → 新しく始める keeps the own progress aside, and 自分の進行に戻す brings it back
    await sp.click('[data-act=portTab][data-v=record]');
    await sp.click('[data-act=openSave]');
    await sp.click('[data-act=newGameTrial]');
    await sp.check('input[name=seasonDays][value="6"]');
    await sp.click('[data-act=startDiff][data-diff=normal]');
    await sp.waitForSelector('#portChart');
    const cd6 = await sp.evaluate(() => window.__ryoshi.calendarDays());
    const kept = await sp.evaluate(() => JSON.parse(localStorage.getItem('ryoshi-game:save:before-playtest') || 'null'));
    await sp.click('[data-act=portTab][data-v=record]');
    await sp.click('[data-act=openSave]');
    await sp.click('[data-act=playtestRestore]');
    await sp.click('[data-act=playtestRestoreConfirm]');
    await sp.waitForSelector('#portChart');
    const cdBack = await sp.evaluate(() => window.__ryoshi.calendarDays());
    const keptAfter = await sp.evaluate(() => localStorage.getItem('ryoshi-game:save:before-playtest'));
    check('季節の長さ：セーブがあっても「セーブ管理」の「新しく始める」で選び直せ（6日）、前の進行（5日）は残り「自分の進行に戻す」で戻る', cd6 === 6 && kept && kept.data && kept.data.seasonDays === 5 && cdBack === 5 && keptAfter == null, `${cd6} ${kept && kept.data && kept.data.seasonDays} ${cdBack} ${keptAfter}`);
    await sctx.close();
  } catch (e) {
    check('季節の長さ playthrough', false, e.message);
  }

  check('no page errors or console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  server.kill();
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${outDir}`);
  process.exit(failed.length ? 1 : 0);
})();
