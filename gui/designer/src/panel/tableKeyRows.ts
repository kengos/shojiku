// Which rows stand in each section of a table's settings (`schema/keyRowList.ts`).
// The keys the engine has added since are not here: they stand in the
// "More settings" of the row and of the header.
// The body of the section draws them, and the closed section says what they do.

import { type ReadFn, surfaceFields } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';
import { COMPOSITES } from './schema/composites';
import { type FieldValues, isSet, partValues } from './schema/fieldEdit';
import { sectionKeys } from './schema/keyPlaces';
import type { KeyRowChoice, KeyRowList } from './schema/keyRowList';
import { takesStyle } from './schema/styleRowList';
import { type StyleRows, type StyleRowsProps, styleRows } from './schema/styleRows';
import type { Translate } from './styleLabels';
import { readTableSettings } from './tableSettingsModel';
import { readTableStyle } from './tableStyleModel';

type SectionRows = KeyRowChoice & { readonly section: string };

const ofTable = (path: string, section: string): SectionRows => ({
  target: { surface: { kind: 'item', type: 'table' }, path, base: [] },
  section,
});

/** By section, the rows of the table at `path`. */
export const TABLE_KEY_ROWS = {
  rows: (path: string) => ofTable(path, 'rows'),
  pages: (path: string, mode: 'flow' | 'bounded'): SectionRows => ({
    ...ofTable(path, 'pages'),
    // A table drawn as one block reads none of the keys about pages.
    notOffered: mode === 'bounded' ? sectionKeys('Item.table').pages : undefined,
  }),
  empty: (path: string) => ofTable(path, 'empty'),
  style: (path: string): SectionRows => ({
    target: { surface: { kind: 'shape', shape: 'TableHeaderSpec' }, path, base: ['header'] },
    section: 'style',
  }),
};

/** Whether the engine takes a style of a table, and with it those of its rows. */
export const takesTableStyle = (capabilities: readonly string[] | undefined): boolean =>
  takesStyle({ kind: 'itemStyle', type: 'table' }, capabilities);

/** The fill of the table itself: its row is not with those of the border, which the
 * catalog's sections put it with, but with the look of the table, the place to shade
 * its rows. */
export const TABLE_FILL = 'backgroundColor';

/** The row of the table's own fill. The engine draws none, so there is one only while
 * the document has it, and it says where to set a fill instead: with the table styles,
 * which are there on an engine that takes a style of a table. */
export function tableFillRow(t: Translate, props: StyleRowsProps): KeyRowList {
  const { fields, values, context } = styleRows(t, props, {});
  const note = takesTableStyle(props.capabilities) ? t('panel.tableStyle.fillIgnored') : undefined;
  return {
    fields: fields.filter(({ key }) => key === TABLE_FILL),
    values,
    context: { ...context, removableNote: () => note },
  };
}

/** The rows of the banded rows' style. Their background is not with them while the
 * switch and the swatch of the band colour show it: it has a row where there is no
 * switch, on an engine that takes no style of a table, and for a value that is no text,
 * over which the switch is off. */
export function stripeRows(t: Translate, props: StyleRowsProps): StyleRows {
  const rows = styleRows(t, props, { part: 'alternateRow' });
  const { zebra } = readTableStyle(props.controller.read(props.path));
  const switched =
    takesTableStyle(props.capabilities) && (zebra !== '' || !isSet(rows.values, TABLE_FILL));
  return switched ? { ...rows, fields: rows.fields.filter(({ key }) => key !== TABLE_FILL) } : rows;
}

/** The row of the `row.minHeight` of the table at `path`, under the height of
 * its fixed rows; `undefined` while the rows are auto, or where the engine has
 * no row heights. `keyPlaces.ts` gives the key to the row heights
 * (`TableRowHeights.tsx`), so no other row shows it. */
export function minHeightRow(
  t: Translate,
  read: ReadFn,
  capabilities: readonly string[] | undefined,
  path: string,
): KeyRowList | undefined {
  const table = read(path);
  if (
    !hasCapability(capabilities, 'table.row.height') ||
    readTableSettings(table).rowMode !== 'fixed'
  ) {
    return undefined;
  }
  return {
    fields: surfaceFields({ kind: 'shape', shape: 'RowSpec' }, COMPOSITES)
      .filter(({ key }) => key === 'minHeight')
      .map((field) => ({ ...field, editable: false })),
    // Fixed rows have a `row` that is a map.
    values: partValues(table as FieldValues, ['row']) as FieldValues,
    context: {
      shape: 'RowSpec',
      unset: 'initial',
      removableNote: () => t('panel.tableSettings.minHeightFixed'),
    },
  };
}
