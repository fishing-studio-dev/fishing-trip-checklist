// The simulation's cost with the heaviest gear (side-view sounder, sonar, four electric reels, a deckhand):
// node tools/simbench.mjs [day=38] [method=handline] [x=2000] [y=26500]
// Prints ms per 0.1 s step (the UI runs 150 steps a second when operating at ×1, 600 at ×4).
import { createProfile, markDeparture } from '../src/core/profile.js';
import * as V from '../src/core/voyage.js';
import { PROGRESSION } from '../src/core/data.js';

export function fullGearVoyage({ day = 38, method = 'handline', x = 2000, y = 26500, seed = 77 } = {}) {
  const p = createProfile({ worldSeed: seed, now: '2026-11-30T00:00:00Z' });
  p.day = day - 1;
  for (const k of Object.keys(p.methods)) p.methods[k].xp = PROGRESSION.xpTable[8];
  p.boat.model = 'cruiser_2';
  const slots = { helm_sounder: 'sounder_sv1', starboard_reel: 'reel_electric', port_reel: 'reel_electric', bow_starboard_reel: 'reel_electric', bow_port_reel: 'reel_electric', stern_troll: null, deck_longline: null, starboard_hauler: null, hull_sonar: 'sonar_cs1', roof_lights: null };
  let n = 0;
  p.boat.slots = Object.fromEntries(Object.entries(slots).map(([k, id]) => [k, id ? { uid: `b${++n}`, itemId: id } : null]));
  const dep = markDeparture(p, '2026-11-30T00:00:00Z', null, { crew: 1 });
  const v = V.createVoyage(dep, { radio: [] });
  v.viewScale = 15; // the value of an operating scene (without it the sonar would turn 15 times too often in the measure)
  v.boat.x = x;
  v.boat.y = y;
  V.setMethod(v, method);
  V.advanceVoyage(v, 20);
  const ok = V.startOperation(v).ok;
  return { v, ok };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [day, method, x, y] = process.argv.slice(2);
  const { v, ok } = fullGearVoyage({ day: Number(day || 38), method: method || 'handline', x: Number(x || 2000), y: Number(y || 26500) });
  V.advanceVoyage(v, 60); // warm up
  const t0 = performance.now();
  V.advanceVoyage(v, 600);
  const ms = performance.now() - t0;
  console.log(`${method || 'handline'} day ${day || 38} operating ${ok}: ${(ms / 6000).toFixed(3)} ms per step (600 game-s in ${ms.toFixed(0)} ms)`);
}
