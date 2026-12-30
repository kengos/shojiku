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
import { readRecord, record } from '../../wire/record';
import { applyPanelOp } from '../model';
import { COMPOSITES } from './composites';
import { type FieldEdit, fieldEditOp, valueAt } from './fieldEdit';
import { offeredFields } from './fieldOffer';
import { ownEditorKeys } from './keyPlaces';
import { noteOf } from './keyWords';
import { SchemaDisclosure } from './SchemaDisclosure';
import type { SchemaFieldsProps } from './SchemaFields';
import type { SchemaContext } from './widgetTypes';

/** The object the rows edit: `base` are the keys from the node at `path` down to
 * it (`['row']` under a table), none for that node itself. */
export interface KeyTarget {
  readonly surface: Exclude<CatalogSurface, StyleSurface>;
  readonly path: string;
  readonly base: readonly string[];
}

export interface KeyRowsProps extends Pick<SchemaFieldsProps, 'fallbackFocus'> {
  readonly target: KeyTarget;
  readonly controller: EditorController;
  readonly capabilities: readonly string[] | undefined;
}

export function KeyRows({ target, controller, capabilities, fallbackFocus }: KeyRowsProps) {
  const { t } = useI18n();
  const { surface, path, base } = target;
  const shape = surfaceShape(surface);
  const object = base.reduce<unknown>(
    (node, key) => valueAt(record(node) ?? {}, key),
    readRecord(controller.read, path),
  );
  const values = record(object) ?? {};
  const fields = offeredFields({
    fields: surfaceFields(surface, COMPOSITES),
    own: values,
    capabilities,
    special: ownEditorKeys(shape),
    notOffered: [],
  });
  const context: SchemaContext = { shape, unset: 'initial', capabilities };
  const notes = fields.flatMap(({ key }) => noteOf(t, shape, key) ?? []);
  return (
    <SchemaDisclosure
      // Closed again on another item.
      key={path}
      fields={fields}
      values={values}
      context={context}
      onEdit={(edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, base, edit))}
      fallbackFocus={fallbackFocus}
      footer={notes.map((note) => (
        <p key={note} className="m-0 mt-1 text-xs text-muted">
          {note}
        </p>
      ))}
    />
  );
}
