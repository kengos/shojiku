// Pure model for a table's ROW and PAGE settings as the wire carries them: the
// body-row height (auto with a floor, or fixed), the header row's height, the
// cell padding, what an empty array draws, empty-cell merging and the three
// pagination flags. Authored values only, read off the materialized table node;
// the write side is `tableSettingsOps`.
//
// The document is untrusted: a `row` that is a list, a `header` that is a
// string or a table that is not a map at all degrade to the engine defaults
// rather than throwing. Lengths are reported VERBATIM (a number stringified), so
// an authored `50%` stays on screen and is never rewritten by a field that only
// displayed it. The booleans are read STRICTLY: only a real `true` or `false`
// moves a flag off the engine's own default.

import { enumValues } from '@shojiku/designer-core';
import { readLength } from '../canvas/lengths';
import { record } from '../wire/record';
import { shapeDefault, shapeFlag } from './engineDefaults';
import { isSet } from './schema/fieldEdit';

/** The auto-row floor when `row.minHeight` is unset (pt). The height steppers
 * start from it. */
export function defaultRowMinHeight(): number {
  return Number(shapeDefault('RowSpec', 'minHeight'));
}

/** Where an unset header height steps from (pt): the header row is never
 * shorter than the body rows' floor. */
export function headerHeightBase(view: TableSettingsView): number {
  const floor = readLength(view.minHeight);
  return floor !== null && floor.pt > 0 ? floor.pt : defaultRowMinHeight();
}

/** The `cellPadding` when unset (pt). */
export function defaultCellPadding(): number {
  return Number(shapeDefault('Item.table', 'cellPadding'));
}

/** What the engine does with zero rows when `emptyBehavior` is unset. */
export function defaultEmptyBehavior(): string {
  return shapeDefault('Item.table', 'emptyBehavior');
}

/** The table's four switches, by the key each one writes. */
export type TableFlag = 'autoPageBreak' | 'repeatHeader' | 'keepTogether' | 'mergeEmptyCells';

/** The state of a switch when its key is unset. */
export function defaultFlag(flag: TableFlag): boolean {
  return shapeFlag('Item.table', flag);
}

export interface TableSettingsView {
  /** `fixed` exactly when `row.height` is set (a `~` is not) — the engine lets
   * it win over `row.minHeight`, so its presence is what the mode IS. */
  readonly rowMode: 'auto' | 'fixed';
  readonly rowHeight: string;
  readonly minHeight: string;
  /** Whether `row.minHeight` is present at all — a value the text cannot show
   * (a map, a boolean) still has to leave with the fixed switch. */
  readonly minHeightAuthored: boolean;
  readonly headerHeight: string;
  readonly cellPadding: string;
  readonly emptyBehavior: string;
  readonly mergeEmptyCells: boolean;
  readonly autoPageBreak: boolean;
  readonly repeatHeader: boolean;
  readonly keepTogether: boolean;
}

/** An own key's value, never one reached through the prototype. */
function own(map: Record<string, unknown> | undefined, key: string): unknown {
  return map !== undefined && Object.hasOwn(map, key) ? map[key] : undefined;
}

/** A length as its display text: a finite number stringified, a string as-is,
 * anything else (unset, garbage) `''`. */
function lengthText(value: unknown): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  return typeof value === 'string' ? value : '';
}

/** A switch's state: the authored boolean, or the default for anything else. */
function flagState(table: Record<string, unknown> | undefined, flag: TableFlag): boolean {
  const value = own(table, flag);
  return typeof value === 'boolean' ? value : defaultFlag(flag);
}

export function readTableSettings(raw: unknown): TableSettingsView {
  const table = record(raw);
  const row = record(own(table, 'row'));
  const header = record(own(table, 'header'));
  const rowHeight = own(row, 'height');
  const emptyBehavior = own(table, 'emptyBehavior');
  return {
    rowMode: isSet(row ?? {}, 'height') ? 'fixed' : 'auto',
    rowHeight: lengthText(rowHeight),
    minHeight: lengthText(own(row, 'minHeight')),
    minHeightAuthored: own(row, 'minHeight') !== undefined,
    headerHeight: lengthText(own(header, 'height')),
    cellPadding: lengthText(own(table, 'cellPadding')),
    emptyBehavior:
      enumValues('EmptyBehavior').find((value) => value === emptyBehavior) ??
      defaultEmptyBehavior(),
    mergeEmptyCells: flagState(table, 'mergeEmptyCells'),
    autoPageBreak: flagState(table, 'autoPageBreak'),
    repeatHeader: flagState(table, 'repeatHeader'),
    keepTogether: flagState(table, 'keepTogether'),
  };
}
