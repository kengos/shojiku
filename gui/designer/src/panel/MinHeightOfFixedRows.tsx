// The `row.minHeight` of a table whose rows are fixed: its value, what it still
// does (a header row whose height is auto is held up to it), and the button that
// removes it. `keyPlaces.ts` gives the key to the row heights
// (`TableRowHeights.tsx`), so no other row shows it.

import { surfaceFields } from '@shojiku/designer-core';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { applyPanelOp } from './model';
import { COMPOSITES } from './schema/composites';
import { type FieldValues, fieldEditOp, partValues } from './schema/fieldEdit';
import { SchemaFields } from './schema/SchemaFields';

export function MinHeightOfFixedRows({
  path,
  controller,
  below,
}: {
  /** The table. */
  readonly path: string;
  readonly controller: EditorController;
  /** What takes the focus once the row is gone. */
  readonly below: () => HTMLElement | undefined;
}) {
  const { t } = useI18n();
  const fields = surfaceFields({ kind: 'shape', shape: 'RowSpec' }, COMPOSITES);
  return (
    <SchemaFields
      fields={fields
        .filter(({ key }) => key === 'minHeight')
        .map((field) => ({ ...field, editable: false }))}
      // Fixed rows have a `row` that is a map.
      values={partValues(controller.read(path) as FieldValues, ['row']) as FieldValues}
      context={{
        shape: 'RowSpec',
        unset: 'initial',
        removableNote: () => t('panel.tableSettings.minHeightFixed'),
      }}
      onEdit={(edit) => applyPanelOp(controller, fieldEditOp(path, ['row'], edit))}
      fallbackFocus={below}
    />
  );
}
