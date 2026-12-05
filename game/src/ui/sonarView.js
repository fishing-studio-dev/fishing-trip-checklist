// The sonar picture: seen from above, bow up, the boat in the middle.
// Reads v.sonar only (built by the simulation one bearing per step).
import { isShown } from './shown.js';
import { canvasDpr } from './canvasDpr.js';
import { SONAR_BEAMS, SONAR_BINS, sonarTurnSeconds } from '../core/sonar.js';

const STOPS = [
  [0.0, [6, 20, 44]],
  [0.12, [20, 60, 140]],
  [0.3, [40, 150, 200]],
  [0.5, [80, 210, 110]],
  [0.7, [240, 220, 60]],
  [0.85, [245, 130, 40]],
  [1.0, [220, 40, 40]],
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

// the sonar colours as one 32-bit pixel each (little-endian: alpha, blue, green, red)
const LUT32 = new Uint32Array(256);
for (let i = 0; i < 256; i++) LUT32[i] = (255 << 24) | (LUT[i * 3 + 2] << 16) | (LUT[i * 3 + 1] << 8) | LUT[i * 3];

// Which sonar cell (beam x bin) each pixel of the picture shows (-1 outside the circle). The picture is always the same
// shape, so this is worked out once, not with atan2 and hypot on every pixel of every redraw.
export const SONAR_PICTURE_N = 160;
export const PIXEL_INDEX = new Int32Array(SONAR_PICTURE_N * SONAR_PICTURE_N);
{
  const N = SONAR_PICTURE_N;
  const c = N / 2;
  for (let py = 0; py < N; py++) {
    for (let px = 0; px < N; px++) {
      const dx = px + 0.5 - c;
      const dy = py + 0.5 - c;
      const r = Math.hypot(dx, dy) / c;
      if (r > 1) {
        PIXEL_INDEX[py * N + px] = -1;
        continue;
      }
      let ang = Math.atan2(dx, -dy); // from the bow, clockwise
      if (ang < 0) ang += Math.PI * 2;
      const b = Math.floor((ang / (Math.PI * 2)) * SONAR_BEAMS) % SONAR_BEAMS;
      const k = Math.min(SONAR_BINS - 1, Math.floor(r * SONAR_BINS));
      PIXEL_INDEX[py * N + px] = b * SONAR_BINS + k;
    }
  }
}

let off = null;
let img = null;
let img32 = null;

/** marks: [{x, y}] in world coordinates (shown as small triangles). */
export function drawSonar(canvas, sonar, boat, marks = []) {
  if (!isShown(canvas)) return; // not on screen (display:none): its size would read as 0
  const dpr = canvasDpr();
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const N = SONAR_PICTURE_N; // picture resolution
  if (!off) {
    off = document.createElement('canvas');
    off.width = N;
    off.height = N;
    img = off.getContext('2d').createImageData(N, N);
    img32 = new Uint32Array(img.data.buffer);
  }
  const data = sonar.data;
  for (let p = 0; p < PIXEL_INDEX.length; p++) {
    const ix = PIXEL_INDEX[p];
    img32[p] = ix < 0 ? 0 : LUT32[data[ix]];
  }
  off.getContext('2d').putImageData(img, 0, 0);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const R = Math.min(W, H) / 2 - 2;
  const cx = W / 2;
  const cy = H / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, cx - R, cy - R, 2 * R, 2 * R);
  // range rings and the bow line
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (const f of [1 / 3, 2 / 3, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - R);
  ctx.stroke();
  // the turning beam: the middle of the sector that is looked at next
  const sweep = ((sonar.beam + sonar.stepDeg / 12) / SONAR_BEAMS) * Math.PI * 2;
  ctx.strokeStyle = 'rgba(160,255,200,0.8)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(sweep) * R, cy - Math.cos(sweep) * R);
  ctx.stroke();
  // marks within range
  ctx.fillStyle = '#ffe14d';
  for (const m of marks) {
    const dxw = m.x - boat.x;
    const dyw = m.y - boat.y;
    const d = Math.hypot(dxw, dyw) / Math.cos((sonar.tilt * Math.PI) / 180); // the picture shows the slant distance
    if (d > sonar.range) continue;
    const a = Math.atan2(dxw, dyw) - boat.heading;
    const sx = cx + Math.sin(a) * (d / sonar.range) * R;
    const sy = cy - Math.cos(a) * (d / sonar.range) * R;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5);
    ctx.lineTo(sx + 4, sy + 3);
    ctx.lineTo(sx - 4, sy + 3);
    ctx.fill();
  }
  // the boat
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 4, cy + 5);
  ctx.lineTo(cx - 4, cy + 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${sonar.range}m`, cx + 3, cy - R + 11);
  ctx.fillText(`1周${sonarTurnSeconds(sonar).toFixed(1)}秒（×1）`, 4, H - 4);
  ctx.textAlign = 'right';
  ctx.fillText('タップで印', W - 4, H - 4);
}

/** Bearing from the bow and distance (m) of a tap on the sonar picture. */
export function sonarTap(canvas, sonar, px, py) {
  const W = canvas.clientWidth || canvas.width;
  const H = canvas.clientHeight || canvas.height;
  const R = Math.min(W, H) / 2 - 2;
  const dx = px - W / 2;
  const dy = py - H / 2;
  const r = Math.hypot(dx, dy);
  if (r > R) return null;
  return { rel: Math.atan2(dx, -dy), dist: (r / R) * sonar.range };
}
