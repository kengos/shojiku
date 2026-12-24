import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it, vi } from 'vitest';
import type { PlacedBox } from '../engine/types';
import {
  receiverFor,
  receiverForItems,
  refusedOwner,
  reorderContext,
  requiredOwner,
  siblingRects,
  typeFitsOwner,
} from './dnd';

/** A read function over a flat path → materialized-value table. */
function readOf(doc: Record<string, unknown>): ReadFn {
  return (path) => doc[path];
}

const FLOW_DOC: Record<string, unknown> = {
  'sections.body': { type: 'flow', items: [{}, {}, {}] },
  'sections.body.items[0]': { type: 'text', text: 'a' },
  'sections.body.items[1]': { type: 'text', box: { w: 100 } },
  'sections.body.items[2]': { type: 'container', items: [{}] },
};

const box = (path: string, x: number, y: number, w: number, h: number): PlacedBox => ({
  path,
  border: { x, y, w, h },
  content: { x, y, w, h },
});

describe('reorderContext', () => {
  it('resolves a flow-body child to a vertical drag', () => {
    const context = reorderContext(readOf(FLOW_DOC), 'sections.body.items[1]');
    expect(context).toEqual({ parent: 'sections.body.items', from: 1, axis: 'y' });
  });

  it('resolves a row flex-container child to a horizontal drag', () => {
    const read = readOf({
      'sections.body.items[2]': { type: 'container', box: { direction: 'row' } },
      'sections.body.items[2].items[0]': { type: 'text' },
    });
    const context = reorderContext(read, 'sections.body.items[2].items[0]');
    expect(context).toEqual({ parent: 'sections.body.items[2].items', from: 0, axis: 'x' });
  });

  it('defaults a container without a direction to a vertical drag', () => {
    const read = readOf({
      'sections.body.items[2]': { type: 'container' },
      'sections.body.items[2].items[1]': { type: 'text' },
    });
    expect(reorderContext(read, 'sections.body.items[2].items[1]')?.axis).toBe('y');
  });

  it('refuses a grid container (cells are track-placed, not order-placed)', () => {
    const read = readOf({
      'sections.body.items[0]': { type: 'container', box: { type: 'grid' } },
      'sections.body.items[0].items[0]': { type: 'text' },
    });
    expect(reorderContext(read, 'sections.body.items[0].items[0]')).toBeNull();
  });

  it('refuses a child whose read throws', () => {
    const read: ReadFn = (path) => {
      if (path === 'sections.body.items[0]') {
        throw new Error('alias bomb');
      }
      return { type: 'flow' };
    };
    expect(reorderContext(read, 'sections.body.items[0]')).toBeNull();
  });

  it('refuses a child with an authored box.x (absolutely placed)', () => {
    const read = readOf({
      'sections.body': { type: 'flow' },
      'sections.body.items[0]': { type: 'text', box: { x: 10 } },
    });
    expect(reorderContext(read, 'sections.body.items[0]')).toBeNull();
  });

  it('refuses a child with an authored box.y (absolutely placed)', () => {
    const read = readOf({
      'sections.body': { type: 'flow' },
      'sections.body.items[0]': { type: 'text', box: { y: 0 } },
    });
    expect(reorderContext(read, 'sections.body.items[0]')).toBeNull();
  });

  it('refuses an absolute body (order does not place its children)', () => {
    const read = readOf({
      'sections.body': { type: 'absolute' },
      'sections.body.items[0]': { type: 'text' },
    });
    expect(reorderContext(read, 'sections.body.items[0]')).toBeNull();
  });

  it('refuses a non-sequence path (a section root)', () => {
    expect(reorderContext(readOf(FLOW_DOC), 'sections.body')).toBeNull();
  });

  it('refuses cell/card sub-template children (tree-reorder-only surfaces)', () => {
    const read = readOf({
      'sections.body.items[0].cell': { items: [{}] },
      'sections.body.items[0].cell.items[0]': { type: 'text' },
      'sections.body.items[1].item': { items: [{}] },
      'sections.body.items[1].item.items[0]': { type: 'text' },
    });
    expect(reorderContext(read, 'sections.body.items[0].cell.items[0]')).toBeNull();
    expect(reorderContext(read, 'sections.body.items[1].item.items[0]')).toBeNull();
  });

  it('refuses a parent sequence that is not an items list', () => {
    const read = readOf({
      'sections.body.items[0]': { type: 'table', columns: [{}] },
      'sections.body.items[0].columns[0]': { label: 'x' },
    });
    expect(reorderContext(read, 'sections.body.items[0].columns[0]')).toBeNull();
  });

  it('treats a read throw as not draggable (alias-bomb posture)', () => {
    const read: ReadFn = () => {
      throw new Error('refused');
    };
    expect(reorderContext(read, 'sections.body.items[0]')).toBeNull();
  });

  it('resolves a hostile huge index without clamping (the op layer bounds it)', () => {
    const read = readOf({
      'sections.body': { type: 'flow' },
      'sections.body.items[999999999]': { type: 'text' },
    });
    const context = reorderContext(read, 'sections.body.items[999999999]');
    expect(context?.from).toBe(999999999);
  });

  it('refuses a missing or non-map owner', () => {
    expect(reorderContext(readOf({}), 'sections.body.items[0]')).toBeNull();
    const read = readOf({ 'sections.body': 'garbage', 'sections.body.items[0]': {} });
    expect(reorderContext(read, 'sections.body.items[0]')).toBeNull();
  });

  it('degrades hostile owner shapes safely, never throwing', () => {
    // `box` a string: no authored x/y detectable, flex default → draggable.
    const boxString = readOf({
      'sections.body.items[0]': { type: 'container', box: 'garbage' },
      'sections.body.items[0].items[0]': { type: 'text' },
    });
    expect(reorderContext(boxString, 'sections.body.items[0].items[0]')?.axis).toBe('y');
    // `direction` a number: not `row` → the column default.
    const directionNumber = readOf({
      'sections.body.items[0]': { type: 'container', box: { direction: 7 } },
      'sections.body.items[0].items[0]': { type: 'text' },
    });
    expect(reorderContext(directionNumber, 'sections.body.items[0].items[0]')?.axis).toBe('y');
    // A non-string owner `type` is not a container → refused.
    const typeNumber = readOf({
      'sections.body.items[0]': { type: 7 },
      'sections.body.items[0].items[0]': { type: 'text' },
    });
    expect(reorderContext(typeNumber, 'sections.body.items[0].items[0]')).toBeNull();
    // A hostile non-'flex' box.type string is not an order-placed mode.
    const modeGarbage = readOf({
      'sections.body.items[0]': { type: 'container', box: { type: 'zzz' } },
      'sections.body.items[0].items[0]': { type: 'text' },
    });
    expect(reorderContext(modeGarbage, 'sections.body.items[0].items[0]')).toBeNull();
    // A non-map child (malformed entry) has no box → still order-placed.
    const childGarbage = readOf({
      'sections.body': { type: 'flow' },
      'sections.body.items[0]': 'garbage',
    });
    expect(reorderContext(childGarbage, 'sections.body.items[0]')?.from).toBe(0);
  });
});

