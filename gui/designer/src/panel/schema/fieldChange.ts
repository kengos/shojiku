// What the display an author leaves a control in writes to the edited object:
// one `FieldEdit`, or nothing. A display that does not move the value writes
// nothing: a refused entry, a pick of the current option and a blur over the
// same display (`12.0` over `12`, `12` over the number 12). Emptying a required
// key (a declaration's `key`) writes nothing either: removing it would leave an
// object that no longer parses. A checkbox left as it would be without the key
// removes the key instead of writing the same thing again, unless the key is
// required, which is written; a select and a typed field write what was picked
// or typed.

import type { CatalogField } from '@shojiku/designer-core';
import { type FieldEdit, sameValue } from './fieldEdit';
import type { Shown, Widget } from './widgetTypes';

/** One field with a control, as the edited object holds it. */
export interface FieldPlace {
  /** The field as its control edits it (`editedField`). */
  readonly field: CatalogField;
  readonly widget: Pick<Widget, 'decode' | 'encode' | 'drawsUnsetAs'>;
  /** The object's own value; `undefined` when unset. */
  readonly value: unknown;
}

/** What the field shows once its key is removed: the initial value as its
 * control draws it; `undefined` where there is nothing to show. */
export function unsetDisplay(
  field: CatalogField,
  widget: Pick<Widget, 'decode' | 'drawsUnsetAs'>,
): Shown | undefined {
  return widget.decode(field.initial) ?? widget.drawsUnsetAs;
}

/** The edit that leaves the field showing `next`; `null` for no edit. `base` is
 * what the field shows once its key is removed. */
export function fieldChange(
  { field, widget, value }: FieldPlace,
  next: Shown,
  base: Shown | undefined,
): FieldEdit | null {
  const redundant = !field.required && widget.drawsUnsetAs !== undefined && next === base;
  const wire = redundant ? undefined : widget.encode(next, field);
  if (wire === null || sameValue(value, wire)) {
    return null;
  }
  const moved =
    wire === undefined
      ? !field.required
      : value === undefined || widget.decode(wire) !== widget.decode(value);
  return moved ? { keys: [field.key], value: wire } : null;
}
