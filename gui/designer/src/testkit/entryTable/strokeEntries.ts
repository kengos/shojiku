// The rows of strokes: a border's width and corners, a shape's outline, a
// manuscript grid's ruling and a line.

import { type Entry, ITEM, itemDocument } from './entry';
import { tableRowEntries } from './tableRowPlaces';

/** A width in the style of the item in `item`, or in the one at `style` under it,
 * whose field is behind `open`. */
function stroke(
  key: string,
  field: string,
  item: string,
  open: readonly string[],
  input: string,
  keys: readonly string[],
  style: readonly string[] = ['style'],
): Entry {
  return {
    key,
    field,
    screen: 'panel',
    document: itemDocument(item),
    select: ITEM,
    open,
    input,
    at: { path: ITEM, keys: [...style, ...keys] },
  };
}

const RECT = '{ type: rect }';

/** The border fields hold a pen, and a click on "All sides" or on one border of
 * the picture writes it. */
function pen(key: string, field: string, keys: readonly string[], then: string): Entry {
  return {
    ...stroke(key, field, RECT, ['Style'], 'Line width', keys),
    gesture: { press: then, holdsValue: true },
  };
}

function edgePen(side: string, then: string): Entry {
  return pen(`Style.borderWidth.${side}`, 'border pen, one edge', ['borderWidth', side], then);
}

export const STROKE_ENTRIES: readonly Entry[] = [
  pen('Style.borderWidth', 'border pen, all', ['borderWidth'], 'All sides'),
  edgePen('top', 'Top border'),
  edgePen('right', 'Right border'),
  edgePen('bottom', 'Bottom border'),
  edgePen('left', 'Left border'),
  stroke('Style.borderRadius', 'item corners', RECT, ['Style'], 'Corner radius', ['borderRadius']),
  stroke(
    'Style.borderRadius',
    'text corners',
    '{ type: text, text: a }',
    ['Style', 'Fill and border'],
    'Corner radius',
    ['borderRadius'],
  ),
  stroke(
    'Style.borderRadius',
    'container corners',
    '{ type: container, items: [] }',
    ['Style'],
    'Corner radius',
    ['borderRadius'],
  ),
  {
    key: 'Style.borderRadius',
    field: 'cell frame corners',
    screen: 'panel',
    document: itemDocument('{ type: repeat, data: { key: rows }, cell: { items: [] } }'),
    select: `${ITEM}.cell`,
    open: ['More settings'],
    input: 'Corner radius',
    at: { path: `${ITEM}.cell`, keys: ['style', 'borderRadius'] },
  },
  {
    ...stroke('Style.borderRadius', 'border menu corners', RECT, ['Border'], 'Corner radius', [
      'borderRadius',
    ]),
    screen: 'toolbar',
  },
  stroke('Style.borderWidth', 'shape outline', '{ type: ellipse }', ['Style'], 'Border width', [
    'borderWidth',
  ]),
  stroke(
    'Style.borderWidth',
    'outline of a circled text',
    '{ type: text, text: a, mark: {} }',
    [],
    'Border width',
    ['borderWidth'],
    ['mark', 'style'],
  ),
  stroke(
    'Style.borderWidth',
    'manuscript ruling',
    '{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }',
    ['Layout'],
    'Ruling width',
    ['borderWidth'],
  ),
  ...tableRowEntries('borderWidth', 'Border width', { more: true }),
  ...tableRowEntries('borderRadius', 'Corner radius', { more: true }),
  stroke(
    'LineStyle.width',
    'line',
    '{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 9 } }',
    ['Style'],
    'Line width',
    ['width'],
  ),
];
