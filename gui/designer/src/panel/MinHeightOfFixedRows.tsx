// The `row.minHeight` of a table whose rows are fixed: its value, what it still
// does (a header row whose height is auto is held up to it), and the button that
// removes it. `minHeightRow` (`tableKeyRows.ts`) says whether there is such a
// row.

import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { applyPanelOp } from './model';
import { fieldEditOp } from './schema/fieldEdit';
import { SchemaFields } from './schema/SchemaFields';
import { minHeightRow } from './tableKeyRows';

export function MinHeightOfFixedRows({
  path,
  controller,
  capabilities,
  below,
}: {
  /** The table. */
  readonly path: string;
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
  /** What takes the focus once the row is gone. */
  readonly below: () => HTMLElement | undefined;
}) {
  const { t } = useI18n();
  const row = minHeightRow(t, controller.read, capabilities, path);
  return row === undefined ? null : (
    <SchemaFields
      {...row}
      onEdit={(edit) => applyPanelOp(controller, fieldEditOp(path, ['row'], edit))}
      fallbackFocus={below}
    />
  );
}
