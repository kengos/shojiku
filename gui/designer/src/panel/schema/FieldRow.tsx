// One field of the catalog-driven section as a row: its label and its control,
// or the read-only row for a value no control here can show. A control draws a
// display, never the wire value; the row reports what the display the author
// leaves writes (`fieldChange`), and nothing where it writes nothing. A row with
// a value has the button that removes it, except on a required key: without it
// the object no longer parses.

import type { CatalogField } from '@shojiku/designer-core';
import { useI18n } from '../../i18n/context';
import { PanelRow } from '../../ui/PanelRow';
import { record } from '../../wire/record';
import { ClearButton } from './ClearButton';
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
  /** Remove the key. Not an `onEdit`: the button goes away with the value, so the
   * section also moves the focus. */
  readonly onClear: () => void;
}

export function FieldRow({ placed, context, onEdit, onClear }: FieldRowProps) {
  const { t } = useI18n();
  const { field, widget, value } = placed;
  const label = t(`panel.field.${field.key}`);
  const action =
    value === undefined || field.required ? undefined : (
      <ClearButton field={label} onClear={onClear} />
    );
  if (widget === undefined) {
    // The border copy only for what it describes: a per-side map.
    const sides = field.spec.kind === 'sides' && record(value) !== undefined;
    return <ReadOnlyRow label={label} sides={sides} action={action} />;
  }
  const shown = value === undefined ? undefined : (widget.decode(value) as Shown);
  // A control with no unset state of its own draws one on every surface.
  const unset =
    context.unset === 'blank' && widget.drawsUnsetAs === undefined
      ? undefined
      : unsetDisplay(field, widget);
  const onShown = (next: Shown) => {
    const edit = fieldChange({ field, widget, value }, next, unset);
    if (edit !== null) {
      onEdit(edit);
    }
  };
  return (
    <PanelRow label={label} kind={widget.row} wide={widget.wide} action={action}>
      {({ controlId, describedBy }) => (
        <widget.Control
          field={field}
          label={label}
          controlId={controlId}
          describedBy={describedBy}
          shown={shown}
          unset={unset}
          context={context}
          onShown={onShown}
        />
      )}
    </PanelRow>
  );
}