describe('siblingRects', () => {
  const parent = 'sections.body.items';

  it('collects exact children in index order, skipping descendants and other parents', () => {
    const rects = siblingRects(
      [
        box('sections.body.items[1]', 0, 40, 100, 30),
        box('sections.body.items[0]', 0, 0, 100, 30),
        box('sections.body.items[0].items[0]', 5, 5, 10, 10),
        box('sections.header.items[0]', 0, 0, 10, 10),
        box('sections.body.items[abc]', 0, 0, 1, 1),
      ],
      parent,
    );
    expect(rects).toEqual([
      { index: 0, rect: { x: 0, y: 0, w: 100, h: 30 } },
      { index: 1, rect: { x: 0, y: 40, w: 100, h: 30 } },
    ]);
  });

  it('refuses duplicated indices (repeat fragments share paths)', () => {
    const rects = siblingRects(
      [box('sections.body.items[0]', 0, 0, 10, 10), box('sections.body.items[0]', 0, 20, 10, 10)],
      parent,
    );
    expect(rects).toBeNull();
  });

  it('keeps a sparse page run sorted by document index', () => {
    const rects = siblingRects(
      [box('sections.body.items[7]', 0, 40, 10, 10), box('sections.body.items[5]', 0, 0, 10, 10)],
      parent,
    );
    expect(rects?.map((s) => s.index)).toEqual([5, 7]);
  });

  it('ignores negative and non-integer indices', () => {
    const rects = siblingRects(
      [box('sections.body.items[-1]', 0, 0, 10, 10), box('sections.body.items[1.5]', 0, 0, 10, 10)],
      parent,
    );
    expect(rects).toEqual([]);
  });
});

