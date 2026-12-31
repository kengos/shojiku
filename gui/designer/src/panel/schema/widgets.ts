// The widget registry: each catalog kind (`FieldSpec`) to the panel control
// that edits it. A `sides` key (one value, or a per-side map) takes its
// one-value arm's control; a `composite` takes the editor `COMPOSITES` holds
// for its type. A `ref` takes the picker of the kind it names, where the host
// offers one. A `map` or `opaque` key has no control here — a value it holds
// is shown on the read-only row.

import type { CatalogField, FieldSpec } from '@shojiku/designer-core';
import { COMPOSITES } from './composites';
import { MEASURE, PERCENT } from './numericControls';
import { DATA_KEY, FORMAT } from './pickerControls';
import { BOOLEAN, COLOR, ENUM, TEXT } from './scalarControls';
import { FONT, SUGGEST } from './suggestControl';
import type { RefOptions, SuggestedRef, Widget } from './widgetTypes';

/** The control of each kind of name that a text box suggests. */
const SUGGESTED: Readonly<Record<SuggestedRef, Widget>> = {
  font: FONT,
  locale: SUGGEST,
  currency: SUGGEST,
  language: SUGGEST,
};

function isSuggested(ref: string): ref is SuggestedRef {
  return Object.hasOwn(SUGGESTED, ref);
}

/** The control for a name defined elsewhere: a text box that suggests names, the
 * picker of its kind where the host offers one, else plain text. */
function refWidget(ref: string, refs: RefOptions): Widget {
  if (isSuggested(ref)) {
    return SUGGESTED[ref];
  }
  if (ref === 'dataKey' && refs.dataKey !== undefined) {
    return DATA_KEY;
  }
  return ref === 'format' && refs.format !== undefined ? FORMAT : TEXT;
}

/** The control for a kind; `undefined` where the section has none. `refs`: the
 * pickers the host offers. */
export function widgetFor(spec: FieldSpec, refs: RefOptions = {}): Widget | undefined {
  switch (spec.kind) {
    case 'enum':
      return ENUM;
    case 'length':
    case 'number':
      return MEASURE;
    case 'percent':
      return PERCENT;
    case 'boolean':
      return BOOLEAN;
    case 'color':
      return COLOR;
    case 'ref':
      return refWidget(spec.ref, refs);
    case 'text':
      return TEXT;
    case 'sides':
      return widgetFor(spec.scalar, refs);
    case 'composite':
      return COMPOSITES.get(spec.name);
    case 'map':
    case 'opaque':
      return undefined;
  }
}

/** The field as its control edits it: a `sides` key's one-value arm. */
export function editedField(field: CatalogField): CatalogField {
  return field.spec.kind === 'sides' ? { ...field, spec: field.spec.scalar } : field;
}

/** Whether a widget can show a present value: it has a display, that display
 * writes a value, and the value written lands on the same display. */
export function shows(widget: Widget, field: CatalogField, value: unknown): boolean {
  const shown = widget.decode(value);
  if (shown === null) {
    return false;
  }
  const wire = widget.encode(shown, field);
  return wire !== undefined && wire !== null && widget.decode(wire) === shown;
}
