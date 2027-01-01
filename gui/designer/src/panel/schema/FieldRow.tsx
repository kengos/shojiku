// One field of the catalog-driven section as a row: its label and its control,
// or the read-only row for a value no control here can show. A control draws a
// display, never the wire value; the row reports what the display the author
// leaves writes (`fieldChange`), and nothing where it writes nothing. A row with
// a value has the button that removes it, except on a required key: without it
// the object no longer parses.

import type { CatalogField } from '@shojiku/designer-core';
import { HelpHint } from '../../help/HelpHint';
import { useI18n } from '../../i18n/context';
import { PanelRow } from '../../ui/PanelRow';
import { hasUnsetNote, UnsetNote } from '../UnsetNote';
import { ClearButton } from './ClearButton';
import { fieldChange } from './fieldChange';
import type { FieldEdit } from './fieldEdit';
import { fieldLabel } from './fieldLabel';
import { wideRow } from './keyPlaces';
import { NoEffectRow } from './NoEffectRow';
import { ReadOnlyRow } from './ReadOnlyRow';
import { unsetValue } from './unsetValue';
import { type Unshown, unshownOf, unshownSentence } from './unshown';
import { valueWords } from './valueWords';
import type { SchemaContext, Shown, Widget } from './widgetTypes';

/** One field as drawn: its control, or `undefined` for the read-only row. */
export interface Placed {
  /** The field as its control edits it (`editedField`). */
  readonly field: CatalogField;
  readonly widget: Widget | undefined;
  /** The object's own value; `undefined` when unset. */
  readonly value: unknown;
  /** For a key that does nothing here, whose value can only be removed: whether its
   * row says that value (`valueWords`), or that it cannot be shown. */
  readonly noEffect?: { readonly said: boolean };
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
  const label = fieldLabel(t, context.shape, field.key);
  const action =
    value === undefined || field.required ? undefined : (
      <ClearButton field={label} onClear={onClear} />
    );
  const unshown = unshownOf(placed);
  if (placed.noEffect) {
    return (
      <NoEffectRow
        label={label}
        words={
          unshown === null ? valueWords(t, context, field, value) : unshownSentence(t, unshown)
        }
        line={context.removableNote?.(field.key)}
        action={action}
      />
    );
  }
  if (widget === undefined) {
    // There is no control only where the value cannot be shown.
    const said = unshownSentence(t, unshown as Unshown);
    return <ReadOnlyRow label={label} said={said} action={action} />;
  }
  const help = context.help?.(field.key);
  const shown = value === undefined ? undefined : (widget.decode(value) as Shown);
  const unset = unsetValue(field, widget, context.unset);
  const onShown = (next: Shown) => {
    const edit = fieldChange({ field, widget, value }, next, unset.shown);
    if (edit !== null) {
      onEdit(edit);
    }
  };
  const onSource = typeof context.unset === 'string' ? undefined : context.unset.onSource;
  const note =
    value === undefined && hasUnsetNote(unset) ? (
      <UnsetNote said={unset} onSource={onSource} />
    ) : undefined;
  return (
    <PanelRow
      label={label}
      kind={widget.row}
      help={
        help === undefined ? undefined : (
          <HelpHint label={help.title} title={help.title} body={help.body} />
        )
      }
      wide={widget.wide === true || wideRow(context.shape, field.key)}
      action={action}
      note={note}
    >
      {({ controlId, describedBy }) => (
        <widget.Control
          field={field}
          label={label}
          controlId={controlId}
          describedBy={describedBy}
          shown={shown}
          unset={unset.shown}
          bySide={unset.bySide}
          context={context}
          onShown={onShown}
        />
      )}
    </PanelRow>
  );
}
