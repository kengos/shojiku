// What a table column RENDERS per row — its kind — and which kinds the engine
// lets the panel offer. A column prints its bound value as text (the default),
// as a QR code or as an image (`type:`), or it carries a `cell:` sub-template of
// freely placed items instead of a binding. `cell` wins over `type`, the way the
// engine's layout draws the `cell` when a column authors both.
//
// The kinds are the engine's values of `type` (its key catalog lists them) and
// `cell`. The offered set follows the engine's capability keys, plus the kind the
// column ALREADY has: a column an older engine cannot author still shows what it
// is, so the control never claims a document the user can see is something else.
// `type` is a closed engine enum, so no other spelling reaches here as a valid
// document; a non-string or unknown one reads as the default text.

import { enumValues } from '@shojiku/designer-core';
import { choiceLabel } from '../i18n/choiceLabel';
import { record } from '../wire/record';
import { offeredValues } from './engineSupport';
import { hasCapability } from './itemPanelProps';

/** A value of the engine's `ColumnType`, or `cell`. */
export type ColumnKind = string;

/** The engine's name for the values a column's `type` takes. */
const COLUMN_TYPE = 'ColumnType';

/** The capability that admits `type: qr_code | image` on a column. */
export const COLUMN_TYPE_CAPABILITY = 'table.column.type';
/** The capability that admits a column's `cell:` sub-template. */
export const COLUMN_CELL_CAPABILITY = 'table.column.cell';

/** The kind of one materialized column entry (hostile shapes read as text). */
export function columnKindOf(column: unknown): ColumnKind {
  const entry = record(column);
  if (entry === undefined) {
    return 'text';
  }
  if (Object.hasOwn(entry, 'cell') && record(entry.cell) !== undefined) {
    return 'cell';
  }
  const type = Object.hasOwn(entry, 'type') ? entry.type : undefined;
  return typeof type === 'string' && enumValues(COLUMN_TYPE).includes(type) ? type : 'text';
}

/** What the control calls a kind. */
export function columnKindLabel(t: (key: string) => string, kind: ColumnKind): string {
  return choiceLabel(t, 'panel.column.kind', kind);
}

/** The kinds the control offers for a column of kind `current`: the engine's
 * types in the catalog's order, then `cell`. `undefined` capabilities = the
 * bundled engine, which has them all. */
export function offeredKinds(
  current: ColumnKind,
  capabilities: readonly string[] | undefined,
): readonly ColumnKind[] {
  const typed = hasCapability(capabilities, COLUMN_TYPE_CAPABILITY);
  const types = offeredValues(capabilities, COLUMN_TYPE);
  const cell = hasCapability(capabilities, COLUMN_CELL_CAPABILITY);
  return [...enumValues(COLUMN_TYPE), 'cell'].filter(
    (kind) =>
      kind === current ||
      kind === 'text' ||
      (kind === 'cell' ? cell : typed && types.includes(kind)),
  );
}
