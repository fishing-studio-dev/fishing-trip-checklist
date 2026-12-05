// 測った水深の描き直し: recordDepth notes which 64-cell chart tiles changed (the chart redraws only those).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDepth, takeDirty, tilesTouched, CHART_TILE, NX, I0, cellIndex } from '../src/core/bathy.js';

const xy = (i, j) => [(i - I0) * 10 + 5, j * 10 + 5]; // the middle of cell (i, j)

test('a new depth marks its tile; the same depth again marks nothing; the marks are handed out once', () => {
  const cells = {};
  assert.deepEqual(takeDirty(cells), []);
  recordDepth(cells, ...xy(500, 220), 40); // (the middle of a tile: 500 = 7 × 64 + 52, 220 = 3 × 64 + 28)
  const t = takeDirty(cells);
  assert.deepEqual(t, [`${Math.floor(500 / CHART_TILE)},${Math.floor(220 / CHART_TILE)}`]);
  assert.deepEqual(takeDirty(cells), []);
  recordDepth(cells, ...xy(500, 220), 40); // the same byte
  assert.deepEqual(takeDirty(cells), []);
  recordDepth(cells, ...xy(500, 220), 41); // a changed depth
  assert.equal(takeDirty(cells).length, 1);
});

test('a cell near a tile\'s edge also marks the neighbour whose gap filling reads it (9 cells in from the edge)', () => {
  const cells = {};
  const i = 5 * CHART_TILE;
  const j = 3 * CHART_TILE;
  recordDepth(cells, ...xy(i, j), 30);
  assert.deepEqual(takeDirty(cells).sort(), ['4,2', '4,3', '5,2', '5,3']);
  recordDepth(cells, ...xy(i + 20, j + 20), 30);
  assert.deepEqual(takeDirty(cells), ['5,3']);
  recordDepth(cells, ...xy(i, j + 20), 30);
  assert.deepEqual(takeDirty(cells).sort(), ['4,3', '5,3']);
});

test('tilesTouched: 9 cells from the west or south edge reaches the neighbour, 10 does not; 55 from the west (9 from the east edge) reaches the east one', () => {
  const at = (a, b) => tilesTouched((3 * CHART_TILE + b) * NX + 5 * CHART_TILE + a).sort();
  assert.deepEqual(at(9, 30), ['4,3', '5,3']);
  assert.deepEqual(at(10, 30), ['5,3']);
  assert.deepEqual(at(55, 30), ['5,3', '6,3']);
  assert.deepEqual(at(54, 30), ['5,3']);
  assert.deepEqual(at(30, 9), ['5,2', '5,3']);
  assert.deepEqual(at(30, 55), ['5,3', '5,4']);
  assert.deepEqual(at(3, 60), ['4,3', '4,4', '5,3', '5,4']);
  // recordDepth marks the same tiles
  const cells = {};
  recordDepth(cells, ...xy(5 * CHART_TILE + 3, 3 * CHART_TILE + 60), 30);
  assert.deepEqual(takeDirty(cells).sort(), at(3, 60));
});

test('each cells object keeps its own list, and the cells themselves are unchanged (the list is not saved with them)', () => {
  const a = {};
  const b = {};
  recordDepth(a, ...xy(100, 100), 20);
  assert.equal(takeDirty(b).length, 0);
  assert.equal(takeDirty(a).length, 1);
  assert.deepEqual(Object.keys(a), [String(cellIndex(...xy(100, 100)))]);
  assert.equal(JSON.stringify(a), JSON.stringify({ [100 * NX + 100]: 40 }));
});
