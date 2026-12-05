// The side-view strip of a mapping sounder: port on the left, starboard on
// the right, newest line at the top (a waterfall). Reads obs.side only.
import { isShown } from './shown.js';
import { canvasDpr } from './canvasDpr.js';
import { INST_LUT32 } from './instColors.js';

/**
 * Which stored line and across-track offset a point on the picture shows
 * (same layout as drawSideView). Null outside the lines drawn so far.
 */
export function sideViewHit(canvas, side, px, py, range = 60) {
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  const rows = side || [];
  const r = Math.floor(py / (H / 240));
  if (r < 0 || r >= rows.length || px < 0 || px > W) return null;
  const row = rows[rows.length - 1 - r];
  if (row.x == null) return null;
  return { row, offset: -range + (px / W) * 2 * range };
}

export function drawSideView(canvas, side, range = 60) {
  if (!isShown(canvas)) return; // not on screen (display:none): its size would read as 0
  const dpr = canvasDpr();
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const rows = side || [];
  const n = rows.length ? rows[0].vals.length : 1;
  const off = document.createElement('canvas');
  off.width = n;
  off.height = Math.max(1, rows.length);
  const octx = off.getContext('2d');
  if (rows.length) {
    const img = octx.createImageData(n, rows.length);
    const px32 = new Uint32Array(img.data.buffer);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[rows.length - 1 - r]; // newest at the top
      for (let k = 0; k < n; k++) px32[r * n + k] = INST_LUT32[row.vals[k]];
    }
    octx.putImageData(img, 0, 0);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#04102a';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  // keep the time scale fixed: one line per pixel row at most
  const h = Math.min(H, rows.length * (H / 240));
  if (rows.length) ctx.drawImage(off, 0, 0, W, h);
  // the boat's track (centre) and the distance marks
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`左舷 ${range}m`, 4, H - 5);
  ctx.textAlign = 'right';
  ctx.fillText(`右舷 ${range}m`, W - 4, H - 5);
  ctx.textAlign = 'center';
  ctx.fillText('船', W / 2, 11);
  ctx.textAlign = 'left';
  ctx.fillText('↓ 過去', 4, 12);
  ctx.textAlign = 'right';
  ctx.fillText('タップで印', W - 4, 12);
}
