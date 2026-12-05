// 底質 (bottom type): mud / sand / gravel / rock. A pure function of the place — the seabed, never the fish.
// Rock is exactly bottomIsRocky (the fishing's snags and cut lines use that). アカアマダイ live on mud and シロアマダイ on sand,
// so their grounds are mud and sand; there is more mud without them on the deep flats.
import { depthAt, structureAt, rockAt, mudNoise } from './sea.js';
import { AMADAI_GROUNDS } from './season.js';
import { BOTTOM_RULE } from './data.js';

export const BOTTOM = { MUD: 0, SAND: 1, GRAVEL: 2, ROCK: 3 };
export const BOTTOM_NAMES = ['泥', '砂', '礫', '岩'];

export function bottomTypeAt(x, y) {
  const rock = rockAt(x, y);
  if (rock > BOTTOM_RULE.rock || structureAt(x, y)) return BOTTOM.ROCK;
  for (const g of AMADAI_GROUNDS) {
    const r = BOTTOM_RULE.groundK * g.spread;
    const dx = x - g.x;
    const dy = y - g.y;
    if (dx * dx + dy * dy < r * r) return g.species === 'akaamadai' ? BOTTOM.MUD : BOTTOM.SAND;
  }
  if (rock > BOTTOM_RULE.gravel) return BOTTOM.GRAVEL;
  // away from the grounds: patches of mud on the deep flats, fewer and smaller as it shoals (none above about 40 m)
  const shoal = Math.max(0, (BOTTOM_RULE.mudDepth - depthAt(x, y)) / BOTTOM_RULE.mudFade);
  return mudNoise(x, y) > BOTTOM_RULE.mudNoise + shoal ? BOTTOM.MUD : BOTTOM.SAND;
}
