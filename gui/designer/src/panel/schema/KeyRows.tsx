// The rows of the keys of one object of the document: an item, or a part of one,
// such as a table's `row`. It reads the object, asks which of its keys get a row
// (`offeredFields`), and writes each edit as one op. Which keys have an editor of
// their own is `keyPlaces.ts`, what a row says beside its label `keyWords.ts`.

import {
  type CatalogSurface,
  type StyleSurface,
  surfaceFields,
  surfaceShape,
} from '@shojiku/designer-core';
import type { EditorController } from '../../editor/useEditor';
import { useI18n } from '../../i18n/context';
import { applyPanelOp } from '../model';
import { COMPOSITES } from './composites';
import { type FieldEdit, type FieldValues, fieldEditOp, partValues } from './fieldEdit';
import { offeredFields } from './fieldOffer';
import { ownEditorKeys, sectionKeys, wideRow } from './keyPlaces';
import { helpOf, noteOf } from './keyWords';
import { SchemaDisclosure, type SchemaDisclosureProps } from './SchemaDisclosure';
import { SchemaFields } from './SchemaFields';
import type { SchemaContext } from './widgetTypes';

/** The object the rows edit: `base` are the keys from the node at `path` down to
 * it (`['row']` under a table), none for that node itself. */
export interface KeyTarget {
  readonly surface: Exclude<CatalogSurface, StyleSurface>;
  readonly path: string;
  readonly base: readonly string[];
}

export interface KeyRowsProps extends Pick<SchemaDisclosureProps, 'fallbackFocus' | 'titleKeys'> {
  readonly target: KeyTarget;
  /** The rows of this section (`sectionKeys`); without it, those of the keys that
   * are in no section and have no editor, in 「その他の設定」. */
  readonly section?: string;
  /** The keys that do nothing where the object stands: one has a row only while it
   * is set, to be seen and removed. */
  readonly notOffered?: readonly string[];
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
}

export function KeyRows({
  target,
  section,
  notOffered = [],
  controller,
  capabilities,
  fallbackFocus,
  titleKeys,
}: KeyRowsProps) {
  const { t } = useI18n();
  const { surface, path, base } = target;
  const shape = surfaceShape(surface);
  // The panel draws only for a path that reads as a map (`readItemView`).
  const values = partValues(controller.read(path) as FieldValues, base);
  if (values === undefined) {
    return null;
  }
  const offered = offeredFields({
    fields: surfaceFields(surface, COMPOSITES),
    own: values,
    capabilities,
    special: ownEditorKeys(shape),
    notOffered,
  });
  const context: SchemaContext = {
    shape,
    unset: 'initial',
    capabilities,
    help: (key) => helpOf(t, shape, key),
    wide: (key) => wideRow(shape, key),
  };
  const onEdit = (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, base, edit));
  const sections = sectionKeys(shape);
  if (section !== undefined) {
    const keys = sections[section] ?? [];
    return (
      <SchemaFields
        fields={keys.flatMap((key) => offered.filter((field) => field.key === key))}
        values={values}
        context={context}
        onEdit={onEdit}
        fallbackFocus={fallbackFocus}
      />
    );
  }
  const placed = Object.values(sections).flat();
  const fields = offered.filter((field) => !placed.includes(field.key));
  const notes = fields.flatMap(({ key }) => noteOf(t, shape, key) ?? []);
  return (
    <SchemaDisclosure
      // Closed again on another item.
      key={path}
      fields={fields}
      values={values}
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
