// The rows of the placement tab's boxes and gaps: an item's box, a card's size,
// the body's region and the gaps between cards. The size limits and the spacing
// are `spacingEntries`.

import { type Entry, flowDocument, ITEM, itemDocument } from './entry';

const NAMES = { x: 'X', y: 'Y', w: 'Width', h: 'Height' } as const;
const AXES = ['x', 'y', 'w', 'h'] as const;

/** An item the body places at coordinates: its unset x and y are empty fields,
 * its unset w and h show the size the layout gave it. */
const box = AXES.map(
  (axis): Entry => ({
    key: `OptBox.${axis}`,
    field: axis === 'w' || axis === 'h' ? 'item box, laid out at 9' : 'item box',
    screen: 'panel',
    document: itemDocument('{ type: text, text: a }'),
    select: ITEM,
    open: ['Layout'],
    input: NAMES[axis],
    at: { path: ITEM, keys: ['box', axis] },
  }),
);

const CARDS = flowDocument('{ type: repeat_flow, data: { key: rows }, item: { items: [] } }');

/** The size of a card, and of an item in one, is not read off the layout: unset,
 * it is an empty field. */
const card = (['w', 'h'] as const).flatMap((axis): Entry[] => [
  {
    key: `OptBox.${axis}`,
    field: 'card size',
    screen: 'panel',
    document: CARDS,
    select: `${ITEM}.item`,
    input: NAMES[axis],
    at: { path: `${ITEM}.item`, keys: ['box', axis] },
  },
  {
    key: `OptBox.${axis}`,
    field: 'item in a card',
    screen: 'panel',
    document: CARDS.replace('items: []', 'items: [{ type: text, text: a }]'),
    select: `${ITEM}.item.items[0]`,
    open: ['Layout'],
    input: NAMES[axis],
    at: { path: `${ITEM}.item.items[0]`, keys: ['box', axis] },
  },
]);

const BODY = 'sections.body';
const EMPTY_BODY = 'sections:\n  body:\n    type: flow\n    items: []\n';

/** The wire takes the region only whole, so its unset state is no `box` at all. */
const region = AXES.map(
  (axis): Entry => ({
    key: `BoxSpec.${axis}`,
    field: 'body region',
    screen: 'panel',
    document: EMPTY_BODY.replace('items:', 'box: { x: 1, y: 1, w: 1, h: 1 }\n    items:'),
    unsetDocument: EMPTY_BODY,
    select: BODY,
    input: NAMES[axis],
    at: { path: BODY, keys: ['box', axis] },
  }),
);

const gaps: readonly Entry[] = [
  {
    key: 'Body.flow.gap',
    field: 'body gap',
    screen: 'panel',
    document: EMPTY_BODY,
    select: BODY,
    input: 'Space between items',
    at: { path: BODY, keys: ['gap'] },
  },
  {
    key: 'Item.repeat_flow.gap',
    field: 'card gap',
    screen: 'panel',
    document: CARDS,
    select: ITEM,
    input: 'Space between cards',
    at: { path: ITEM, keys: ['gap'] },
  },
];

export const BOX_ENTRIES: readonly Entry[] = [...box, ...card, ...region, ...gaps];
