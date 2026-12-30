// What one field shows while its key is unset, worked out once for the row: the
// display its control draws, the source line under it, and the state a checkbox
// is compared with before it writes (`fieldChange`). Two answers feed it, by
// the surface (`SchemaContext.unset`): the catalog's initial value, or, for an
// item, the value it renders with (`valueInEffect`).

import type { CatalogField } from '@shojiku/designer-core';
import { type ValueInEffect, type ValueSource, valueInEffect } from '../valueInEffect';
import { scalarText } from './fieldEdit';
import type { SchemaContext, Shown, Widget } from './widgetTypes';

export interface UnsetValue {
  /** The display; `undefined` where there is nothing to show. */
  readonly shown: Shown | undefined;
  /** The display again, where the control draws it as its placeholder. */
  readonly placeholder: string | undefined;
  /** The place in the document that made the value, on an item's fields. */
  readonly source: ValueSource | null;
  /** The value as written, where the control has no display for it. */
  readonly unread: string | undefined;
  /** The value is one for each side of a box: there is none to show or to step
   * from, and it is not "unset" (`EffectiveValue`). */
  readonly bySide?: true;
}

/** The initial value as text, the form the cascade gives a value in. */
function initialText({ initial }: CatalogField): string {
  return typeof initial === 'boolean' ? String(initial) : (scalarText(initial) ?? '');
}

/** The wire value a text of the cascade stands for, as far as a codec tells
 * them apart: an on/off key's text is its boolean. `display`
 * (panel/itemView.ts) drops booleans today, so a boolean style key also needs
 * `styleValue` to spell them. */
function wireOf(field: CatalogField, text: string): string | boolean {
  return field.spec.kind === 'boolean' && (text === 'true' || text === 'false')
    ? text === 'true'
    : text;
}

function valueWithoutKey(field: CatalogField, unset: SchemaContext['unset']): ValueInEffect {
  const initial = initialText(field);
  return typeof unset === 'string'
    ? { value: initial, source: null }
    : valueInEffect(unset.effective(field.key), initial);
}

export function unsetValue(
  field: CatalogField,
  widget: Pick<Widget, 'decode' | 'drawsUnsetAs' | 'placeholder'>,
  unset: SchemaContext['unset'],
): UnsetValue {
  const { value, source, bySide } = valueWithoutKey(field, unset);
  const display = value === '' ? null : widget.decode(wireOf(field, value));
  // A control with no unset state of its own draws one on every surface.
  const hidden = unset === 'blank' && widget.drawsUnsetAs === undefined;
  const shown = hidden ? undefined : (display ?? widget.drawsUnsetAs);
  return {
    shown,
    placeholder: widget.placeholder && shown !== undefined ? String(shown) : undefined,
    source,
    unread: value !== '' && display === null ? value : undefined,
    bySide,
  };
}
