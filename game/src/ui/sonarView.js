// The sonar picture: seen from above, bow up, the boat in the middle (PLAN_R16 段2).
// What is drawn is the slant distance along the beam's cone, so the picture is not a map: see core/sonar.js.
// The colours are the sixteen steps of a real sonar's picture (no blending between steps), the cells show as blocks, and
// the screen carries what such a screen carries: range rings, bearing marks, the figures of the settings, a colour scale,
// a side view of the beam (the tilt against the seabed) and, on a PC, a reading under the mouse.
// Reads v.sonar only (built by the simulation one sector per step).
import { isShown } from './shown.js';
import { canvasDpr } from './canvasDpr.js';
import { SONAR_BEAMS, SONAR_BINS, sonarTurnSeconds, sonarPointInfo } from '../core/sonar.js';

/** The sixteen colours, weakest (0, the background) to strongest (15, red-brown). A cell's value 0..255 is one of them (value >> 4). */
export const SONAR_COLORS = ['#04102a', '#0a2a6e', '#1450b4', '#1e82dc', '#28b4dc', '#28c8a0', '#3cc850', '#96dc3c', '#e6e632', '#f0b428', '#f08228', '#eb5028', '#dc2828', '#b41e1e', '#8c1a14', '#701410'];
/** Which of the sixteen colours a cell value (0..255) has. */
export const sonarLevel = (value) => Math.max(0, Math.min(15, value >> 4));

// the sonar colours as one 32-bit pixel each, for every cell value (little-endian: alpha, blue, green, red)
const LUT32 = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  const hex = SONAR_COLORS[sonarLevel(i)];
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  LUT32[i] = (255 << 24) | (b << 16) | (g << 8) | r;
}

// Which sonar cell (beam x bin) each pixel of the picture shows (-1 outside the circle). The picture is always the same
// shape, so this is worked out once, not with atan2 and hypot on every pixel of every redraw.
export const SONAR_PICTURE_N = 320;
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

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const TEXT = '#d7f2ff';
const BEAM = '#9fffc8';
const rad = (deg) => (deg * Math.PI) / 180;

let off = null;
let img = null;
let img32 = null;

/** A number for the range rings: whole when it is whole, one decimal otherwise. */
const fmtNum = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
/** Seconds for a turn: one decimal (27 and 13.5), whole from 100 s. */
const fmtSecs = (x) => (x >= 100 ? String(Math.round(x)) : fmtNum(Math.round(x * 10) / 10));

/** The side view of the beam: the sea surface along the top, the seabed under the boat, and the wedge of the beam between. */
function drawTiltFigure(ctx, sonar, depth, bx, by) {
  const w = 52;
  const h = 40;
  ctx.fillStyle = 'rgba(4,16,42,0.7)';
  ctx.fillRect(bx, by, w, h);
  const top = by + 2; // the sea surface
  const sx = 48 / sonar.range;
  const meters = Math.max(20, (depth || 0) * 1.25);
  const sy = 36 / meters;
  const x0 = bx + 2;
  const bottomY = top + Math.min(36, (depth || 0) * sy);
  // the beam: its two edges (tilt ± half the vertical width) run out to the range; the seabed cuts it off
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, top, w, Math.max(0, bottomY - top));
  ctx.clip();
  const edge = (deg) => [x0 + Math.cos(rad(deg)) * sonar.range * sx, top + Math.sin(rad(deg)) * sonar.range * sy];
  const [ex1, ey1] = edge(sonar.tilt - sonar.beamV / 2);
  const [ex2, ey2] = edge(sonar.tilt + sonar.beamV / 2);
  ctx.fillStyle = 'rgba(159,255,200,0.25)';
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.fill();
  const [mx, my] = edge(sonar.tilt);
  ctx.strokeStyle = BEAM;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(mx, my);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; // the surface
  ctx.beginPath();
  ctx.moveTo(bx, top + 0.5);
  ctx.lineTo(bx + w, top + 0.5);
  ctx.stroke();
  ctx.strokeStyle = '#c8a060'; // the seabed
  ctx.beginPath();
  ctx.moveTo(bx, bottomY + 0.5);
  ctx.lineTo(bx + w, bottomY + 0.5);
  ctx.stroke();
  ctx.fillStyle = '#fff'; // the boat
  ctx.beginPath();
  ctx.moveTo(x0 - 3, top - 1);
  ctx.lineTo(x0 + 3, top - 1);
  ctx.lineTo(x0, top + 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
}

/**
 * marks: [{x, y}] in world coordinates (shown as small triangles).
 * opts: { depth: the water depth under the boat (m), cursor: {x, y} of the mouse over the picture (canvas pixels) or null }.
 */
