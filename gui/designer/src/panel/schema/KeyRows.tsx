// The rows of the keys of one object of the document: an item, a part of one, such
// as a table's `row`, a band, the body, the page, the template, its document info or
// its defaults. It draws the rows `keyRowList.ts` finds for the object, and writes each
// edit as one op.

import type { EditorController } from '../../editor/useEditor';
import { useI18n } from '../../i18n/context';
import { applyPanelOp } from '../model';
import type { FieldEdit } from './fieldEdit';
import { keyEditOp } from './keyEdit';
import { type KeyRowChoice, keyRowList } from './keyRowList';
import { noteOf } from './keyWords';
import { SchemaDisclosure, type SchemaDisclosureProps } from './SchemaDisclosure';
import { SchemaFields } from './SchemaFields';
import type { RefOptions } from './widgetTypes';

/** Without a `section`, the rows are in 「その他の設定」. */
export interface KeyRowsProps
  extends KeyRowChoice,
    Pick<SchemaDisclosureProps, 'fallbackFocus' | 'titleKeys'> {
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
  /** What the rows of the keys that hold a name suggest. */
  readonly refs?: RefOptions;
  /** The step of the canvas grid, for the keys that move by it (`steps.ts`). */
  readonly gridStep?: number;
}

export function KeyRows({
  controller,
  capabilities,
  fallbackFocus,
  titleKeys,
  gridStep,
  refs,
  ...choice
}: KeyRowsProps) {
  const { t } = useI18n();
  const rows = keyRowList(t, controller.read, capabilities, choice);
  if (rows === undefined) {
    return null;
  }
  const context = { ...rows.context, gridStep, refs };
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, keyEditOp(choice.target, edit));
  if (choice.section !== undefined) {
    return (
      <SchemaFields {...rows} context={context} onEdit={onEdit} fallbackFocus={fallbackFocus} />
    );
  }
  const notes = rows.fields.flatMap(({ key }) => noteOf(t, context.shape, key) ?? []);
  return (
    <SchemaDisclosure
      // Closed again on another item.
      key={choice.target.path}
      {...rows}
      context={context}
      onEdit={onEdit}
      fallbackFocus={fallbackFocus}
      titleKeys={titleKeys}
      footer={notes.map((note) => (
        <p key={note} className="m-0 mt-1 text-xs text-muted">
          {note}
        </p>
      ))}
    />
  );
}
