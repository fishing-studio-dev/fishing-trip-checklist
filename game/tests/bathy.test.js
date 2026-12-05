// 自作海底図（1ビームの測深）: the gaps between sounded lines are filled in, but only between lines (PLAN_R16C 段3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillGaps, FILL_GAP } from '../src/core/fillGaps.js';

const N = 31;
const blank = () => new Float32Array(N * N).fill(NaN);
const guesses = (r) => r.guess.reduce((a, b) => a + b, 0);

test('the gap limit is 9 cells (90 m)', () => {
  assert.equal(FILL_GAP, 9);
});

test('one sounded cell, or one line, fills nothing', () => {
  const a = blank();
  a[15 * N + 15] = 30;
  assert.equal(guesses(fillGaps(a, N, N)), 0);
  const b = blank();
  for (let j = 0; j < N; j++) b[j * N + 15] = 30;
  assert.equal(guesses(fillGaps(b, N, N)), 0);
});

test('two north-south lines 8 cells apart are joined by a straight slope; their outsides stay empty', () => {
  const a = blank();
  for (let j = 0; j < N; j++) {
    a[j * N + 10] = 20;
    a[j * N + 18] = 30;
  }
  const r = fillGaps(a, N, N);
  for (let j = 0; j < N; j++) for (let i = 11; i <= 17; i++) assert.equal(r.guess[j * N + i], 1, `${i},${j}`);
  [21.25, 22.5, 23.75, 25, 26.25, 27.5, 28.75].forEach((d, k) => assert.ok(Math.abs(r.depth[15 * N + 11 + k] - d) < 0.01, `${11 + k}: ${r.depth[15 * N + 11 + k]}`));
  for (let j = 0; j < N; j++) {
    assert.equal(r.guess[j * N + 9], 0);
    assert.equal(r.guess[j * N + 19], 0);
    assert.ok(Number.isNaN(r.depth[j * N + 9]));
  }
});

test('lines 12 cells apart (more than the gap) are not joined', () => {
  const a = blank();
  for (let j = 0; j < N; j++) {
    a[j * N + 8] = 20;
    a[j * N + 20] = 30;
  }
  assert.equal(guesses(fillGaps(a, N, N)), 0);
});

test('one diagonal line fills nothing, and a sounded cell is never changed', () => {
  const a = blank();
  for (let k = 0; k < N; k++) a[k * N + k] = 10 + k;
  assert.equal(guesses(fillGaps(a, N, N)), 0);
  const b = blank();
  for (let j = 0; j < N; j++) {
    b[j * N + 10] = 20;
    b[j * N + 18] = 30;
  }
  const r = fillGaps(b, N, N);
  for (let j = 0; j < N; j++) {
    assert.equal(r.depth[j * N + 10], 20);
    assert.equal(r.depth[j * N + 18], 30);
    assert.equal(r.guess[j * N + 10], 0);
  }
});
