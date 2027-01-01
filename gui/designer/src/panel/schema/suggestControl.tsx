// The widget for a name defined elsewhere that a text box suggests, such as a font:
// the names the host offers for its kind. Any other name can be typed, since a
// document may name one this host does not have.

import { TextInput } from '../fields';
import { type SpecOf, TEXT } from './scalarControls';
import type { SuggestedRef, Widget, WidgetProps } from './widgetTypes';

function SuggestControl({
  field,
  controlId,
  describedBy,
  shown = '',
  unset,
  context,
  onShown,
}: WidgetProps) {
  // The registry routes only these kinds here.
  const ref = (field.spec as SpecOf<'ref'>).ref as SuggestedRef;
  return (
    <TextInput
      id={controlId}
      describedBy={describedBy}
      value={shown as string}
      placeholder={(unset as string | undefined) ?? context.emptyWord?.(field.key)}
      suggestions={context.refs?.[ref]}
      onCommit={onShown}
    />
  );
}

/** As text. */
export const SUGGEST: Widget = { ...TEXT, Control: SuggestControl };
/** Below its label: a font's name is longer than the value column. */
export const FONT: Widget = { ...SUGGEST, wide: true };
