import { Editor, type Op, type ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { regionOps, relativeGapOp, relativeGapStepOp } from './bodyRegion';

const BODY = 'sections.body';
const read =
  (body: Record<string, unknown>): ReadFn =>
  (path) =>
    path === BODY ? body : undefined;
const set = (axis: string, value: number | string): Op => ({
  op: 'setScalar',
  path: BODY,
  keys: ['box', axis],
  value,
});
const clear = (axis: string): Op => ({ op: 'removeKey', path: BODY, keys: ['box', axis] });
const put = (value: Record<string, unknown>) => [
  { op: 'putValue', path: BODY, keys: ['box'], value },
];

describe('regionOps', () => {
  it('completes a one-axis edit on a body with no region into a whole one', () => {
    expect(regionOps(read({ type: 'flow' }), BODY, set('y', 40))).toEqual(
      put({ x: 0, y: 40, w: '100%', h: '100%' }),
    );
    // A hostile region reads as none.
    expect(regionOps(read({ box: [1] }), BODY, set('w', '50%'))).toEqual(
      put({ x: 0, y: 0, w: '50%', h: '100%' }),
    );
  });

  it('keeps the comment of a null `box:`', () => {
    const editor = Editor.create('b:\n  box: ~ # keep\n  type: flow\n');
    const edit: Op = { op: 'setScalar', path: 'b', keys: ['box', 'x'], value: 9 };
    const ops = regionOps((p) => editor.read(p), 'b', edit) as Op[];
    expect(editor.applyAll(ops).ok).toBe(true);
    expect(editor.text()).toBe(
      'b:\n  box:\n    # keep\n    x: 9\n    y: 0\n    w: 100%\n    h: 100%\n  type: flow\n',
    );
  });

  it('edits one axis of a region, and clearing an axis puts its whole-area value back', () => {
    const body = { box: { x: 10, y: 74, w: '100%', h: 672 } };
    expect(regionOps(read(body), BODY, set('x', 0))).toEqual(
      put({ x: 0, y: 74, w: '100%', h: 672 }),
    );
    expect(regionOps(read(body), BODY, clear('h'))).toEqual(
      put({ x: 10, y: 74, w: '100%', h: '100%' }),
    );
  });

  it('removes a region that is back at the whole area, and writes nothing for none', () => {
    const body = { box: { x: 0, y: 10, w: '100%', h: '100%' } };
    expect(regionOps(read(body), BODY, clear('y'))).toEqual([
      { op: 'removeKey', path: BODY, keys: ['box'] },
    ]);
    expect(regionOps(read({}), BODY, set('x', 0))).toBeNull();
    expect(regionOps(read({}), BODY, clear('h'))).toBeNull();
  });

  it('passes over a refused edit and anything that is not a region axis', () => {
    expect(regionOps(read({}), BODY, null)).toBeNull();
    expect(
      regionOps(read({}), BODY, { op: 'setScalar', path: BODY, keys: ['gap'], value: 4 }),
    ).toBeNull();
    expect(regionOps(read({}), BODY, { op: 'moveItem', path: BODY, from: 0, to: 1 })).toBeNull();
  });
});

describe('the gap of a flowing body', () => {
  it('holds an absolute one to a ceiling of its own', () => {
    expect(relativeGapOp(BODY, ['gap'], '10000')).toMatchObject({ value: 10000 });
    expect(relativeGapOp(BODY, ['gap'], '10001')).toBeNull();
    expect(relativeGapOp(BODY, ['gap'], ' ')).toEqual({
      op: 'removeKey',
      path: BODY,
      keys: ['gap'],
    });
  });

  it('writes a negative one as 0, a share as typed, and no word', () => {
    expect(relativeGapOp(BODY, ['gap'], '-3')).toMatchObject({ value: 0 });
    expect(relativeGapOp(BODY, ['gap'], '-5%')).toMatchObject({ value: 0 });
    expect(relativeGapOp(BODY, ['gap'], '5%')).toMatchObject({ value: '5%' });
    expect(relativeGapOp(BODY, ['gap'], 'wide')).toBeNull();
  });

  it('is stepped from its own value or from the unset one, and not from a share', () => {
    expect(relativeGapStepOp(BODY, ['gap'], '3', '0', -1)).toMatchObject({
      keys: ['gap'],
      value: 2,
    });
    expect(relativeGapStepOp(BODY, ['gap'], ' ', '7', 1)).toMatchObject({ value: 8 });
    expect(relativeGapStepOp(BODY, ['gap'], '5%', '0', 1)).toBeNull();
  });
});
