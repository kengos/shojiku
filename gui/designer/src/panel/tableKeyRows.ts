// Which rows stand in each section of a table's settings (`schema/keyRowList.ts`).
// The keys the engine has added since are not here: they stand in the
// "More settings" of the row and of the header.
// The body of the section draws them, and the closed section asks them whether
// each can show its value.

import { type ReadFn, surfaceFields } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';
import { COMPOSITES } from './schema/composites';
import { type FieldValues, partValues } from './schema/fieldEdit';
import { sectionKeys } from './schema/keyPlaces';
import type { KeyRowChoice, KeyRowList } from './schema/keyRowList';
import type { Translate } from './styleLabels';
import { readTableSettings } from './tableSettingsModel';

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
