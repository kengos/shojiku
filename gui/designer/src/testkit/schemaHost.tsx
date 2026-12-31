// The hosts a catalog-driven field section serves, as test mounts over a
// real editor (test substrate only — excluded from coverage). The LIVE host
// turns each `FieldEdit` into one op at once; the DRAFT host keeps edits in
// local state and writes the changed keys as one batch on 保存, the way the
// named-style form commits. The live and draft hosts edit the named style
// `styles.s`. The ITEM host is a live host of one item's `style`, whose unset
// fields show what the item renders with. Each renders the document text, so a
// suite asserts bytes, not a spy.

import type { CatalogField } from '@shojiku/designer-core';
import { type ReactNode, useState } from 'react';
import { useEditor } from '../editor/useEditor';
import { I18nProvider } from '../i18n/context';
import {
  type FieldEdit,
  type FieldValues,
  fieldEditOp,
  sameValue,
} from '../panel/schema/fieldEdit';
import { SchemaFields } from '../panel/schema/SchemaFields';
import { styleTarget } from '../panel/schema/styleTarget';
import type { ItemValues, SchemaContext } from '../panel/schema/widgetTypes';
import { cascadeFor } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { record } from '../wire/record';

/** The context a suite gives a host, which adds the shape: a named style. */
type HostContext = Omit<SchemaContext, 'shape'>;

/** Where the live and draft hosts edit. */
export const STYLE_BASE = ['styles', 's'];

export interface SchemaHostProps {
  readonly source: string;
  readonly fields: readonly CatalogField[];
  readonly context?: HostContext;
  /** Every edit the section reported, in order. */
  readonly edits?: FieldEdit[];
  /** The section to mount; `SchemaFields` unless a suite wraps it. */
  readonly section?: (props: {
    readonly fields: readonly CatalogField[];
    readonly values: FieldValues;
    readonly context: SchemaContext;
    readonly onEdit: (edit: FieldEdit) => void;
  }) => ReactNode;
}

const BLANK: HostContext = { unset: 'blank' };

function own(value: unknown): FieldValues {
  return record(value) ?? {};
}

export function LiveHost({
  source,
  fields,
  context = BLANK,
  edits = [],
  section: Section = SchemaFields,
}: SchemaHostProps) {
  const editor = useEditor(source);
  const values = own(own(editor.read('styles')).s);
  return (
    <I18nProvider locale="en">
      <Section
        fields={fields}
        values={values}
        context={{ ...context, shape: 'Style' }}
        onEdit={(edit) => {
          edits.push(edit);
          editor.apply(fieldEditOp(undefined, STYLE_BASE, edit));
        }}
      />
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

/** Where the item host edits: an item in the first item of the body. */
export const ITEM_PATH = 'sections.body.items[0].items[0]';

export function ItemHost({
  source,
  fields,
  floor,
  onSource,
  edits = [],
}: Pick<SchemaHostProps, 'source' | 'fields' | 'edits'> & {
  /** The values the engine starts keys at, as the Designer hands them on. */
  readonly floor?: Readonly<Record<string, unknown>>;
  readonly onSource?: ItemValues['onSource'];
}) {
  const editor = useEditor(source);
  const cascade = cascadeFor(editor.read, styleTarget(editor.read, ITEM_PATH), { floor });
  const effective = (key: string) => effectiveValueIn(cascade, key);
  return (
    <I18nProvider locale="en">
      <SchemaFields
        fields={fields}
        values={own(own(editor.read(ITEM_PATH)).style)}
        context={{ shape: 'Style', unset: { effective, onSource } }}
        onEdit={(edit) => {
          edits.push(edit);
          editor.apply(fieldEditOp(ITEM_PATH, ['style'], edit));
        }}
      />
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}

export function DraftHost({ source, fields, context = BLANK, edits = [] }: SchemaHostProps) {
  const editor = useEditor(source);
  const saved = own(own(editor.read('styles')).s);
  const [draft, setDraft] = useState<FieldValues>(saved);
  const save = () => {
    const changed = Object.keys({ ...saved, ...draft }).filter(
      (key) => !sameValue(saved[key], draft[key] as FieldEdit['value']),
    );
    editor.applyAll(
      changed.map((key) =>
        fieldEditOp(undefined, STYLE_BASE, {
          keys: [key],
          value: draft[key] as FieldEdit['value'],
        }),
      ),
    );
  };
  return (
    <I18nProvider locale="en">
      <SchemaFields
        fields={fields}
        values={draft}
        context={{ ...context, shape: 'Style' }}
        onEdit={(edit) => {
          edits.push(edit);
          const next: Record<string, unknown> = { ...draft };
          if (edit.value === undefined) {
            delete next[edit.keys[0]];
          } else {
            next[edit.keys[0]] = edit.value;
          }
          setDraft(next);
        }}
      />
      <button type="button" onClick={save}>
        save
      </button>
      <button type="button" onClick={editor.undo}>
        undo
      </button>
      <pre data-testid="doc">{editor.text}</pre>
    </I18nProvider>
  );
}
