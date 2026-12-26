// One field of the catalog-driven section as a row: its label and its control,
// or the read-only row for a value no control here can show. A control draws a
// display, never the wire value; the row reports what the display the author
// leaves writes (`fieldChange`), and nothing where it writes nothing.

import type { CatalogField } from '@shojiku/designer-core';
import { useI18n } from '../../i18n/context';
import { PanelRow } from '../../ui/PanelRow';
import { record } from '../../wire/record';
import { fieldChange, unsetDisplay } from './fieldChange';
import type { FieldEdit } from './fieldEdit';
import { ReadOnlyRow } from './ReadOnlyRow';
import type { SchemaContext, Shown, Widget } from './widgetTypes';

/** One field as drawn: its control, or `undefined` for the read-only row. */
export interface Placed {
  /** The field as its control edits it (`editedField`). */
  readonly field: CatalogField;
  readonly widget: Widget | undefined;
  /** The object's own value; `undefined` when unset. */
  readonly value: unknown;
}

export interface FieldRowProps {
  readonly placed: Placed;
  readonly context: SchemaContext;
  readonly onEdit: (edit: FieldEdit) => void;
}

export function FieldRow({ placed, context, onEdit }: FieldRowProps) {
  const { t } = useI18n();
  const { field, widget, value } = placed;
  const label = t(`panel.field.${field.key}`);
  if (widget === undefined) {
    // The border copy only for what it describes: a per-side map.
    const sides = field.spec.kind === 'sides' && record(value) !== undefined;
    return <ReadOnlyRow label={label} sides={sides} />;
  }
  const shown = value === undefined ? undefined : (widget.decode(value) as Shown);
  const onShown = (next: Shown) => {
    const edit = fieldChange({ field, widget, value }, next, unsetDisplay(field, widget));
    if (edit !== null) {
      onEdit(edit);
    }
  };
  return (
    <PanelRow label={label} kind={widget.row} wide={widget.wide}>
      {({ controlId }) => (
        <widget.Control
          field={field}
          label={label}
          controlId={controlId}
          shown={shown}
          context={context}
          onShown={onShown}
        />
      )}
    </PanelRow>
  );
}
