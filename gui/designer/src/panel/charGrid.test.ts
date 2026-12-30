// @vitest-environment node
// The char_grid panel model: what it reads out of a document (including a
// hostile one), and what each control authors.
//
// The load-bearing case is `countOp`. `CharGridSpec.chars_per_line` and
// `.lines` are REQUIRED, non-`Option` `usize` fields, so the panel's usual
// "an empty value clears the key" rule would author a template the engine
// cannot parse — these tests are what pin that it never does.

import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import {
  countOp,
  countStepOp,
  gridLengthOp,
  gridLengthStepOp,
  readCharGrid,
  writingModeOp,
} from './charGrid';

const P = 'sections.body.items[0]';

function reads(node: unknown): ReadFn {
  return ((path: string) => (path === P ? node : undefined)) as ReadFn;
}

const FULL = {
  type: 'char_grid',
  grid: { charsPerLine: 20, lines: 10, cellSize: '9mm', lineGap: '4.5mm', charGap: 2 },
  writingMode: 'vertical_rl',
};

describe('readCharGrid', () => {
  it('reads the authored grid, keeping each length in its authored unit', () => {
    expect(readCharGrid(reads(FULL), P)).toEqual({
      charsPerLine: '20',
      lines: '10',
      cellSize: '9mm',
      lineGap: '4.5mm',
      charGap: '2',
      writingMode: 'vertical_rl',
    });
  });

  it('reads an ABSENT grid as every field unset at the engine default mode', () => {
    expect(readCharGrid(reads({ type: 'char_grid' }), P)).toEqual({
      charsPerLine: '',
      lines: '',
      cellSize: '',
      lineGap: '',
      charGap: '',
      writingMode: 'horizontal_tb',
    });
  });

  it('degrades a hostile node to unset instead of throwing', () => {
    // A `grid` that is not a map, a container where a scalar belongs, a
    // non-map item, an absent path, and a read that throws.
    expect(readCharGrid(reads({ type: 'char_grid', grid: 'nope' }), P).charsPerLine).toBe('');
    expect(readCharGrid(reads({ type: 'char_grid', grid: [1, 2] }), P).lines).toBe('');
    expect(
      readCharGrid(reads({ type: 'char_grid', grid: { cellSize: { a: 1 } } }), P).cellSize,
    ).toBe('');
    expect(readCharGrid(reads('not a map'), P).charsPerLine).toBe('');
    expect(readCharGrid(reads(undefined), P).lines).toBe('');
    expect(
      readCharGrid(
        (() => {
          throw new Error('alias bomb');
        }) as ReadFn,
        P,
      ).cellSize,
    ).toBe('');
  });

  it('stays inert against a __proto__-carrying grid', () => {
    // The grid keys are fixed literals rather than attacker strings, so this
    // is inert by construction — asserted anyway, because "by construction"
    // is exactly the reasoning that stops being true after a refactor.
    const hostile = JSON.parse('{"type":"char_grid","grid":{"__proto__":{"lines":99}}}');
    expect(readCharGrid(reads(hostile), P).lines).toBe('');
    expect(({} as Record<string, unknown>).lines).toBeUndefined();
  });

  it('does not echo an unknown writingMode back as the selected one', () => {
    // Showing a garbage value as selected would misreport what the engine does.
    expect(readCharGrid(reads({ grid: {}, writingMode: 'sideways' }), P).writingMode).toBe(
      'horizontal_tb',
    );
    expect(readCharGrid(reads({ grid: {}, writingMode: 7 }), P).writingMode).toBe('horizontal_tb');
  });
});

