// What the sections of a table that have rows (`tableKeyRows.ts`) say while they
// are closed: the section's summary, or, where one of its rows cannot show its
// value, that it cannot, in the row's own words. The summary would leave such a
// value out, or say something else of it.

import type { ReadFn } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';
import { type KeyRowChoice, type KeyRowList, keyRowList } from './schema/keyRowList';
import { hasUnshown } from './schema/SchemaFields';
import { emptySummary, pagesSummary, rowsSummary, type SummaryI18n } from './tableContentSummaries';
import { styleSummary } from './tableDecorationSummaries';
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

/** `undefined`: an object that has no rows. */
function unlessUnshown(
  { t }: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  summary: string,
): string {
  const unshown = rows.some(
    (list) => list !== undefined && hasUnshown(list.fields, list.values, list.context),
  );
  return unshown ? t('panel.schema.readOnly.value') : summary;
}

const rowsOf = ({ i18n, read, capabilities }: ClosedTable, choice: KeyRowChoice) =>
  keyRowList(i18n.t, read, capabilities, choice);

export function closedRows(table: ClosedTable): string {
  const { i18n, read, path, capabilities } = table;
  const settings = readTableSettings(read(path));
  const heights = hasCapability(capabilities, 'table.row.height');
  return unlessUnshown(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.rows(path)), minHeightRow(i18n.t, read, capabilities, path)],
    rowsSummary(i18n, settings, heights),
  );
}

export function closedPages(table: ClosedTable, mode: 'flow' | 'bounded'): string {
  const { i18n, read, path, capabilities } = table;
  const keep = hasCapability(capabilities, 'table.keepTogether');
  return unlessUnshown(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.pages(path, mode))],
    pagesSummary(i18n, readTableSettings(read(path)), mode, keep),
  );
}

export function closedEmpty(table: ClosedTable): string {
  const { i18n, read, path, capabilities } = table;
  const merge = hasCapability(capabilities, 'table.mergeEmptyCells');
  return unlessUnshown(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.empty(path))],
    emptySummary(i18n, readTableSettings(read(path)), merge),
  );
}

export function closedStyle(table: ClosedTable): string {
  const { i18n, read, path, capabilities } = table;
  const raw = read(path);
  const view = readTableStyle(raw);
  // Without the key, the row says that the switch has no effect.
  const hiddenHeader =
    view.hiddenHeader && hasCapability(capabilities, 'table.header.visuallyHidden');
  return unlessUnshown(
    i18n,
    [rowsOf(table, TABLE_KEY_ROWS.style(path))],
    styleSummary(i18n, { ...view, hiddenHeader }, gridWidthOf(raw)),
  );
}
