// Renders the sounder history (newest ping at the right edge).
// Reads obs.cols only; drawing or hiding the panel never affects pings.
import { isShown } from './shown.js';
import { canvasDpr } from './canvasDpr.js';
import { INST_COLORS, INST_LUT32 as LUT32 } from './instColors.js';
import { sounderLayout, scaleStep, gainLut, zoomWindow, bzTopOf, zoomStep, SOUNDER_SET_DEFAULT, BOTTOM_COLORS, shownBottom } from './sounderLogic.js';
import { BOTTOM_NAMES } from '../core/bottom.js';

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const BAND_ROWS = 7; // the bottom-type band: one dark row, then six rows of the type's colour
const hexPixel = (hex) => (255 << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16);
const BAND_DARK = hexPixel('#04102a');
const BAND_PX = BOTTOM_COLORS.map(hexPixel);

export function createSounderView(canvas) {
  let autoRange = 40; // what the automatic range shows (it follows the depth, with hysteresis)
  const shown = { range: 40, shift: 0, pxPerCol: 1, viewX0: 0 }; // what the last picture showed, for hit()
  let lutGain = -1;
  let lut = null; // the gain table of the setting now
  let img = null;
  let img32 = null;
  let off = null;
  const drawn = { valid: false, ping: 0, sig: '', last: null }; // what the offscreen picture shows now
  function chooseRange(bottom, cap = 100) {
    // down to the deepest the sounder can see (the sea reaches about 200 m in the far trench)
    const want = Math.max(20, Math.min(cap, Math.ceil((bottom + 8) / 10) * 10));
    if (want > autoRange || want < autoRange - 10) autoRange = want; // hysteresis
    return autoRange;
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
    const autoR = chooseRange(last ? last.bottom : 30, last ? Math.round(last.bins.length * last.binSize) : 100);
    // the knobs (they change this picture only; the recorded columns are as they were)
    const set = opts.set || SOUNDER_SET_DEFAULT;
    const manual = set.rangeMode === 'manual';
    const r = manual ? set.range : autoR;
    const shift = manual ? set.shift : 0;
    const pxPerCol = set.speed; // picture pixels per ping column: ×1 one, ×2 two, ×0.5 every other column
    if (lutGain !== set.gain) {
      lut = gainLut(set.gain);
      lutGain = set.gain;
    }
    // the picture is one pane, or two halves: a zoom (zoom left, the usual picture right) or both frequencies (low left, high right).
    // Each pane has its own columns; a low-frequency column is one a second, so it is drawn twice as wide to show the same time.
    const zoomOn = !opts.fit && set.zoom !== 'off';
    const hasLow = !opts.fit && !!opts.hasLow;
    const freq = zoomOn || !hasLow ? 'main' : set.freq;
    const lowCols = hasLow ? obs.low || [] : [];
    const zw = Math.floor((plotW - 1) / 2);
    const mkPane = (x0, w, src, mult, zoom = false) => ({ x0, w, cols: src, mult, zoom });
    let panes;
    if (zoomOn) panes = [mkPane(0, zw, cols, 1, true), mkPane(zw + 1, plotW - zw - 1, cols, 1)];
    else if (freq === 'dual') panes = [mkPane(0, zw, lowCols, 2), mkPane(zw + 1, plotW - zw - 1, cols, 1)];
    else if (freq === 'low') panes = [mkPane(0, plotW, lowCols, 2)];
    else panes = [mkPane(0, plotW, cols, 1)];
    const zoomPane = zoomOn ? panes[0] : null;
    const view = panes[panes.length - 1];
    const plain = !zoomOn && freq === 'main';
    shown.range = r;
    shown.shift = shift;
    shown.pxPerCol = opts.fit ? plotW / Math.max(1, cols.length) : pxPerCol * view.mult;
    shown.viewX0 = view.x0;
    shown.noHit = freq === 'low'; // (the low frequency's picture picks nothing: a layer is chosen on the high frequency's)
    // the column shown at pixel column c of a pane
    const colAt = (c, p) => {
      const src = p.cols;
      const colIdx = opts.fit ? Math.floor(((c - p.x0) * src.length) / p.w) : src.length - 1 - Math.floor((p.x0 + p.w - 1 - c) / (pxPerCol * p.mult));
      return colIdx >= 0 ? src[colIdx] : null;
    };
    // the bottom zoom's window is one for all columns: the middle of the bottoms in view
    let bzTop = 0;
    if (zoomOn && set.zoom === 'bz') {
      const bottoms = [];
      for (let c = 0; c < zw; c++) {
        const col = colAt(c, zoomPane);
        if (col) bottoms.push(col.bottom);
      }
      bzTop = bzTopOf(bottoms, set.span);
    }
    // only the pings that arrived since the last picture are painted: the rest of the picture slides left
    const px32 = img32;
    const bandOn = !!opts.bottomId && plotH > BAND_ROWS + 4;
    // the bottom-type band: the picture's lowest rows of this pixel column (inside the picture, so it scrolls and splits with it)
    const paintBand = (c, col) => {
      const bt = col ? shownBottom(col) : -1;
      const y0 = plotH - BAND_ROWS;
      px32[y0 * plotW + c] = BAND_DARK;
      const px = bt >= 0 ? BAND_PX[bt] : BAND_DARK;
      for (let yPx = y0 + 1; yPx < plotH; yPx++) px32[yPx * plotW + c] = px;
    };
    const paintCol = (c, col, top, bottom) => {
      paintCol1(c, col, top, bottom);
      if (bandOn) paintBand(c, col);
    };
    const paintCol1 = (c, col, top, bottom) => {
      if (!col) {
        const v0 = LUT32[0];
        for (let yPx = 0; yPx < plotH; yPx++) px32[yPx * plotW + c] = v0;
        return;
      }
      const bins = col.bins;
      const nb = bins.length;
      const depthSpan = bottom - top;
      const step = depthSpan / plotH / col.binSize;
      const base = top / col.binSize;
      for (let yPx = 0; yPx < plotH; yPx++) {
        const bi = Math.floor(base + (yPx + 0.5) * step);
        px32[yPx * plotW + c] = LUT32[bi >= 0 && bi < nb ? lut[bins[bi]] : 0];
      }
      if (set.wl) {
        // the white line: the first 0.4 m under the bottom, at least one pixel
        const y0 = Math.max(0, Math.floor(((col.bottom - top) / depthSpan) * plotH));
        const y1 = Math.min(plotH, Math.max(y0 + 1, Math.ceil(((col.bottom + 0.4 - top) / depthSpan) * plotH)));
        for (let yPx = y0; yPx < y1; yPx++) px32[yPx * plotW + c] = 0xffffffff;
      }
    };
    const paintView = (c) => paintCol(c, colAt(c, view), shift, shift + r);
    const fresh = obs.pingCount - drawn.ping;
    const sig = `${plotW}x${plotH}|${r}|${shift}|${set.gain}|${set.wl}|${bandOn ? 1 : 0}`;
    const slide = !opts.fit && plain && pxPerCol === 1 && drawn.valid && drawn.sig === sig && fresh >= 0 && fresh < plotW && fresh <= cols.length;
    const nShown = opts.fit ? cols.length : Math.min(view.cols.length, Math.ceil(view.w / (pxPerCol * view.mult)));
    const secondsShown = Math.round(nShown * 0.5 * (opts.fit ? 1 : view.mult));
    if (slide && (fresh > 0 || drawn.last === last)) {
      if (fresh > 0) {
        for (let yPx = 0; yPx < plotH; yPx++) px32.copyWithin(yPx * plotW, yPx * plotW + fresh, (yPx + 1) * plotW);
        for (let c = plotW - fresh; c < plotW; c++) paintView(c);
      }
    } else {
      for (const p of panes) {
        for (let c = p.x0; c < p.x0 + p.w; c++) {
          const col = colAt(c, p);
          if (p.zoom) {
            const win = col ? zoomWindow(set.zoom, col, set, bzTop) : { top: 0, bottom: 1 };
            paintCol(c, col, win.top, win.bottom);
          } else paintCol(c, col, shift, shift + r);
        }
      }
      if (panes.length === 2) {
        const sepPx = (255 << 24) | (102 << 16) | (74 << 8) | 58; // #3a4a66
        for (let yPx = 0; yPx < plotH; yPx++) px32[yPx * plotW + panes[0].w] = sepPx;
      }
    }
    drawn.valid = !opts.fit && plain && pxPerCol === 1;
    drawn.ping = obs.pingCount;
    drawn.sig = sig;
    drawn.last = last;
    off.getContext('2d').putImageData(img, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05122b';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.drawImage(off, plotX, plotY, plotW, plotH);
    ctx.font = `10px ${MONO}`;
    ctx.textBaseline = 'alphabetic';
    if (L.header) {
      // the band of figures on top
      ctx.fillStyle = '#0a1830';
      ctx.fillRect(0, 0, cssW, L.header);
      ctx.fillStyle = '#d7f2ff';
      ctx.textAlign = 'left';
      let tx = 6;
      const rText = `R ${shift > 0 ? `${shift}-${shift + r}m` : `${r}m`}${manual ? ' 手' : ''}`;
      const freqTexts = freq === 'dual' ? [opts.freqLow || '', opts.freqLabel || ''] : [(freq === 'low' ? opts.freqLow : opts.freqLabel) || ''];
      const bt = bandOn && view.cols.length ? shownBottom(view.cols[view.cols.length - 1]) : -1;
      for (const t of [...freqTexts, rText, `G ${set.gain}`, `送 ×${set.speed}`, bt >= 0 ? `底 ${BOTTOM_NAMES[bt]}` : '']) {
        if (!t) continue;
        ctx.fillText(t, tx, 10);
        tx += ctx.measureText(t).width + 10;
      }
      if (zoomOn) {
        const zt = set.zoom === 'bl' ? `BL ${set.span}m` : set.zoom === 'bz' ? `BZ ${set.span}m` : `MZ ${set.mz}-${set.mz + set.span}m`;
        ctx.textAlign = 'right';
        ctx.fillText(zt, cssW - 6, 10);
        ctx.textAlign = 'left';
      }
      // minute marks: white and dark in turn every 30 s of the ping times
      for (const pane of panes) {
        let runStart = pane.x0;
        let runSlot = null;
        const end = pane.x0 + pane.w;
        for (let c = pane.x0; c <= end; c++) {
          const col = c < end ? colAt(c, pane) : null;
          const slot = col ? Math.floor(col.t / 30) : null;
          if (slot !== runSlot || c === end) {
            if (runSlot !== null) {
              ctx.fillStyle = runSlot % 2 === 0 ? '#e8eef4' : '#26364e';
              ctx.fillRect(plotX + runStart, L.header, c - runStart, L.minute);
            }
            runStart = c;
            runSlot = slot;
          }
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
      const aCol = view.cols[view.cols.length - 1]; // (the newest ping of the picture on the right: the low frequency's in a low-only picture)
      if (aCol) {
        const nb = aCol.bins.length;
        const step = r / plotH / aCol.binSize;
        const base = shift / aCol.binSize;
        for (let yPx = 0; yPx < plotH; yPx++) {
          const bi = Math.floor(base + (yPx + 0.5) * step);
          const v = bi >= 0 && bi < nb ? lut[aCol.bins[bi]] : 0;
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
    for (let d = (Math.floor(shift / stepM) + 1) * stepM; d <= shift + r + 1e-9; d += stepM) {
      const y = plotY + ((d - shift) / r) * plotH;
      ctx.fillRect(sx, y - 0.5, 5, 1);
      ctx.fillText(`${d}`, sx + 7, Math.min(cssH - 2, y + 3));
    }
    if (zoomOn) {
      // the zoom side's own scale (on its left edge) and, beside the usual scale, the stretch the zoom shows
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'left';
      const label = (txt, y) => {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(plotX, y - 0.5, 4, 1);
        ctx.strokeStyle = 'rgba(4,16,42,0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText(txt, plotX + 6, y + 3);
        ctx.lineWidth = 1;
        ctx.fillText(txt, plotX + 6, y + 3);
      };
      if (set.zoom === 'bl') {
        // metres above the bottom: the bottom is the flat line at 5/6 of the height
        for (const k of [0, set.span / 2, set.span]) label(`${k}`, plotY + ((set.span - k) / (set.span * 1.2)) * plotH);
      } else {
        const win = set.zoom === 'bz' ? zoomWindow('bz', null, set, bzTop) : zoomWindow('mz', null, set);
        const zs = zoomStep(set.span);
        for (let d = Math.ceil(win.top / zs) * zs; d <= win.bottom + 1e-9; d += zs) label(`${d}`, plotY + ((d - win.top) / (win.bottom - win.top)) * plotH);
        const y0 = Math.max(plotY, plotY + ((win.top - shift) / r) * plotH);
        const y1 = Math.min(plotY + plotH, plotY + ((win.bottom - shift) / r) * plotH);
        if (y1 > y0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 3, y0, 2, y1 - y0);
        }
      }
      ctx.lineWidth = 1;
    }
    if (freq === 'dual') {
      // the two pictures' names over each (under the 反応 figures, which sit in the top corner of the right one)
      ctx.font = `bold 10px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.lineWidth = 3;
      for (const [p, t] of [[panes[0], opts.freqLow], [panes[1], opts.freqLabel]]) {
        if (!t) continue;
        ctx.strokeStyle = 'rgba(4,16,42,0.85)';
        ctx.strokeText(t, plotX + p.x0 + 4, plotY + 31);
        ctx.fillStyle = '#d7f2ff';
        ctx.fillText(t, plotX + p.x0 + 4, plotY + 31);
      }
      ctx.lineWidth = 1;
    }
    // tana marker (where the automatic rig is fishing)
    ctx.font = '10px sans-serif';
    const pr = plotX + plotW; // the picture's right edge
    if (opts.lines) {
      for (const l of opts.lines) {
        if (l.phase === 'idle' || l.phase === 'prep' || l.phase === 'unhook') continue;
        const y = plotY + ((l.depth - shift) / r) * plotH;
        if (y < plotY - 5 || y > plotY + plotH + 5) continue; // (shifted out of the picture)
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(pr - 1, y);
        ctx.lineTo(pr - 9, y - 5);
        ctx.lineTo(pr - 9, y + 5);
        ctx.fill();
        if (l.tana != null) {
          const ty = plotY + ((l.tana - shift) / r) * plotH;
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(pr - 60, ty);
          ctx.lineTo(pr - 10, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          if (pr - 84 > plotX + view.x0 + 2) ctx.fillText('タナ', pr - 84, ty + 3);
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
    ctx.fillText(`← ${secondsShown}秒`, pr - 4, cssH - 5);
    // ES-2: the depth of the echo layer as numbers (from what the sounder shows)
    if (opts.readout && cols.length && freq !== 'low') {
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
      let txt = top != null ? `反応 ${top.toFixed(0)}〜${bot.toFixed(0)}m・底から${Math.max(0, bottom - bot).toFixed(0)}m` : '反応なし';
      let w = ctx.measureText(txt).width + 10;
      if (zoomOn && w > view.w - 6) {
        // the usual side is only half as wide: the short form
        ctx.font = 'bold 10px sans-serif';
        txt = top != null ? `${top.toFixed(0)}〜${bot.toFixed(0)}m 底${Math.max(0, bottom - bot).toFixed(0)}m` : '反応なし';
        w = ctx.measureText(txt).width + 10;
      }
      // top right, clear of the depth readout and of the bottom echo
      const x0 = Math.max(plotX + view.x0 + 3, pr - w - 4);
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
    if (shown.noHit || qx < shown.viewX0 || qx >= plotW || qy < 0 || qy >= plotH) return null; // (the zoom side picks nothing)
    const cols = obs.cols;
    const idx = cols.length - 1 - Math.floor((plotW - 1 - Math.floor(qx)) / shown.pxPerCol);
    const col = cols[idx];
    if (!col) return null;
    return { col, depth: shown.shift + (qy / plotH) * shown.range };
  }
  /** The range the automatic mode shows now (the buttons step from it when the player takes the range by hand). */
  function autoRangeNow() {
    return autoRange;
  }
  return { draw, hit, autoRange: autoRangeNow };
}
