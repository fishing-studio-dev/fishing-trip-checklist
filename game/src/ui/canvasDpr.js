// How sharp the 2D instruments (chart, sounder, side view, sonar) are drawn: the device's pixel ratio, up to a cap.
// A phone's ratio is 2.6-3: drawing four times the pixels of a small chart and sending them to the screen every few frames
// is a cost nobody sees; the sea view has its own, adapting resolution (main.js). The cap follows the 表示の軽さ choice.
let cap = 1.5;

export function setCanvasDprCap(n) {
  cap = n;
}

export function canvasDpr() {
  return Math.min(window.devicePixelRatio || 1, cap);
}