export function drawSonar(canvas, sonar, boat, marks = [], opts = {}) {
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
  ctx.imageSmoothingEnabled = false; // the cells show as blocks, as on the instrument
  ctx.drawImage(off, cx - R, cy - R, 2 * R, 2 * R);
  const small = W < 180; // a phone: only the range and the tilt are written

  // range rings (four, dotted) with the distance on the second and the last
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (R * i) / 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `9px ${MONO}`;
  ctx.textAlign = 'right';
  for (const i of [2, 4]) {
    const f = (R * i) / 4 * Math.SQRT1_2;
    ctx.fillText(`${fmtNum((sonar.range * i) / 4)}${i === 4 ? 'm' : ''}`, cx + f - 2, cy - f + 11);
  }
  // bearing marks inside the rim: 10° short, 30° longer; 90 / 180 / 270 written when there is room
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (let d = 0; d < 360; d += 10) {
    const len = d % 30 === 0 ? 6 : 3;
    const sa = Math.sin(rad(d));
    const ca = Math.cos(rad(d));
    ctx.beginPath();
    ctx.moveTo(cx + sa * R, cy - ca * R);
    ctx.lineTo(cx + sa * (R - len), cy - ca * (R - len));
    ctx.stroke();
  }
  if (R >= 110) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textAlign = 'center';
    for (const d of [90, 180, 270]) ctx.fillText(String(d), cx + Math.sin(rad(d)) * (R - 17), cy - Math.cos(rad(d)) * (R - 17) + 3);
  }
  // the bow line
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy - R);
  ctx.stroke();
  // the edges of a narrowed sector
  if (sonar.sector < 360) {
    ctx.strokeStyle = 'rgba(159,255,200,0.5)';
    const half = sonar.sector / 2;
    for (const d of [sonar.train * (360 / SONAR_BEAMS) - half, sonar.train * (360 / SONAR_BEAMS) + half]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(rad(d)) * R, cy - Math.cos(rad(d)) * R);
      ctx.stroke();
    }
  }
  // where the beam looks now (the middle of the next sector): a small triangle on the rim, pointing in
  {
    const a = rad((sonar.beam + sonar.stepDeg / 12) * (360 / SONAR_BEAMS));
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    ctx.fillStyle = BEAM;
    ctx.beginPath();
    ctx.moveTo(cx + ux * (R - 6), cy + uy * (R - 6));
    ctx.lineTo(cx + ux * R - uy * 3, cy + uy * R + ux * 3);
    ctx.lineTo(cx + ux * R + uy * 3, cy + uy * R - ux * 3);
    ctx.fill();
  }
  // marks within range (the picture shows the slant distance)
  ctx.fillStyle = '#ffe14d';
  for (const m of marks) {
    const dxw = m.x - boat.x;
    const dyw = m.y - boat.y;
    const d = Math.hypot(dxw, dyw) / Math.cos(rad(sonar.tilt));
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

  // the corners: settings (left), sweep (right), colour scale and the tilt figure (below)
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = TEXT;
  ctx.textAlign = 'left';
  const left = [`R ${sonar.range}m`, `T ${sonar.tilt}°`];
  if (!small) left.push(`G ${sonar.gainStep}`);
  left.forEach((t, i) => ctx.fillText(t, 4, 12 + i * 12));
  if (!small) {
    ctx.textAlign = 'right';
    [`刻 ${sonar.stepDeg}°`, sonar.sector >= 360 ? '全周' : sonar.sector >= 168 ? '半周' : '扇形', `${fmtSecs(sonarTurnSeconds(sonar))}秒`].forEach((t, i) => ctx.fillText(t, W - 4, 12 + i * 12));
    // the colour scale: strongest at the top
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = SONAR_COLORS[15 - i];
      ctx.fillRect(W - 4 - 6, H - 6 - 48 + i * 3, 6, 3);
    }
    drawTiltFigure(ctx, sonar, opts.depth, 4, H - 4 - 40);
  }

  // the reading under the mouse
  const cur = opts.cursor;
  if (cur && Math.hypot(cur.x - cx, cur.y - cy) <= R) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cur.x - 4, cur.y);
    ctx.lineTo(cur.x + 4, cur.y);
    ctx.moveTo(cur.x, cur.y - 4);
    ctx.lineTo(cur.x, cur.y + 4);
    ctx.stroke();
    const info = sonarPointInfo(sonar, (Math.hypot(cur.x - cx, cur.y - cy) / R) * sonar.range);
    const rel = Math.atan2(cur.x - cx, -(cur.y - cy));
    const text = `斜 ${Math.round(info.slant)}m　水平 ${Math.round(info.ground)}m　深 ${Math.round(info.depth)}m　${rel >= 0 ? '右' : '左'} ${Math.round((Math.abs(rel) * 180) / Math.PI)}°`;
    ctx.font = `10px ${MONO}`;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(4,16,42,0.8)';
    ctx.fillRect(cx - tw / 2 - 4, H - 6 - 11, tw + 8, 14);
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, H - 6);
  }
}

/** Bearing from the bow and slant distance (m) of a tap on the sonar picture. */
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
