// The rows of a line's two ends: a point of its own, and the gap to the item an
// end is tied to.

import { type Entry, ITEM, itemDocument } from './entry';

function lineField(
  key: string,
  field: string,
  to: string,
  input: string,
  keys: readonly string[],
): Entry {
  return {
    key,
    field,
    screen: 'panel',
    document: itemDocument(`{ type: line, from: { x: 1, y: 1 }, to: { ${to} } }`),
    select: ITEM,
    open: ['Layout'],
    input,
    at: { path: ITEM, keys },
  };
}

function end(which: 'from' | 'to', axis: 'x' | 'y', input: string): Entry {
  return lineField(`Item.line.${which}.${axis}`, 'line end', 'x: 9, y: 9', input, [which, axis]);
}

function gap(axis: 'x' | 'y', input: string): Entry {
  const keys = ['to', 'offset', axis];
  return lineField(`AnchorOffset.${axis}`, 'gap to the item', 'item: a', input, keys);
}

export const LINE_ENTRIES: readonly Entry[] = [
  end('from', 'x', 'Start X'),
  end('from', 'y', 'Start Y'),
  end('to', 'x', 'End X'),
  end('to', 'y', 'End Y'),
  gap('x', 'End offset X'),
  gap('y', 'End offset Y'),
];
