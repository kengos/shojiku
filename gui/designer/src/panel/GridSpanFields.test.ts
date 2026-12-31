import { afterEach, describe, expect, it } from 'vitest';
import { releaseCatalog, restoreCatalog, shapeKey } from '../testkit/catalogRelease';
import { boxTarget } from './boxTarget';
import { spanOp, spanSteppable } from './GridSpanFields';

const PATH = 'sections.body.items[0].items[1]';
const BOX = boxTarget(PATH, 'text');

describe('spanOp', () => {
  it('authors a span above 1, clamped to the ceiling', () => {
    expect(spanOp(BOX, 'columnSpan', '2', 3, undefined)).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'columnSpan'],
      value: 2,
    });
    expect(spanOp(BOX, 'rowSpan', ' 99 ', 64, undefined)).toMatchObject({ value: 64 });
  });

  it('removes a present key for 1 or an emptied field, and authors nothing when absent', () => {
    const remove = { op: 'removeKey', path: PATH, keys: ['box', 'columnSpan'] };
    expect(spanOp(BOX, 'columnSpan', '1', 3, 2)).toEqual(remove);
    expect(spanOp(BOX, 'columnSpan', '', 3, 2)).toEqual(remove);
    expect(spanOp(BOX, 'columnSpan', '  ', 3, 2)).toEqual(remove);
    expect(spanOp(BOX, 'columnSpan', '1', 3, undefined)).toBeNull();
  });

  it('clamps BEFORE the 1-rule: at a ceiling of 1 a step up authors nothing, never `1`', () => {
    expect(spanOp(BOX, 'columnSpan', '2', 1, undefined)).toBeNull();
    expect(spanOp(BOX, 'columnSpan', '5', 1, 3)).toEqual({
      op: 'removeKey',
      path: PATH,
      keys: ['box', 'columnSpan'],
    });
  });

  it('authors nothing when the clamped value is already authored', () => {
    expect(spanOp(BOX, 'columnSpan', '4', 3, 3)).toBeNull();
  });

  it('refuses anything that is not a whole number of at least 1', () => {
    for (const bad of ['0', '-2', '1.5', 'x', 'Infinity']) {
      expect(spanOp(BOX, 'rowSpan', bad, 64, 2)).toBeNull();
    }
  });
});

describe('spanSteppable', () => {
  it('steps an unset span and a whole number of cells, nothing else', () => {
    expect(spanSteppable('columnSpan', undefined)).toBe(true);
    expect(spanSteppable('columnSpan', 2)).toBe(true);
    expect(spanSteppable('columnSpan', 0.5)).toBe(false);
    expect(spanSteppable('columnSpan', 'two')).toBe(false);
  });
});

describe('the fewest cells of a span', () => {
  afterEach(restoreCatalog);

  it('is the one the engine states', () => {
    releaseCatalog(shapeKey('OptBox', 'rowSpan'), 'minimum', 2);
    expect(spanOp(BOX, 'rowSpan', '1', 64, 3)).toBeNull();
    expect(spanOp(BOX, 'rowSpan', '2', 64, 3)).toMatchObject({ value: 2 });
  });
});
