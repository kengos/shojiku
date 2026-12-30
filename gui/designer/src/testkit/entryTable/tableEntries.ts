// The rows of a table's own sizes: its columns, rows, cells and heading groups.

import { type Entry, ITEM, itemDocument } from './entry';

/** A table of nine columns, which bound what a heading group covers. */
function table(groups = ''): string {
  const columns = Array(9).fill('{ label: a }').join(', ');
  return itemDocument(`{ type: table, data: { key: rows },${groups} columns: [${columns}] }`);
}

/** A field of the content tab's "Rows and cells". */
function rowsAndCells(key: string, field: string, input: string, keys: readonly string[]): Entry {
  return {
    key,
    field,
    screen: 'panel',
    document: table(),
    select: ITEM,
    open: ['Rows and cells'],
    input,
    at: { path: ITEM, keys },
  };
}

const ONE_COLUMN = itemDocument('{ type: table, data: { key: rows }, columns: [{ label: a }] }');
const COLUMN = `${ITEM}.columns[0]`;
const GROUP = `${ITEM}.headerGroups[0]`;

export const TABLE_ENTRIES: readonly Entry[] = [
  {
    key: 'Column.width',
    field: 'column form',
    screen: 'panel',
    document: ONE_COLUMN,
    select: COLUMN,
    input: 'Column width',
    at: { path: COLUMN, keys: ['width'] },
  },
  {
    key: 'Column.width',
    field: 'column sheet',
    screen: 'columnSheet',
    document: ONE_COLUMN,
    select: ITEM,
    input: 'Column width',
    at: { path: COLUMN, keys: ['width'] },
  },
  // The rows are fixed while `row.height` is there, so each of the first two
  // fields is shown only while the other key is not written.
  rowsAndCells('RowSpec.height', 'fixed row', 'Row height', ['row', 'height']),
  rowsAndCells('RowSpec.minHeight', 'least row', 'Minimum height', ['row', 'minHeight']),
  rowsAndCells('TableHeaderSpec.height', 'header row', 'Header row height', ['header', 'height']),
  rowsAndCells('Item.table.cellPadding', 'cell padding', 'Cell padding', ['cellPadding']),
  {
    key: 'HeaderGroup.span',
    field: 'heading group',
    screen: 'panel',
    document: table(' headerGroups: [{ label: a }],'),
    select: GROUP,
    input: 'Columns covered',
    at: { path: GROUP, keys: ['span'] },
  },
];
