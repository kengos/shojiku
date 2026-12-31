// What the sections of a table that have rows (`tableKeyRows.ts`) say while they
// are closed: the words each has for some of its keys, over its rows
// (`closedSummary.ts`).

import type { ReadFn } from '@shojiku/designer-core';
import { closedSummary } from './closedSummary';
import { hasCapability } from './itemPanelProps';
import { type KeyRowChoice, type KeyRowList, keyRowList } from './schema/keyRowList';
import { emptyParts, pagesParts, rowsParts, type SummaryI18n } from './tableContentSummaries';
import { styleParts } from './tableDecorationSummaries';
import { minHeightRow, TABLE_KEY_ROWS } from './tableKeyRows';
import { readTableSettings } from './tableSettingsModel';
import { gridWidthOf, readTableStyle } from './tableStyleModel';

/** The table at `path`, as its sections read it. */
export interface ClosedTable {
  readonly i18n: SummaryI18n;
  readonly read: ReadFn;
  readonly path: string;
  readonly capabilities: readonly string[] | undefined;
}

const rowsOf = ({ i18n, read, capabilities }: ClosedTable, choice: KeyRowChoice) =>
  keyRowList(i18n.t, read, capabilities, choice);

export function closedRows(table: ClosedTable): string {
  const { i18n, read, path, capabilities } = table;
  const heights = hasCapability(capabilities, 'table.row.height');
  return closedSummary(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.rows(path)), minHeightRow(i18n.t, read, capabilities, path)],
    rowsParts(i18n, readTableSettings(read(path)), heights),
  );
}

export function closedPages(table: ClosedTable, mode: 'flow' | 'bounded'): string {
  const { i18n, read, path, capabilities } = table;
  const keep = hasCapability(capabilities, 'table.keepTogether');
  return closedSummary(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.pages(path, mode))],
    pagesParts(i18n, readTableSettings(read(path)), mode, keep),
    i18n.t('panel.tableSection.pages.none'),
  );
}

export function closedEmpty(table: ClosedTable): string {
  const { i18n, read, path, capabilities } = table;
  const merge = hasCapability(capabilities, 'table.mergeEmptyCells');
  return closedSummary(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.empty(path))],
    emptyParts(i18n, readTableSettings(read(path)), merge),
  );
}

/** `fill` is the row of the table's own fill (`tableFillRow`), the only one the section
 * has on an engine that takes no style of a table. */
export function closedStyle(table: ClosedTable, fill: KeyRowList): string {
  const { i18n, read, path, capabilities } = table;
  if (!hasCapability(capabilities, 'table.style')) {
    return closedSummary(i18n, [fill]);
  }
  const raw = read(path);
  const view = readTableStyle(raw);
  // Without the key, the row says that the switch has no effect.
  const hiddenHeader =
    view.hiddenHeader && hasCapability(capabilities, 'table.header.visuallyHidden');
  return closedSummary(
    i18n,
    [fill, rowsOf(table, TABLE_KEY_ROWS.style(path))],
    styleParts(i18n, { ...view, hiddenHeader }, gridWidthOf(raw)),
  );
}
