// 測った水深の描き直し: recordDepth notes which 64-cell chart tiles changed (the chart redraws only those).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDepth, takeDirty, CHART_TILE, NX, I0, cellIndex } from '../src/core/bathy.js';

const xy = (i, j) => [(i - I0) * 10 + 5, j * 10 + 5]; // the middle of cell (i, j)

test('a new depth marks its tile; the same depth again marks nothing; the marks are handed out once', () => {
  const cells = {};
  assert.deepEqual(takeDirty(cells), []);
  recordDepth(cells, ...xy(500, 200), 40);
  const t = takeDirty(cells);
  assert.deepEqual(t, [`${Math.floor(500 / CHART_TILE)},${Math.floor(200 / CHART_TILE)}`]);
  assert.deepEqual(takeDirty(cells), []);
  recordDepth(cells, ...xy(500, 200), 40); // the same byte
  assert.deepEqual(takeDirty(cells), []);
  recordDepth(cells, ...xy(500, 200), 41); // a changed depth
  assert.equal(takeDirty(cells).length, 1);
});

test('a cell on a tile\'s west or south edge also marks the neighbour that reads it for its contour lines', () => {
  const cells = {};
  const i = 5 * CHART_TILE;
  const j = 3 * CHART_TILE;
  recordDepth(cells, ...xy(i, j), 30);
  assert.deepEqual(takeDirty(cells).sort(), ['4,2', '4,3', '5,2', '5,3']);
  recordDepth(cells, ...xy(i + 7, j + 9), 30);
  assert.deepEqual(takeDirty(cells), ['5,3']);
  recordDepth(cells, ...xy(i, j + 9), 30);
  assert.deepEqual(takeDirty(cells).sort(), ['4,3', '5,3']);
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
