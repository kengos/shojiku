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
    field: 'banded rows',
    table: '',
    open: ['Style', 'More settings for banded rows'],
    path: ITEM,
    style: ['row', 'alternateStyle'],
  },
  {
    field: 'conditional rule',
    table: ' row: { conditionalStyles: [{ when: { key: n } }] },',
    open: ['Style', 'Conditional formatting', 'When n is yes'],
    path: `${ITEM}.row.conditionalStyles[0]`,
    style: ['style'],
  },
];

/** The disclosure the less common keys of a place are behind; those of the banded rows
 * are all behind one. */
const MORE = 'More settings';

/** The field `input` of the style key `key`, in each place. */
export const tableRowEntries = (
  key: string,
  input: string,
  { more = false, held }: { readonly more?: boolean; readonly held?: string } = {},
): readonly Entry[] =>
  PLACES.map(({ field, table, open, path, style }) => ({
    key: `Style.${key}`,
    field,
    screen: 'panel',
    document: itemDocument(`{ type: table, data: { key: rows },${table} columns: [{ label: a }] }`),
    select: ITEM,
    open: more && !open.some((step) => step.startsWith(MORE)) ? [...open, MORE] : open,
    input,
    at: { path, keys: [...style, key] },
    held,
  }));
