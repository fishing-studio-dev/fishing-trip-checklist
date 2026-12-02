// Is a canvas on screen (not display:none)? Asking the browser (getClientRects) in the middle of a frame lays the page out on the
// spot whenever the HUD was just written; a ResizeObserver says the same thing without that cost (a hidden element is 0 x 0).
const state = new WeakMap();

export function isShown(canvas) {
  let s = state.get(canvas);
  if (!s) {
    s = { shown: canvas.getClientRects().length > 0, observed: false, w: 0, h: 0, ver: 0 };
    state.set(canvas, s);
    if (typeof window.ResizeObserver !== 'undefined') {
      new window.ResizeObserver((entries) => {
        for (const e of entries) {
          s.shown = e.contentRect.width > 0 && e.contentRect.height > 0;
          s.w = e.contentRect.width;
          s.h = e.contentRect.height;
          s.ver++;
        }
      }).observe(canvas);
      s.observed = true;
    }
  }
  return s.observed ? s.shown : canvas.getClientRects().length > 0;
}

/** The size of a canvas (CSS pixels) without asking the browser to lay the page out: from the ResizeObserver (null until it has reported). */
export function observedSize(canvas) {
  const s = state.get(canvas);
  return s && s.observed && s.ver > 0 ? { w: s.w, h: s.h, ver: s.ver } : null;
}