describe('requiredOwner', () => {
  it('names the band for a page_number and the flow for the three flow-only kinds', () => {
    expect(requiredOwner('page_number')).toBe('band');
    for (const type of ['repeat', 'repeat_flow', 'page_break']) {
      expect(requiredOwner(type)).toBe('flow');
    }
  });

  it('restricts nothing else, including hostile and typeless values', () => {
    // A saved block restored from storage can carry anything as its type.
    for (const type of ['text', 'table', 'char_grid', '__proto__', undefined, null, 7, {}, []]) {
      expect(requiredOwner(type)).toBeNull();
    }
  });
});

describe('refusedOwner', () => {
  it('names the cell as the one owner a table does not lay out in', () => {
    expect(refusedOwner('table')).toBe('cell');
  });

  it('refuses nothing else, including hostile and typeless values', () => {
    // The mirror of `requiredOwner`'s own sweep: a block restored from storage
    // carries whatever storage held.
    for (const type of ['text', 'page_number', 'repeat', '__proto__', undefined, null, 7, {}, []]) {
      expect(refusedOwner(type)).toBeNull();
    }
  });
});

// The five owners, so a sweep that adds one does not silently keep testing four.
const OWNERS = ['flow', 'absoluteBody', 'band', 'container', 'cell'] as const;

describe('typeFitsOwner', () => {
  it('lets a page_number lay out only in a band', () => {
    expect(typeFitsOwner('page_number', 'band')).toBe(true);
    for (const owner of OWNERS.filter((o) => o !== 'band')) {
      expect(typeFitsOwner('page_number', owner), owner).toBe(false);
    }
  });

  it('lets the flow-only kinds lay out only in the flow body', () => {
    for (const type of ['repeat', 'repeat_flow', 'page_break']) {
      expect(typeFitsOwner(type, 'flow')).toBe(true);
      for (const owner of OWNERS.filter((o) => o !== 'flow')) {
        expect(typeFitsOwner(type, owner), `${type} in ${owner}`).toBe(false);
      }
    }
  });

  it('lets a table lay out everywhere EXCEPT a cell', () => {
    // The engine renders a table as a bounded block in a container, a band and
    // an absolute body, and warn-and-skips it under any data-scoped cell
    // (`table_in_cell`) — the one rule shaped as a refusal rather than a
    // requirement.
    expect(typeFitsOwner('table', 'cell')).toBe(false);
    for (const owner of OWNERS.filter((o) => o !== 'cell')) {
      expect(typeFitsOwner('table', owner), owner).toBe(true);
    }
  });

  it('fits an unrestricted, typeless or malformed item anywhere', () => {
    for (const type of ['text', 'rect', undefined, 7, null]) {
      for (const owner of OWNERS) {
        expect(typeFitsOwner(type, owner), `${String(type)} in ${owner}`).toBe(true);
      }
    }
  });
});

const RECEIVER_DOC: Record<string, unknown> = {
  'sections.header': { height: 40, items: [{}] },
  'sections.footer': { height: 20, items: [] },
  'sections.body': { type: 'flow', items: [{}, {}, {}, {}] },
  'sections.body.items[0]': { type: 'container', items: [{}] },
  'sections.body.items[1]': { type: 'container', box: { direction: 'row' }, items: [] },
  'sections.body.items[2]': { type: 'container', box: { type: 'grid' }, items: [] },
  'sections.body.items[3]': { type: 'text', text: 'leaf' },
  'sections.body.items[0].cell': { items: [] },
};

