// The catalog-driven field section: the catalog fields the host lists, laid out
// in the `FIELD_GROUPS` blocks, one row per field. It picks each field's control
// by its kind (`widgetFor`), and `FieldRow` draws it and reports each change as
// a `FieldEdit`; the section never writes, and no key name decides anything
// here. A row's clear button removes the key, and the section then moves the
// focus (`clearRow`), since only it knows which row comes next.
//
// A value its control cannot show (`shows`) is drawn on the read-only row and
// never reported, so it survives every edit made around it; a key with no
// control and no value draws nothing.

import type { CatalogField } from '@shojiku/designer-core';
import { useRef } from 'react';
import { useI18n } from '../../i18n/context';
import { FIELD_LABEL } from '../../ui/chrome';
import { FieldRow, type Placed } from './FieldRow';
import { type FieldEdit, type FieldValues, isSet, valueAt } from './fieldEdit';
import { blocksOf } from './fieldGroups';
import { clearRow } from './rowFocus';
import { editedField, shows, widgetFor } from './widgets';
import type { SchemaContext } from './widgetTypes';

export interface SchemaFieldsProps {
  /** The fields to list, in catalog order — already narrowed by the host to
   * the keys it has no control of its own for, and to its capabilities. */
  readonly fields: readonly CatalogField[];
  readonly values: FieldValues;
  readonly context: SchemaContext;
  readonly onEdit: (edit: FieldEdit) => void;
  /** What takes the focus when the last row goes away with its value, asked once
   * it is gone; without it the focus is lost. */
  readonly fallbackFocus?: () => HTMLElement | null | undefined;
}

/** The field as its row draws it, or `null` for no row: a control over the value,
 * or a read-only row for a value no control can show. */
export function place(
  catalogField: CatalogField,
  values: FieldValues,
  context: SchemaContext,
): Placed | null {
  const field = editedField(catalogField);
  const set = isSet(values, field.key);
  const value = set ? valueAt(values, field.key) : undefined;
  const widget = widgetFor(catalogField.spec, context.refs);
  if (widget === undefined || (set && !shows(widget, field, value))) {
    return set ? { field: catalogField, widget: undefined, value } : null;
  }
  return { field, widget, value };
}

export function SchemaFields({
  fields,
  values,
  context,
  onEdit,
  fallbackFocus,
}: SchemaFieldsProps) {
  const { t } = useI18n();
  const section = useRef<HTMLDivElement>(null);
  const placed = fields.flatMap((field) => place(field, values, context) ?? []);
  const blocks = blocksOf(placed, (item) => item.field.key);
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
