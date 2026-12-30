// The rows of the grids an item is itself laid out by: a repeat's sheet of cells
// and a manuscript grid.

import { type Entry, ITEM, itemDocument } from './entry';

/** A field of the item's `grid`, on its placement tab. */
function gridField(
  shape: string,
  document: string,
  field: string,
  key: string,
  input: string,
): Entry {
  return {
    key: `${shape}.${key}`,
    field,
    screen: 'panel',
    document,
    select: ITEM,
    open: ['Layout'],
    input,
    at: { path: ITEM, keys: ['grid', key] },
  };
}

const REPEAT = itemDocument(
  '{ type: repeat, data: { key: rows }, grid: { direction: row }, cell: { items: [] } }',
);

const CHAR_GRID = itemDocument('{ type: char_grid, text: a, grid: { charsPerLine: 9, lines: 9 } }');

/** The count under test starts out empty: `null`. */
function manuscriptCount(key: string, input: string): Entry {
  const document = CHAR_GRID.replace(`${key}: 9`, `${key}: null`);
  return gridField('CharGridSpec', document, 'manuscript count', key, input);
}

export const SHEET_ENTRIES: readonly Entry[] = [
  gridField('GridSpec', REPEAT, 'repeat count', 'columns', 'Columns'),
  gridField('GridSpec', REPEAT, 'repeat count', 'rows', 'Rows'),
  gridField('GridSpec', REPEAT, 'repeat gap', 'columnGap', 'Column gap'),
  gridField('GridSpec', REPEAT, 'repeat gap', 'rowGap', 'Row gap'),
  manuscriptCount('charsPerLine', 'Cells per line'),
  manuscriptCount('lines', 'Lines'),
  gridField('CharGridSpec', CHAR_GRID, 'manuscript length', 'cellSize', 'Cell size'),
  gridField('CharGridSpec', CHAR_GRID, 'manuscript length', 'lineGap', 'Line gap'),
  gridField('CharGridSpec', CHAR_GRID, 'manuscript length', 'charGap', 'Cell gap'),
];
