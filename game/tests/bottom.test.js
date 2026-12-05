// The seabed's type (PLAN_R16C 段1): mud / sand / gravel / rock, a function of the place only. Rock is exactly the old
// bottomIsRocky (the fishing's snags use it); the amadai grounds are mud (アカ) and sand (シロ).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, markDeparture } from '../src/core/profile.js';
import { createVoyage } from '../src/core/voyage.js';
import { pingColumn } from '../src/core/sounder.js';
import { bottomIsRocky, isLand } from '../src/core/sea.js';
import { bottomTypeAt, BOTTOM, BOTTOM_NAMES } from '../src/core/bottom.js';
import { AMADAI_GROUNDS } from '../src/core/season.js';
import { EQUIPMENT } from '../src/core/data.js';
import { CALM } from './helpers.js';

const NOW = '2026-11-23T00:00:00.000Z';

test('rock is exactly bottomIsRocky at every point', () => {
  let n = 0;
  for (let x = -10400; x <= 13400; x += 131) {
    for (let y = 100; y <= 36000; y += 137) {
      assert.equal(bottomTypeAt(x, y) === BOTTOM.ROCK, bottomIsRocky(x, y), `${x},${y}`);
      n++;
    }
  }
  assert.ok(n > 40000);
});

test('known places have the type they should', () => {
  assert.equal(bottomTypeAt(1050, 3450), BOTTOM.MUD);
  assert.equal(bottomTypeAt(1150, 1550), BOTTOM.SAND);
  assert.equal(bottomTypeAt(-600, 14800), BOTTOM.MUD);
  assert.equal(bottomTypeAt(2330, 2050), BOTTOM.ROCK);
  assert.equal(bottomTypeAt(1300, 1050), BOTTOM.ROCK);
  assert.equal(bottomTypeAt(1500, 600), BOTTOM.SAND);
  assert.equal(bottomTypeAt(-8950, 1900), BOTTOM.GRAVEL);
  assert.deepEqual(BOTTOM_NAMES, ['泥', '砂', '礫', '岩']);
});

test('the amadai grounds: アカ is on mud, シロ on sand', () => {
  for (const g of AMADAI_GROUNDS) assert.equal(bottomTypeAt(g.x, g.y), g.species === 'akaamadai' ? BOTTOM.MUD : BOTTOM.SAND, g.id);
});

function shares(x0, x1, y0, y1, step) {
  const c = [0, 0, 0, 0];
  let n = 0;
  for (let x = x0; x <= x1; x += step) {
    for (let y = y0; y <= y1; y += step) {
      if (isLand(x, y)) continue;
      c[bottomTypeAt(x, y)]++;
      n++;
    }
  }
  return c.map((k) => (100 * k) / n);
}

test('the shares of each type, near the port and over the whole sea', () => {
  const near = shares(-1500, 7500, 0, 6000, 15);
  assert.ok(near[0] >= 18 && near[0] <= 28, `mud near ${near[0]}`);
  assert.ok(near[3] >= 1 && near[3] <= 3, `rock near ${near[3]}`);
  const all = shares(-10400, 13400, 100, 36000, 60);
  assert.ok(all[0] >= 16.6 && all[0] <= 22.6, `mud ${all[0]}`);
  assert.ok(all[1] >= 38.7 && all[1] <= 44.7, `sand ${all[1]}`);
  assert.ok(all[2] >= 5.3 && all[2] <= 11.3, `gravel ${all[2]}`);
  assert.ok(all[3] >= 27.3 && all[3] <= 33.3, `rock ${all[3]}`);
});

function seabedVoyage() {
  const p = createProfile({ worldSeed: 5, now: NOW });
  p.boat.model = 'cruiser_2';
  p.boat.slots.helm_sounder = { uid: 'x1', itemId: 'sounder_es2' };
  const dep = markDeparture(p, NOW);
  const v = createVoyage(dep, { scenario: { conditions: CALM, schools: [] }, start: { x: 1500, y: 1500, heading: 0 } });
  v.world.time = 8 * 3600;
  return v;
}

test('the sounder column shows the seabed: mud thin and faint, rock thick with a long tail; the column carries the type', () => {
  const v = seabedVoyage();
  const spec = EQUIPMENT.sounder_es2.sounder;
  const at = (x, y) => {
    const col = pingColumn(v.world, x, y, spec, 4);
    return { col, tail: col.bins[Math.floor((col.bottomCenter + 2.2) / col.binSize)] };
  };
  const mud = at(1050, 3450);
  const sand = at(1150, 1550);
  const rock = at(2330, 2050);
  assert.ok(mud.tail < 80, `mud tail ${mud.tail}`);
  assert.ok(sand.tail >= 110 && sand.tail <= 160, `sand tail ${sand.tail}`);
  assert.equal(rock.tail, 255);
  assert.deepEqual([mud.col.bt, sand.col.bt, rock.col.bt], [0, 1, 3]);
});
