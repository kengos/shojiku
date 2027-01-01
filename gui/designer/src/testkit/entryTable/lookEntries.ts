// The rows of letter spacing, opacity, the size of a ruby and the room inside
// the circle around a text.

import { type Entry, ITEM, itemDocument } from './entry';
import { tableRowEntries } from './tableRowPlaces';

const TEXT = itemDocument('{ type: text, text: a }');
const CONTAINER = itemDocument('{ type: container, items: [] }');
const REPEAT = itemDocument('{ type: repeat, data: { key: rows }, cell: { items: [] } }');
const LINE = itemDocument('{ type: line, from: { x: 0, y: 0 }, to: { x: 9, y: 9 } }');

function itemField(entry: Omit<Entry, 'screen' | 'select' | 'at'>, keys: readonly string[]): Entry {
  return { ...entry, screen: 'panel', select: ITEM, at: { path: ITEM, keys } };
}

/** Shown in %, so 0.7 is the value a typed entry replaces. */
function opacity(key: string, field: string, document: string): Entry {
  return itemField(
    { key, field, document, open: ['Style', 'Opacity'], input: 'Opacity', held: '0.7' },
    ['style', 'opacity'],
  );
}

export const LOOK_ENTRIES: readonly Entry[] = [
  itemField(
    {
      key: 'Style.letterSpacing',
      field: 'item text',
      document: TEXT,
      open: ['Style'],
      input: 'Letter spacing',
    },
    ['style', 'letterSpacing'],
  ),
  itemField(
    {
      key: 'Style.letterSpacing',
      field: 'container text',
      document: CONTAINER,
      open: ['Style', 'Text'],
      input: 'Letter spacing',
    },
    ['style', 'letterSpacing'],
  ),
  itemField(
    {
      key: 'Style.letterSpacing',
      field: 'table text',
      document: itemDocument('{ type: table, data: { key: rows }, columns: [{ label: a }] }'),
      open: ['Style', 'Text (whole table)'],
      input: 'Letter spacing',
    },
    ['style', 'letterSpacing'],
  ),
  {
    key: 'Style.letterSpacing',
    field: 'cell frame text',
    screen: 'panel',
    document: REPEAT,
    select: `${ITEM}.cell`,
    open: ['More settings'],
    input: 'Letter spacing',
    at: { path: `${ITEM}.cell`, keys: ['style', 'letterSpacing'] },
  },
  ...tableRowEntries('letterSpacing', 'Letter spacing', { more: true }),
  opacity('Style.opacity', 'text opacity, in %', TEXT),
  opacity('Style.opacity', 'rectangle opacity, in %', itemDocument('{ type: rect }')),
  opacity('Style.opacity', 'shape opacity, in %', itemDocument('{ type: ellipse }')),
  opacity('Style.opacity', 'container opacity, in %', CONTAINER),
  opacity(
    'Style.opacity',
    'manuscript opacity, in %',
    itemDocument('{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }'),
  ),
  {
    key: 'Style.opacity',
    field: 'cell frame opacity, in %',
    screen: 'panel',
    document: REPEAT,
    select: `${ITEM}.cell`,
    open: ['More settings'],
    input: 'Opacity',
    at: { path: `${ITEM}.cell`, keys: ['style', 'opacity'] },
    held: '0.7',
  },
  itemField(
    {
      key: 'Style.opacity',
      field: 'circle opacity, in %',
      document: itemDocument('{ type: text, text: a, mark: {} }'),
      input: 'Opacity',
      held: '0.7',
    },
    ['mark', 'style', 'opacity'],
  ),
  ...tableRowEntries('opacity', 'Opacity', { more: true, held: '0.7' }),
  opacity('LineStyle.opacity', 'line opacity, in %', LINE),
  itemField(
    {
      key: 'Item.text.rubySize',
      field: 'text ruby',
      document: itemDocument('{ type: text, text: a, ruby: [{ base: a, text: b }] }'),
      input: 'Ruby size',
    },
    ['rubySize'],
  ),
  itemField(
    {
      key: 'Item.char_grid.rubySize',
      field: 'manuscript ruby',
      document: itemDocument('{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }'),
      open: ['Layout'],
      input: 'Ruby size',
    },
    ['rubySize'],
  ),
  itemField(
    {
      key: 'TextMark.padding',
      field: 'circle around a text',
      document: itemDocument('{ type: text, text: a, mark: {} }'),
      input: 'Space between text and circle',
    },
    ['mark', 'padding'],
  ),
];
