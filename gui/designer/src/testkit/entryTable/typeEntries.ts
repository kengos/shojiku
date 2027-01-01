// The rows of the font size and the line height, wherever a field writes them.

import { type Entry, ITEM, itemDocument } from './entry';
import { tableRowEntries } from './tableRowPlaces';

const TEXT = itemDocument('{ type: text, text: a }');
const COLUMN = `${ITEM}.columns[0]`;
const GROUP = `${ITEM}.headerGroups[0]`;

/** The places that write both keys. The named style's form writes on save. */
const both = (
  [
    ['fontSize', 'Font size'],
    ['lineHeight', 'Line height'],
  ] as const
).flatMap(([key, input]): Entry[] => [
  {
    key: `Style.${key}`,
    field: 'item text',
    screen: 'panel',
    document: TEXT,
    select: ITEM,
    open: ['Style'],
    input,
    at: { path: ITEM, keys: ['style', key] },
  },
  {
    key: `Style.${key}`,
    field: 'named style',
    screen: 'document',
    document: 'styles:\n  s: { color: red }\n',
    open: ['Styles', 's'],
    input,
    at: { keys: ['styles', 's', key] },
    gesture: { press: 'Save' },
  },
  {
    key: `Style.${key}`,
    field: 'document defaults',
    screen: 'document',
    document: 'defaults:\n  style: { color: red }\n',
    open: ['Normal text'],
    input,
    at: { keys: ['defaults', 'style', key] },
  },
]);

const sizes: readonly Entry[] = [
  // Unset, a manuscript's text is sized by its cell, so the field shows no value.
  {
    key: 'Style.fontSize',
    field: 'manuscript text',
    screen: 'panel',
    document: itemDocument('{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }'),
    select: ITEM,
    open: ['Style'],
    input: 'Font size',
    at: { path: ITEM, keys: ['style', 'fontSize'] },
  },
  {
    key: 'Style.fontSize',
    field: 'toolbar',
    screen: 'toolbar',
    document: TEXT,
    select: ITEM,
    input: 'Font size',
    at: { path: ITEM, keys: ['style', 'fontSize'] },
  },
  {
    key: 'Style.fontSize',
    field: 'column',
    screen: 'panel',
    document: itemDocument('{ type: table, data: { key: rows }, columns: [{ label: a }] }'),
    select: COLUMN,
    input: 'Font size',
    at: { path: COLUMN, keys: ['style', 'fontSize'] },
  },
  {
    key: 'Style.fontSize',
    field: 'heading group',
    screen: 'panel',
    document: itemDocument(
      '{ type: table, data: { key: rows }, headerGroups: [{ label: a, span: 1 }], columns: [{ label: a }] }',
    ),
    select: GROUP,
    input: 'Font size',
    at: { path: GROUP, keys: ['style', 'fontSize'] },
  },
  {
    key: 'Style.fontSize',
    field: 'text fragment',
    screen: 'panel',
    document: itemDocument('{ type: text, spans: [{ text: a }] }'),
    select: ITEM,
    input: 'Font size for fragment 1',
    at: { path: `${ITEM}.spans[0]`, keys: ['style', 'fontSize'] },
  },
];

const CONTAINER = itemDocument('{ type: container, items: [] }');
const REPEAT = itemDocument('{ type: repeat, data: { key: rows }, cell: { items: [] } }');

/** The fields of a box: what is inside it is drawn with these. */
const box = (entry: Pick<Entry, 'field' | 'document' | 'open'>, path: string): readonly Entry[] =>
  (
    [
      ['fontSize', 'Font size'],
      ['lineHeight', 'Line height'],
    ] as const
  ).map(([key, input]) => ({
    ...entry,
    key: `Style.${key}`,
    screen: 'panel',
    select: path,
    input,
    at: { path, keys: ['style', key] },
  }));

const TABLE = itemDocument('{ type: table, data: { key: rows }, columns: [{ label: a }] }');

/** `both` in the table's order: the item first, the two forms last. */
export const TYPE_ENTRIES: readonly Entry[] = [
  ...both.filter(({ field }) => field === 'item text'),
  ...box({ field: 'container text', document: CONTAINER, open: ['Style', 'Text'] }, ITEM),
  ...box({ field: 'cell frame text', document: REPEAT }, `${ITEM}.cell`),
  ...(
    [
      ['fontSize', 'Font size'],
      ['lineHeight', 'Line height'],
    ] as const
  ).map(
    ([key, input]): Entry => ({
      key: `Style.${key}`,
      field: 'table text',
      screen: 'panel',
      document: TABLE,
      select: ITEM,
      open: ['Style', 'Text (whole table)'],
      input,
      at: { path: ITEM, keys: ['style', key] },
    }),
  ),
  ...tableRowEntries('fontSize', 'Font size'),
  ...tableRowEntries('lineHeight', 'Line height'),
  ...sizes,
  ...both.filter(({ field }) => field !== 'item text'),
];
