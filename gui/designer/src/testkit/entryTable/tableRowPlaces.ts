// The styles of the rows of a table, each as a row of the entry table: where its
// fields are and what they write to.

import { type Entry, ITEM, itemDocument } from './entry';

interface RowsPlace {
  readonly field: string;
  readonly table: string;
  readonly open: readonly string[];
  readonly path: string;
  readonly style: readonly string[];
}

const PLACES: readonly RowsPlace[] = [
  {
    field: 'header row',
    table: '',
    open: ['Style', 'Header row format'],
    path: ITEM,
    style: ['header', 'style'],
  },
  {
    field: 'body rows',
    table: '',
    open: ['Style', 'Body row format'],
    path: ITEM,
    style: ['row', 'style'],
  },
  {
    field: 'conditional rule',
    table: ' row: { conditionalStyles: [{ when: { key: n } }] },',
    open: ['Style', 'Conditional formatting', 'When n is yes'],
    path: `${ITEM}.row.conditionalStyles[0]`,
    style: ['style'],
  },
];

/** The field `input` of the style key `key`, in each place. */
export const tableRowEntries = (key: string, input: string): readonly Entry[] =>
  PLACES.map(({ field, table, open, path, style }) => ({
    key: `Style.${key}`,
    field,
    screen: 'panel',
    document: itemDocument(`{ type: table, data: { key: rows },${table} columns: [{ label: a }] }`),
    select: ITEM,
    open,
    input,
    at: { path, keys: [...style, key] },
  }));
