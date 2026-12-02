// Where a frame goes on a phone-like screen (Pixel 7 landscape) with the heaviest gear, the CPU slowed 4x (about a phone):
// node tools/perfbreakdown.cjs [op1|op4|sail]   → busy ms in 10 s and the inclusive ms of each big task (see docs/PLAN_PERF.md).
// Headless Chromium draws without a GPU: the GPU side is not in these numbers, and the picture quality drops by itself.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const port = 8380 + Math.floor(Math.random() * 50);
  const server = spawn(process.execPath, [require('path').join(__dirname, 'serve.mjs'), String(port)], { stdio: 'ignore' });
  await sleep(600);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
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

  // PERF_QUALITY=auto|light|lowest picks the 表示の軽さ
  await page.addInitScript((q) => { localStorage.setItem('ryoshi-game:perf', JSON.stringify({ quality: q, show: true })); }, process.env.PERF_QUALITY || 'auto');
  await page.goto(`http://localhost:${port}/?dev=1&seed=77${process.env.PERF_URL || ''}`); // PERF_URL='&chartdev=0&chartcache=0' etc.
  await page.click('[data-act=newGame]'); await page.click('[data-act=startDiff][data-diff=easy]');
  await page.waitForSelector('#portChart');
  await page.click('[data-act=market]'); await page.click('[data-act=playtestLoad]'); await page.click('[data-act=playtestLoadConfirm]');
  await page.click('[data-act=boatQuote][data-offer=used_cruiser_a]'); await page.click('[data-act=buyBoatConfirm]'); await page.click('[data-act=closeModal]');
  await page.click('[data-act=equip]');
  for (const [item, slot] of [['sonar_cs1', 'hull_sonar'], ['sounder_sv1', 'helm_sounder'], ['reel_electric', 'port_reel']]) {
    await page.click(`[data-act=buy][data-item=${item}][data-slot=${slot}]`).catch(() => {});
    await page.click('[data-act=buyConfirm]').catch(() => {}); await sleep(200);
    if (await page.isVisible('#modal [data-act=closeModal]').catch(() => false)) await page.click('#modal [data-act=closeModal]');
  }
  await page.click('[data-act=toPort]'); await page.click('[data-act=depart]');
  await page.waitForFunction(() => window.__ryoshi.state().screen === 'sea');
  await page.click('[data-act=guideOff]').catch(() => {});
  await page.evaluate(() => { const b = window.__ryoshi.app.voyage.boat; b.x = 2000; b.y = 26500; });
  await page.evaluate(() => window.__ryoshi.fastForward(20));
  const mode = process.argv[2] || 'op1';
  if (mode.startsWith('op')) { await page.keyboard.press('Space'); await sleep(1000); }
  if (mode === 'op4') await page.keyboard.press('3');
  if (mode === 'sail') { await page.evaluate(() => { window.__ryoshi.app.voyage.boat.throttle = 4; }); }
  if (process.env.PERF_BIG) { await page.keyboard.press('c'); await sleep(300); } // PERF_BIG=1: the enlarged chart open
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await sleep(3000);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 300 });
  const cs0 = await page.evaluate(() => ({ ...window.__ryoshi.chartStats() }));
  const g0 = await page.evaluate(() => window.__ryoshi.app.voyage.world.time);
  await cdp.send('Profiler.start');
  await sleep(10000);
  const g1 = await page.evaluate(() => window.__ryoshi.app.voyage.world.time);
  const { profile } = await cdp.send('Profiler.stop');
  const cs1 = await page.evaluate(() => ({ ...window.__ryoshi.chartStats() }));
  console.log(`chart in 10 s: map layer painted ${cs1.back - cs0.back} times (${(cs1.backMs - cs0.backMs).toFixed(0)} ms), front ${cs1.front - cs0.front} times (${(cs1.frontMs - cs0.frontMs).toFixed(0)} ms)`);
  const box = await page.textContent('#perfBox');
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const incl = new Map(); const self = new Map(); let total = 0;
  const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`;
  profile.samples.forEach((id, i) => {
    const dt = profile.timeDeltas[i]; const n = nodes.get(id);
    if (n.callFrame.functionName === '(idle)' || n.callFrame.functionName === '(program)') return;
    total += dt; self.set(key(n), (self.get(key(n)) || 0) + dt);
    const seen = new Set(); let cur = id;
    while (cur != null) { const k = key(nodes.get(cur)); if (!seen.has(k)) { incl.set(k, (incl.get(k) || 0) + dt); seen.add(k); } cur = parent.get(cur); }
  });
  console.log('mode', mode, '| perfBox:', box.replace(/\n/g, ' / '));
  console.log('busy (not idle) ms in 10 s:', (total / 1000).toFixed(0), '| game seconds done in 10 s:', (g1 - g0).toFixed(0), '(asked for', (mode === 'op4' ? 600 : mode === 'op1' ? 150 : 60) * 1, '; the simulation is held to a slice of each frame, so at ×4 this is what shows how far it keeps up)');
  const want = ['frame main.js', 'advanceVoyage', 'stepVoyage', 'updateHud ', 'updateHudStatic', 'layoutHudNow', 'drawChart', 'draw sounderView', 'drawSideView', 'drawSonar', 'render scene3d', 'bathyCanvas', 'updateGuide', 'saveVoyageNow', 'perfSample', 'chartReports', 'sound', 'stepSonar', 'pingColumn', 'sideColumn', 'stepOperation', 'consumeEvents', '(garbage collector)'];
  const rows = [...incl.entries()].filter(([k]) => want.some((w) => k.startsWith(w) || k.includes(w)));
  rows.sort((a, b) => b[1] - a[1]);
  for (const [k, v] of rows.slice(0, 26)) console.log(`${(v / 1000).toFixed(0).padStart(6)} ms ${((v / total) * 100).toFixed(0).padStart(3)}%  ${k}`);
  console.log('--- top self');
  for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16)) console.log(`${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`);
  await browser.close(); server.kill();
})();
