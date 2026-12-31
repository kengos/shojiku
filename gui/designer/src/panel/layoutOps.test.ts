import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { boxTarget } from './boxTarget';
import {
  addSlotOp,
  alignItemsOp,
  directionOp,
  gapOp,
  gapStepOp,
  justifyContentOp,
  ratioOp,
} from './layoutOps';

/** A read that never leaks the prototype (own-key guard) — the shape the real
 * editor read has (a grammar lookup, not object indexing). */
function reader(map: Record<string, unknown>): ReadFn {
  return (path) => (Object.hasOwn(map, path) ? map[path] : undefined);
}

/** A read that throws — an alias-bomb subtree. */
const throwingRead: ReadFn = () => {
  throw new Error('alias bomb');
};

const PATH = 'sections.body.items[0]';

function container(box: Record<string, unknown>, items: unknown[] = []): ReadFn {
  return reader({ [PATH]: { type: 'container', box, items } });
}

describe('op builders', () => {
  it('directionOp / alignItemsOp author the box keys as scalars', () => {
    expect(directionOp(PATH, 'row')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'direction'],
      value: 'row',
    });
    expect(alignItemsOp(PATH, 'center')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'alignItems'],
      value: 'center',
    });
    expect(alignItemsOp(PATH, 'baseline')).toMatchObject({ value: 'baseline' });
  });

  it('justifyContentOp authors the distribution as a scalar', () => {
    expect(justifyContentOp(PATH, 'space_between')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'justifyContent'],
      value: 'space_between',
    });
  });

  it('gapOp clears on empty, authors a bare number as a number and a unit string verbatim', () => {
    expect(gapOp(PATH, '')).toEqual({ op: 'removeKey', path: PATH, keys: ['box', 'gap'] });
    expect(gapOp(PATH, '  ')).toEqual({ op: 'removeKey', path: PATH, keys: ['box', 'gap'] });
    expect(gapOp(PATH, '0mm')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: '0mm',
    });
    expect(gapOp(PATH, '8')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: 8,
    });
    expect(gapOp(PATH, '4mm')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: '4mm',
    });
  });

  it('gapOp clamps a negative to 0 and refuses garbage / relative units / over-cap', () => {
    expect(gapOp(PATH, '-3')).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: 0,
    });
    expect(gapOp(PATH, 'abc')).toBeNull();
    expect(gapOp(PATH, '5%')).toBeNull();
    expect(gapOp(PATH, 'NaN')).toBeNull();
    expect(gapOp(PATH, '1000001')).toBeNull();
  });

  it('gapStepOp steps an empty gap from 0, clamps a step below zero, and refuses garbage', () => {
    expect(gapStepOp(PATH, '', 1, 1)).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: 1,
    });
    expect(gapStepOp(PATH, '0', -1, 1)).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: 0,
    });
    expect(gapStepOp(PATH, '4mm', 1, 1)).toEqual({
      op: 'setScalar',
      path: PATH,
      keys: ['box', 'gap'],
      value: '4.4mm',
    });
    expect(gapStepOp(PATH, 'abc', 1, 1)).toBeNull();
    // From past the range a click begins at the end it is past.
    expect(gapStepOp(PATH, '-5', 1, 1)).toMatchObject({ value: 1 });
    expect(gapStepOp(PATH, '2000000', -1, 1)).toMatchObject({ value: 999999 });
    expect(gapStepOp(PATH, '1000000', 1, 1)).toBeNull();
  });

  it('ratioOp authors a finite weight, clears on empty, refuses hostile numbers', () => {
    const CHILD = `${PATH}.items[0]`;
    const CHILD_BOX = boxTarget(CHILD, 'text');
    expect(ratioOp(CHILD_BOX, '2')).toEqual({
      op: 'setScalar',
      path: CHILD,
      keys: ['box', 'flexGrow'],
      value: 2,
    });
    expect(ratioOp(CHILD_BOX, '0')).toEqual({
      op: 'setScalar',
      path: CHILD,
      keys: ['box', 'flexGrow'],
      value: 0,
    });
    expect(ratioOp(CHILD_BOX, '')).toEqual({
      op: 'removeKey',
      path: CHILD,
      keys: ['box', 'flexGrow'],
    });
    expect(ratioOp(CHILD_BOX, '-1')).toBeNull();
    expect(ratioOp(CHILD_BOX, 'NaN')).toBeNull();
    expect(ratioOp(CHILD_BOX, 'Infinity')).toBeNull();
    // A weight has no upper end.
    expect(ratioOp(CHILD_BOX, '1e300')).toMatchObject({ value: 1e300 });
  });

  it('addSlotOp appends a placeholder text child at the current length', () => {
    const read = container({}, [{ type: 'text' }, { type: 'text' }]);
    expect(addSlotOp(read, PATH, 'Text')).toEqual({
      op: 'insertItem',
      path: `${PATH}.items`,
      index: 2,
      value: { type: 'text', text: 'Text' },
    });
  });

  it('addSlotOp appends at 0 for a missing items list and a hostile read', () => {
    expect(addSlotOp(reader({ [PATH]: { type: 'container' } }), PATH, 'Text')).toMatchObject({
      index: 0,
    });
    expect(addSlotOp(throwingRead, PATH, 'Text')).toMatchObject({ index: 0 });
    // A node that is not a map at all (null, a sequence) is not a container —
    // appending at 0 lets `insertItem` refuse, rather than reading `.items`
    // off a hostile shape.
    expect(addSlotOp(reader({ [PATH]: null }), PATH, 'Text')).toMatchObject({ index: 0 });
    expect(addSlotOp(reader({ [PATH]: [{ type: 'text' }] }), PATH, 'Text')).toMatchObject({
      index: 0,
    });
  });
});
