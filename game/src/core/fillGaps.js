// 自作海底図（1ビームの測深）: fill the cells between sounded lines.
// A cell with no sounding gets a depth only when it lies BETWEEN sounded cells: along one of four axes (east–west,
// north–south and the two diagonals) there is a sounded cell on each side, no more than FILL_GAP cells apart. Its depth is the
// straight line between the two (the nearer pair counts more when several axes have one). Nothing is made up beyond the lines.
// depth: Float32Array(bw * bh), NaN = not sounded. Returns { depth, guess } — new arrays; guess[k] = 1 where the depth was filled in.
export const FILL_GAP = 9; // cells: sounded lines up to 90 m apart are joined into a surface
const FAR = 255;
// the eight directions, in pairs of opposites: [di, dj] and its length in cells
const DIRS = [
  [1, 0], [-1, 0],
  [0, 1], [0, -1],
  [1, 1], [-1, -1],
  [1, -1], [-1, 1],
];
const LEN = [1, 1, Math.SQRT2, Math.SQRT2];

/** steps[k] = how many steps from cell k, going (di, dj), to the nearest sounded cell (0 on a sounded cell, FAR when there is none). */
function stepsTo(depth, bw, bh, di, dj) {
  const steps = new Uint8Array(bw * bh);
  // visit each cell after the next one along (di, dj)
  const iFrom = di > 0 ? bw - 1 : 0;
  const iStep = di > 0 ? -1 : 1;
  const jFrom = dj > 0 ? bh - 1 : 0;
  const jStep = dj > 0 ? -1 : 1;
  for (let jn = 0, j = jFrom; jn < bh; jn++, j += jStep) {
    for (let n = 0, i = iFrom; n < bw; n++, i += iStep) {
      const k = j * bw + i;
      if (!Number.isNaN(depth[k])) {
        steps[k] = 0;
        continue;
      }
      const ii = i + di;
      const jj = j + dj;
      const next = ii < 0 || jj < 0 || ii >= bw || jj >= bh ? FAR : steps[jj * bw + ii];
      steps[k] = next >= FAR - 1 ? FAR : next + 1;
    }
  }
  return steps;
}

export function fillGaps(depth, bw, bh, gap = FILL_GAP) {
  const out = new Float32Array(depth);
  const guess = new Uint8Array(depth.length);
  const steps = DIRS.map(([di, dj]) => stepsTo(depth, bw, bh, di, dj));
  for (let k = 0; k < depth.length; k++) {
    if (!Number.isNaN(depth[k])) continue;
    let sw = 0;
    let sd = 0;
    for (let ax = 0; ax < 4; ax++) {
      const a = steps[2 * ax][k];
      const b = steps[2 * ax + 1][k];
      if (a + b > gap) continue; // (FAR on either side is over the gap too)
      const [di, dj] = DIRS[2 * ax];
      const va = depth[k + (dj * bw + di) * a];
      const vb = depth[k - (dj * bw + di) * b];
      const w = 1 / ((a + b) * LEN[ax]);
      sw += w;
      sd += (w * (va * b + vb * a)) / (a + b);
    }
    if (!sw) continue;
    out[k] = sd / sw;
    guess[k] = 1;
  }
  return { depth: out, guess };
}
