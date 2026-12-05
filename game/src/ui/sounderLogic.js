// The sounder screen's pure parts (no DOM): where things sit on the picture, the scale steps, and (PLAN_R16B 段2 on) the
// settings and their commands. Everything here only changes how the picture is drawn; nothing reaches the simulation.

/** Narrower than this the picture keeps its old plain layout (no header band, colour bar or A-scope): phones. */
export const SOUNDER_WIDE = 220;

/**
 * Where the parts of the sounder canvas sit (css px). PC (220 px or wider): a header band of figures on top, a strip of
 * minute marks under it, a colour bar down the left edge, the picture, the A-scope (this ping alone) and the depth scale
 * on the right. Narrow: just the picture and the scale.
 */
export function sounderLayout(cssW, cssH) {
  const wide = cssW >= SOUNDER_WIDE;
  const L = wide
    ? { header: 14, minute: 3, bar: 8, ascope: 22, scale: 34 }
    : { header: 0, minute: 0, bar: 0, ascope: 0, scale: 34 };
  L.plotX = L.bar;
  L.plotY = L.header + L.minute;
  L.plotW = Math.max(60, Math.floor(cssW - L.bar - L.ascope - L.scale));
  L.plotH = Math.max(1, Math.floor(cssH - L.plotY));
  return L;
}

/** The depth scale's step (m): 10 up to a 60 m range, 20 up to 120 m, 50 beyond. */
export function scaleStep(range) {
  return range <= 60 ? 10 : range <= 120 ? 20 : 50;
}
