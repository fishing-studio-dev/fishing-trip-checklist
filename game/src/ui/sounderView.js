// Renders the sounder history (newest ping at the right edge).
// Reads obs.cols only; drawing or hiding the panel never affects pings.
import { isShown } from './shown.js';
import { canvasDpr } from './canvasDpr.js';
import { INST_COLORS, INST_LUT32 as LUT32 } from './instColors.js';
import { sounderLayout, scaleStep } from './sounderLogic.js';

const MONO = 'ui-monospace, Menlo, Consolas, monospace';

export function createSounderView(canvas) {
  let range = 40;
  let img = null;
  let img32 = null;
  let off = null;
  const drawn = { valid: false, ping: 0, w: 0, h: 0, r: 0, last: null }; // what the offscreen picture shows now
  function chooseRange(bottom, cap = 100) {
    // down to the deepest the sounder can see (the sea reaches about 200 m in the far trench)
    const want = Math.max(20, Math.min(cap, Math.ceil((bottom + 8) / 10) * 10));
    if (want > range || want < range - 10) range = want; // hysteresis
    return range;
  }
  function draw(obs, opts = {}) {
    if (!isShown(canvas)) return; // not on screen (display:none): its size would read as 0
    const dpr = canvasDpr();
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cols = obs.cols;
    const L = sounderLayout(cssW, cssH);
    const { plotW, plotH, plotX, plotY } = L;
    if (!off || off.width !== plotW || off.height !== plotH) {
      off = document.createElement('canvas');
      off.width = plotW;
      off.height = plotH;
      img = off.getContext('2d').createImageData(plotW, plotH);
      img32 = new Uint32Array(img.data.buffer);
      drawn.valid = false;
    }
    const last = cols[cols.length - 1];
    const r = chooseRange(last ? last.bottom : 30, last ? Math.round(last.bins.length * last.binSize) : 100);
    // only the pings that arrived since the last picture are painted: the rest of the picture slides left
    const px32 = img32;
    const paintCol = (c, col) => {
      if (!col) {
        const v0 = LUT32[0];
        for (let yPx = 0; yPx < plotH; yPx++) px32[yPx * plotW + c] = v0;
        return;
      }
      const bins = col.bins;
      const nb = bins.length;
      const step = r / plotH / col.binSize;
      for (let yPx = 0; yPx < plotH; yPx++) {
        const bi = Math.floor((yPx + 0.5) * step);
        px32[yPx * plotW + c] = LUT32[bi < nb ? bins[bi] : 0];
      }
    };
    const fresh = obs.pingCount - drawn.ping;
    const slide = !opts.fit && drawn.valid && drawn.w === plotW && drawn.h === plotH && drawn.r === r && fresh >= 0 && fresh < plotW && fresh <= cols.length;
    const n = opts.fit ? cols.length : Math.min(cols.length, plotW);
    if (slide && (fresh > 0 || drawn.last === last)) {
      if (fresh > 0) {
        for (let yPx = 0; yPx < plotH; yPx++) px32.copyWithin(yPx * plotW, yPx * plotW + fresh, (yPx + 1) * plotW);
        for (let c = plotW - fresh; c < plotW; c++) paintCol(c, cols[cols.length - plotW + c] || null);
      }
    } else {
      for (let c = 0; c < plotW; c++) {
        const colIdx = opts.fit ? Math.floor((c * cols.length) / plotW) : cols.length - plotW + c;
        paintCol(c, colIdx >= 0 ? cols[colIdx] : null);
      }
    }
    drawn.valid = !opts.fit;
    drawn.ping = obs.pingCount;
    drawn.w = plotW;
    drawn.h = plotH;
    drawn.r = r;
    drawn.last = last;
    off.getContext('2d').putImageData(img, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05122b';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.drawImage(off, plotX, plotY, plotW, plotH);
    // the column shown at each pixel column of the picture (for the minute marks and the A-scope)
    const colAt = (c) => {
      const colIdx = opts.fit ? Math.floor((c * cols.length) / plotW) : cols.length - plotW + c;
      return colIdx >= 0 ? cols[colIdx] : null;
    };
    ctx.font = `10px ${MONO}`;
    ctx.textBaseline = 'alphabetic';
    if (L.header) {
      // the band of figures on top
      ctx.fillStyle = '#0a1830';
      ctx.fillRect(0, 0, cssW, L.header);
      ctx.fillStyle = '#d7f2ff';
      ctx.textAlign = 'left';
      let tx = 6;
      for (const t of [opts.freqLabel || '', `R ${r}m`, 'G 5', '送 ×1']) {
        if (!t) continue;
        ctx.fillText(t, tx, 10);
        tx += ctx.measureText(t).width + 10;
      }
      // minute marks: white and dark in turn every 30 s of the ping times
      let runStart = 0;
      let runSlot = null;
      for (let c = 0; c <= plotW; c++) {
        const col = c < plotW ? colAt(c) : null;
        const slot = col ? Math.floor(col.t / 30) : null;
        if (slot !== runSlot || c === plotW) {
          if (runSlot !== null) {
            ctx.fillStyle = runSlot % 2 === 0 ? '#e8eef4' : '#26364e';
            ctx.fillRect(plotX + runStart, L.header, c - runStart, L.minute);
          }
          runStart = c;
          runSlot = slot;
        }
      }
      // the transmit line
      ctx.fillStyle = INST_COLORS[14];
      ctx.fillRect(plotX, plotY, plotW, 2);
      // colour bar: the sixteen steps, strongest on top
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = INST_COLORS[15 - i];
        ctx.fillRect(0, plotY + 8 + i * 6, 6, 6);
      }
      // A-scope: this ping alone, a bar per depth as long as the echo is strong
      const ax = plotX + plotW;
      ctx.fillStyle = '#04102a';
      ctx.fillRect(ax, plotY, L.ascope, plotH);
      ctx.fillStyle = '#3a4a66';
      ctx.fillRect(ax, plotY, 1, plotH);
      if (last) {
        const nb = last.bins.length;
        const step = r / plotH / last.binSize;
        for (let yPx = 0; yPx < plotH; yPx++) {
          const bi = Math.floor((yPx + 0.5) * step);
          const v = bi < nb ? last.bins[bi] : 0;
          if (v < 8) continue;
          ctx.fillStyle = INST_COLORS[Math.min(15, v >> 4)];
          ctx.fillRect(ax + 1, plotY + yPx, Math.max(1, Math.round((v / 255) * 20)), 1);
        }
      }
    }
    // depth scale
    const sx = plotX + plotW + L.ascope;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'left';
    const stepM = scaleStep(r);
    for (let d = stepM; d <= r; d += stepM) {
      const y = plotY + (d / r) * plotH;
      ctx.fillRect(sx, y - 0.5, 5, 1);
      ctx.fillText(`${d}`, sx + 7, Math.min(cssH - 2, y + 3));
    }
    // tana marker (where the automatic rig is fishing)
    ctx.font = '10px sans-serif';
    const pr = plotX + plotW; // the picture's right edge
    if (opts.lines) {
      for (const l of opts.lines) {
        if (l.phase === 'idle' || l.phase === 'prep' || l.phase === 'unhook') continue;
        const y = plotY + (l.depth / r) * plotH;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(pr - 1, y);
        ctx.lineTo(pr - 9, y - 5);
        ctx.lineTo(pr - 9, y + 5);
        ctx.fill();
        if (l.tana != null) {
          const ty = plotY + (l.tana / r) * plotH;
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(pr - 60, ty);
          ctx.lineTo(pr - 10, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillText('タナ', pr - 84, ty + 3);
        }
      }
    }
    // readouts: the depth under the keel (bottom left) with the water temperature, and the span of the picture
    {
      const dTxt = last ? `${last.bottom.toFixed(1)}m` : '--.-m';
      const tTxt = opts.waterTemp != null ? `水温 ${opts.waterTemp.toFixed(1)}℃` : '';
      ctx.font = 'bold 20px sans-serif';
      const w = Math.max(ctx.measureText(dTxt).width, 56) + 12;
      const hh = tTxt ? 44 : 30;
      const x0 = plotX + 4;
      const y0 = cssH - 6 - hh;
      ctx.fillStyle = 'rgba(4,16,42,0.7)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x0, y0, w, hh, 4);
      else ctx.rect(x0, y0, w, hh);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.fillText(dTxt, x0 + 6, cssH - (tTxt ? 26 : 12));
      if (tTxt) {
        ctx.font = '10px sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillText(tTxt, x0 + 6, cssH - 12);
      }
    }
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.textAlign = 'right';
    ctx.fillText(`← ${Math.round(n / 2)}秒`, pr - 4, cssH - 5);
    // ES-2: the depth of the echo layer as numbers (from what the sounder shows)
    if (opts.readout && cols.length) {
      let top = null;
      let bot = null;
      let bottom = last.bottom;
      for (const col of cols.slice(-6)) {
        for (let i = 0; i < col.bins.length; i++) {
          const z = (i + 0.5) * col.binSize;
          if (z < 2.5 || z > col.bottom - 0.4) continue;
          if (col.bins[i] >= 40) {
            top = top == null ? z : Math.min(top, z);
            bot = bot == null ? z : Math.max(bot, z);
          }
        }
        bottom = Math.min(bottom, col.bottom);
      }
      ctx.textAlign = 'left';
      ctx.font = 'bold 11px sans-serif';
      const txt = top != null ? `反応 ${top.toFixed(0)}〜${bot.toFixed(0)}m・底から${Math.max(0, bottom - bot).toFixed(0)}m` : '反応なし';
      const w = ctx.measureText(txt).width + 10;
      // top right, clear of the depth readout and of the bottom echo
      const x0 = Math.max(plotX + 4, pr - w - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x0, plotY + 4, w, 16);
      ctx.fillStyle = top != null ? '#ffe680' : 'rgba(255,255,255,0.6)';
      ctx.fillText(txt, x0 + 5, plotY + 16);
    }
  }
  /**
   * Which ping column and depth a point on the picture shows (same layout as
   * draw, newest at the right edge). Null outside the picture or the history.
   */
  function hit(obs, px, py) {
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    const { plotW, plotH, plotX, plotY } = sounderLayout(cssW, cssH);
    const qx = px - plotX;
    const qy = py - plotY;
    if (qx < 0 || qx >= plotW || qy < 0 || qy >= plotH) return null;
    const cols = obs.cols;
    const col = cols[cols.length - plotW + Math.floor(qx)];
    if (!col) return null;
    return { col, depth: (qy / plotH) * range };
  }
  return { draw, hit };
}