describe('receiverFor', () => {
  it('takes the flow body as an ordered owner stacking on y', () => {
    expect(receiverFor(readOf(RECEIVER_DOC), 'sections.body')).toEqual({
      items: 'sections.body.items',
      placement: { owner: 'flow', axis: 'y' },
    });
  });

  it('takes an absolute body as a coordinate-placed owner', () => {
    const read = readOf({ 'sections.body': { type: 'absolute', items: [] } });
    expect(receiverFor(read, 'sections.body')?.placement).toEqual({
      owner: 'absoluteBody',
      axis: null,
    });
  });

  it('takes both bands as coordinate-placed owners', () => {
    for (const band of ['header', 'footer']) {
      expect(receiverFor(readOf(RECEIVER_DOC), `sections.${band}`)).toEqual({
        items: `sections.${band}.items`,
        placement: { owner: 'band', axis: null },
      });
    }
  });

  it('takes a flex container, on the axis its direction names', () => {
    const read = readOf(RECEIVER_DOC);
    expect(receiverFor(read, 'sections.body.items[0]')?.placement).toEqual({
      owner: 'container',
      axis: 'y',
    });
    expect(receiverFor(read, 'sections.body.items[1]')?.placement).toEqual({
      owner: 'container',
      axis: 'x',
    });
  });

  it('refuses a grid container, a leaf item and a malformed body', () => {
    const read = readOf(RECEIVER_DOC);
    expect(receiverFor(read, 'sections.body.items[2]')).toBeNull();
    expect(receiverFor(read, 'sections.body.items[3]')).toBeNull();
    expect(receiverFor(readOf({ 'sections.body': { type: 'grid' } }), 'sections.body')).toBeNull();
  });

  it('refuses a sub-template owner, whatever it holds', () => {
    const read = readOf(RECEIVER_DOC);
    expect(receiverFor(read, 'sections.body.items[0].cell')).toBeNull();
    expect(receiverFor(read, 'sections.body.items[0].item')).toBeNull();
    expect(receiverFor(read, 'sections.body.items[0].columns[0]')).toBeNull();
  });

  it('refuses a missing node and a document the materializer throws on', () => {
    expect(receiverFor(readOf({}), 'sections.body')).toBeNull();
    expect(
      receiverFor(() => {
        throw new Error('alias bomb');
      }, 'sections.body'),
    ).toBeNull();
  });

  it('refuses a flex container inside a repeat cell', () => {
    const read = readOf({
      'sections.body.items[0].cell.items[0]': { type: 'container', items: [] },
    });
    expect(receiverFor(read, 'sections.body.items[0].cell.items[0]')).toBeNull();
  });
});

describe('receiverFor — the sub-template frame', () => {
  it('refuses the frame itself, not only paths inside it', () => {
    // The contract, not the guard that delivers it. TWO deliver it today: the
    // `isOrInsideSubTemplate` check at the top, and — behind it —
    // `ownerPlacement`, which answers null because a `ContainerItem` has no
    // `type`. Narrowing the predicate does NOT red this case (measured), which
    // is exactly why the case is worth having: the day that second guard
    // changes shape, this is what still says a frame receives nothing.
    const read = () => ({ items: [] });
    for (const frame of ['sections.body.items[0].cell', 'sections.body.items[3].item']) {
      expect(receiverFor(read, frame), frame).toBeNull();
    }
  });
});

describe('receiverForItems', () => {
  it('returns the receiver of the owner of an item list', () => {
    expect(receiverForItems(readOf(RECEIVER_DOC), 'sections.body.items')).toEqual({
      items: 'sections.body.items',
      placement: { owner: 'flow', axis: 'y' },
    });
  });

  it('returns null for a table column list without reading the document', () => {
    const read = vi.fn(() => ({ type: 'container' }));
    expect(receiverForItems(read, 'sections.body.items[0].columns')).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});
