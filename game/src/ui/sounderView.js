// Renders the sounder history (newest ping at the right edge).
// Reads obs.cols only; drawing or hiding the panel never affects pings.
import { isShown } from './shown.js';
import { canvasDpr } from './canvasDpr.js';

const STOPS = [
  [0.0, [7, 23, 53]],
  [0.08, [18, 52, 128]],
  [0.2, [40, 120, 210]],
  [0.35, [60, 190, 120]],
  [0.5, [230, 220, 60]],
  [0.7, [245, 140, 40]],
  [0.86, [220, 50, 40]],
  [1.0, [130, 30, 30]],
];
const LUT = new Uint8Array(256 * 3);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  let k = 0;
  while (k < STOPS.length - 2 && v > STOPS[k + 1][0]) k++;
  const [a, ca] = STOPS[k];
  const [b, cb] = STOPS[k + 1];
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  for (let c = 0; c < 3; c++) LUT[i * 3 + c] = Math.round(ca[c] + (cb[c] - ca[c]) * t);
}

// the same colours as one 32-bit pixel each (little-endian: alpha, blue, green, red)
const LUT32 = new Uint32Array(256);
for (let i = 0; i < 256; i++) LUT32[i] = (255 << 24) | (LUT[i * 3 + 2] << 16) | (LUT[i * 3 + 1] << 8) | LUT[i * 3];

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
    const plotW = Math.max(60, Math.floor(cssW - 34));
    const plotH = Math.floor(cssH);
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
    ctx.drawImage(off, 0, 0, plotW, plotH);
    // depth scale
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    for (let d = 10; d <= r; d += 10) {
      const y = (d / r) * plotH;
      ctx.fillRect(plotW, y - 0.5, 5, 1);
      ctx.fillText(`${d}`, plotW + 7, Math.min(plotH - 2, y + 3));
    }
    // tana marker (where the automatic rig is fishing)
    if (opts.lines) {
      for (const l of opts.lines) {
        if (l.phase === 'idle' || l.phase === 'prep' || l.phase === 'unhook') continue;
        const y = (l.depth / r) * plotH;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(plotW - 1, y);
        ctx.lineTo(plotW - 9, y - 5);
        ctx.lineTo(plotW - 9, y + 5);
        ctx.fill();
        if (l.tana != null) {
          const ty = (l.tana / r) * plotH;
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(plotW - 60, ty);
          ctx.lineTo(plotW - 10, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillText('タナ', plotW - 84, ty + 3);
        }
      }
    }
    // readouts
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(last ? `${last.bottom.toFixed(1)}m` : '--.-m', 6, 20);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(`レンジ ${r}m`, 6, 34);
    if (opts.waterTemp != null) ctx.fillText(`水温 ${opts.waterTemp.toFixed(1)}℃`, 6, 47);
    ctx.textAlign = 'right';
    ctx.fillText(`← ${Math.round(n / 2)}秒`, plotW - 4, plotH - 5);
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
      const x0 = Math.max(4, plotW - w - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x0, 4, w, 16);
      ctx.fillStyle = top != null ? '#ffe680' : 'rgba(255,255,255,0.6)';
      ctx.fillText(txt, x0 + 5, 16);
    }
  }
  /**
   * Which ping column and depth a point on the picture shows (same layout as
   * draw, newest at the right edge). Null outside the picture or the history.
   */
  function hit(obs, px, py) {
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    const plotW = Math.max(60, Math.floor(cssW - 34));
    if (px < 0 || px >= plotW || py < 0 || py >= cssH) return null;
    const cols = obs.cols;
    const col = cols[cols.length - plotW + Math.floor(px)];
    if (!col) return null;
    return { col, depth: (py / Math.floor(cssH)) * range };
  }
  return { draw, hit };
}
