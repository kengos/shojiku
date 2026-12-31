// The catalog-driven field section: the catalog fields the host lists, one row
// per field, in the host's order or in the blocks its `layout` makes of them. It
// picks each field's control by its kind (`widgetFor`), and `FieldRow` draws it
// and reports each change as a `FieldEdit`; the section never writes, and no key
// name decides anything here. A row's clear button removes the key, and the
// section then moves the focus (`clearRow`), since only it knows which row comes
// next: the next row of the section, in whichever block.
//
// A value its control cannot show (`shows`) is drawn on the read-only row and
// never reported, so it survives every edit made around it; a key with no
// control and no value draws nothing.

import type { CatalogField } from '@shojiku/designer-core';
import { useRef } from 'react';
import { useI18n } from '../../i18n/context';
import { FIELD_LABEL } from '../../ui/chrome';
import { FieldRow, type Placed, unshownKey } from './FieldRow';
import { type FieldEdit, type FieldValues, isSet, scalarText, valueAt } from './fieldEdit';
import { clearRow } from './rowFocus';
import { editedField, shows, widgetFor } from './widgets';
import type { SchemaContext } from './widgetTypes';

/** A field the section lists. `editable: false`: the key does nothing where the
 * section edits, so it gets a row only while it has a value, and no control. */
export type RowField = CatalogField & { readonly editable?: boolean };

/** One drawn block of rows. */
export interface FieldBlock {
  readonly titleKey?: string;
  /** Whether a rule sets the block apart from the one above it. */
  readonly ruled?: boolean;
  readonly fields: readonly CatalogField[];
}

export interface SchemaFieldsProps {
  /** The fields to list, already narrowed by the host to the keys it has no
   * control of its own for, and to its capabilities. */
  readonly fields: readonly RowField[];
  /** The blocks of the fields that have a row; one block without it. */
  readonly layout?: (fields: readonly CatalogField[]) => readonly FieldBlock[];
  readonly values: FieldValues;
  readonly context: SchemaContext;
  readonly onEdit: (edit: FieldEdit) => void;
  /** What takes the focus when the last row goes away with its value, asked once
   * it is gone; without it the focus is lost. */
  readonly fallbackFocus?: () => HTMLElement | null | undefined;
}

/** The field as its row draws it, or `null` for no row: a control over the value,
 * or a row without one for a value no control can show or that has no effect. */
export function place(
  catalogField: RowField,
  values: FieldValues,
  context: SchemaContext,
): Placed | null {
  const field = editedField(catalogField);
  const set = isSet(values, field.key);
  const value = set ? valueAt(values, field.key) : undefined;
  if (catalogField.editable === false) {
    // A text with nothing in it has nothing to show, as a list has not.
    const text = scalarText(value) ?? '';
    const said = typeof value === 'boolean' ? value : text.trim() === '' ? null : text;
    return set ? { field: catalogField, widget: undefined, value, noEffect: { said } } : null;
  }
  const widget = widgetFor(catalogField.spec, context.refs);
  if (widget === undefined || (set && !shows(widget, field, value))) {
    return set ? { field: catalogField, widget: undefined, value } : null;
  }
  return { field, widget, value };
}

/** The rows of `fields`, without the fields that have none. */
function placedRows(
  fields: readonly RowField[],
  values: FieldValues,
  context: SchemaContext,
): readonly Placed[] {
  return fields.flatMap((field) => place(field, values, context) ?? []);
}

/** The rows of `fields` that hold a value, as they are drawn. A section asks for them
 * while it is closed, so that it and its rows give one answer. */
export function setRows(
  fields: readonly RowField[],
  values: FieldValues,
  context: SchemaContext,
): readonly Placed[] {
  return placedRows(fields, values, context).filter(({ value }) => value !== undefined);
}

/** Whether a row of `fields` says that its value cannot be shown. */
export function hasUnshown(
  fields: readonly RowField[],
  values: FieldValues,
  context: SchemaContext,
): boolean {
  return setRows(fields, values, context).some((row) => unshownKey(row) !== null);
}

const oneBlock = (fields: readonly CatalogField[]): readonly FieldBlock[] =>
  fields.length === 0 ? [] : [{ fields }];

export function SchemaFields({
  fields,
  layout = oneBlock,
  values,
  context,
  onEdit,
  fallbackFocus,
}: SchemaFieldsProps) {
  const { t } = useI18n();
  const section = useRef<HTMLDivElement>(null);
  const placed = placedRows(fields, values, context);
  const blocks = layout(placed.map((item) => item.field)).map((block) => ({
    ...block,
    items: block.fields.flatMap((field) => placed.filter((item) => item.field === field)),
  }));
  const rows = blocks.flatMap((block) => block.items);
  const clear = (item: Placed) => {
    // A row's button is only pressed while the section is mounted.
    clearRow(
      section.current as HTMLDivElement,
      rows.indexOf(item),
      () => onEdit({ keys: [item.field.key], value: undefined }),
      fallbackFocus,
    );
  };
  return (
    <div ref={section} className="flex flex-col gap-1">
      {blocks.map((block) => (
        <div
          key={block.items[0].field.key}
          className={block.ruled ? 'border-0 border-t border-solid border-border pt-2' : ''}
        >
          {block.titleKey === undefined ? null : (
            <span className={`${FIELD_LABEL} font-semibold`}>{t(block.titleKey)}</span>
          )}
          {block.items.map((item) => (
            <div key={item.field.key} data-field-row>
              <FieldRow
                placed={item}
                context={context}
                onEdit={onEdit}
                onClear={() => clear(item)}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
