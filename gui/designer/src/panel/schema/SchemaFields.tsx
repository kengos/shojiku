// The catalog-driven field section: the catalog fields the host lists, laid out
// in the `FIELD_GROUPS` blocks with short controls two to a row. It picks each
// field's control by its kind (`widgetFor`), and `FieldRow` draws it and reports
// each change as a `FieldEdit`; the section never writes, and no key name
// decides anything here.
//
// A value its control cannot show (`shows`) is drawn on the read-only row and
// never reported, so it survives every edit made around it; a key with no
// control and no value draws nothing.

import type { CatalogField } from '@shojiku/designer-core';
import { useI18n } from '../../i18n/context';
import { FIELD_LABEL } from '../../ui/chrome';
import { FieldRow, type Placed } from './FieldRow';
import { type FieldEdit, type FieldValues, isSet, valueAt } from './fieldEdit';
import { blocksOf, rowsOf } from './fieldGroups';
import { editedField, shows, widgetFor } from './widgets';
import type { SchemaContext } from './widgetTypes';

export interface SchemaFieldsProps {
  /** The fields to list, in catalog order — already narrowed by the host to
   * the keys it has no control of its own for, and to its capabilities. */
  readonly fields: readonly CatalogField[];
  readonly values: FieldValues;
  readonly context: SchemaContext;
  readonly onEdit: (edit: FieldEdit) => void;
}

function place(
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

export function SchemaFields({ fields, values, context, onEdit }: SchemaFieldsProps) {
  const { t } = useI18n();
  const placed = fields.flatMap((field) => place(field, values, context) ?? []);
  const short = (item: Placed) => item.widget?.short === true;
  return (
    <div className="flex flex-col gap-1">
      {blocksOf(placed, (item) => item.field.key).map((block) => (
        <div
          key={block.items[0].field.key}
          className={block.ruled ? 'border-0 border-t border-solid border-border pt-2' : ''}
        >
          {block.titleKey === undefined ? null : (
            <span className={`${FIELD_LABEL} font-semibold`}>{t(block.titleKey)}</span>
          )}
          {rowsOf(block.items, short).map((row) => (
            <div
              key={row[0].field.key}
              className={row.length === 2 ? 'grid grid-cols-2 gap-x-3.5' : ''}
            >
              {row.map((item) => (
                <FieldRow key={item.field.key} placed={item} context={context} onEdit={onEdit} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