describe('countOp — a REQUIRED usize key', () => {
  it('authors a whole count', () => {
    expect(countOp(P, 'charsPerLine', '24')).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['grid', 'charsPerLine'],
      value: 24,
    });
  });

  it('authors NOTHING for an empty value — the key must never be cleared', () => {
    expect(countOp(P, 'charsPerLine', '')).toBeNull();
    expect(countOp(P, 'lines', '   ')).toBeNull();
  });

  it('refuses a non-integer, a zero, a negative and a past-the-cap count', () => {
    expect(countOp(P, 'lines', '2.5')).toBeNull();
    expect(countOp(P, 'lines', 'abc')).toBeNull();
    expect(countOp(P, 'lines', '0')).toBeNull();
    expect(countOp(P, 'lines', '-3')).toBeNull();
    expect(countOp(P, 'lines', '4097')).toBeNull();
    expect(countOp(P, 'lines', '4096')).not.toBeNull();
  });
});

describe('countStepOp', () => {
  it('steps through the same guard, so ▼ cannot reach zero', () => {
    expect(countStepOp(P, 'lines', '10', 1)).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['grid', 'lines'],
      value: 11,
    });
    expect(countStepOp(P, 'lines', '1', -1)).toBeNull();
  });

  it('dispatches nothing from an unsteppable current value', () => {
    expect(countStepOp(P, 'lines', '', 1)).toBeNull();
    expect(countStepOp(P, 'lines', '3.5', 1)).toBeNull();
  });

  it('brings a count outside its range back from the end it is past', () => {
    expect(countStepOp(P, 'lines', '5000', -1)).toMatchObject({ value: 4095 });
    expect(countStepOp(P, 'lines', '5000', 1)).toBeNull();
    expect(countStepOp(P, 'lines', '-3', 1)).toMatchObject({ value: 2 });
    expect(countStepOp(P, 'lines', '-3', -1)).toBeNull();
    expect(countStepOp(P, 'lines', '4096', 1)).toBeNull();
  });
});

describe('gridLengthOp / writingModeOp', () => {
  it('keeps the authored unit and CLEARS on empty (the optional keys)', () => {
    expect(gridLengthOp(P, 'cellSize', '9mm')).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['grid', 'cellSize'],
      value: '9mm',
    });
    // Clearing the cell side is what returns it to the engine's
    // derive-from-the-content-width behaviour — the whole point of the field.
    expect(gridLengthOp(P, 'cellSize', '')).toEqual({
      op: 'removeKey',
      path: P,
      keys: ['grid', 'cellSize'],
    });
  });

  it('refuses a length outside the range, or in a spelling no length field takes', () => {
    for (const raw of ['abc', '-1', '-2em', 'auto', '4 mm', '1000001', '2000000pt']) {
      expect(gridLengthOp(P, 'charGap', raw), raw).toBeNull();
    }
    // A cell has a side; a gap can be none.
    expect(gridLengthOp(P, 'cellSize', '0')).toBeNull();
    expect(gridLengthOp(P, 'lineGap', '0')).toMatchObject({ value: 0 });
    // A percentage is the engine's to resolve.
    expect(gridLengthOp(P, 'cellSize', '5%')).toMatchObject({ value: '5%' });
  });

  it('steps a length in its own unit, and not out of its range', () => {
    expect(gridLengthStepOp(P, 'cellSize', '2', -1, 1)).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['grid', 'cellSize'],
      value: 1,
    });
    expect(gridLengthStepOp(P, 'cellSize', '1', -1, 1)).toBeNull();
    expect(gridLengthStepOp(P, 'charGap', '1', -1, 1)).toMatchObject({ value: 0 });
    expect(gridLengthStepOp(P, 'charGap', '0.5', -1, 1)).toBeNull();
    // From outside it, the step starts at the end the length is past.
    expect(gridLengthStepOp(P, 'charGap', '-5', 1, 1)).toMatchObject({ value: 1 });
    expect(gridLengthStepOp(P, 'charGap', '2000000', -1, 1)).toMatchObject({ value: 999999 });
  });

  it('never authors the engine default writing mode', () => {
    expect(writingModeOp(P, 'vertical_rl')).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['writingMode'],
      value: 'vertical_rl',
    });
    expect(writingModeOp(P, 'horizontal_tb')).toEqual({
      op: 'removeKey',
      path: P,
      keys: ['writingMode'],
    });
  });
});
