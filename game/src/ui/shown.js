// Is a canvas on screen (not display:none)? Asking the browser (getClientRects) in the middle of a frame lays the page out on the
// spot whenever the HUD was just written; a ResizeObserver says the same thing without that cost (a hidden element is 0 x 0).
const state = new WeakMap();

export function isShown(canvas) {
  let s = state.get(canvas);
  if (!s) {
    s = { shown: canvas.getClientRects().length > 0, observed: false };
    state.set(canvas, s);
    if (typeof window.ResizeObserver !== 'undefined') {
      new window.ResizeObserver((entries) => {
        for (const e of entries) s.shown = e.contentRect.width > 0 && e.contentRect.height > 0;
      }).observe(canvas);
      s.observed = true;
    }
  }
  return s.observed ? s.shown : canvas.getClientRects().length > 0;
}
