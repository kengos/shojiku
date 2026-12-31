// The rows of the keys of one object of the document: an item, a part of one, such
// as a table's `row`, a band, the body or the page. It draws the rows
// `keyRowList.ts` finds for the object, and writes each edit as one op.

import type { EditorController } from '../../editor/useEditor';
import { useI18n } from '../../i18n/context';
import { applyPanelOp } from '../model';
import { type FieldEdit, fieldEditOp } from './fieldEdit';
import { type KeyRowChoice, keyRowList } from './keyRowList';
import { noteOf } from './keyWords';
import { SchemaDisclosure, type SchemaDisclosureProps } from './SchemaDisclosure';
import { SchemaFields } from './SchemaFields';

/** Without a `section`, the rows are in 「その他の設定」. */
export interface KeyRowsProps
  extends KeyRowChoice,
    Pick<SchemaDisclosureProps, 'fallbackFocus' | 'titleKeys'> {
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
}

export function KeyRows({
  controller,
  capabilities,
  fallbackFocus,
  titleKeys,
  ...choice
}: KeyRowsProps) {
  const { t } = useI18n();
  const { path, base } = choice.target;
  const rows = keyRowList(t, controller.read, capabilities, choice);
  if (rows === undefined) {
    return null;
  }
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, base, edit));
  if (choice.section !== undefined) {
    return <SchemaFields {...rows} onEdit={onEdit} fallbackFocus={fallbackFocus} />;
  }
  const notes = rows.fields.flatMap(({ key }) => noteOf(t, rows.context.shape, key) ?? []);
  return (
    <SchemaDisclosure
      // Closed again on another item.
      key={path}
      {...rows}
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
