// The widget for the name of a font: a text box that suggests the names the host
// offers. Any other name can be typed, since a document may name a font this
// host does not have.

import { TextInput } from '../fields';
import { TEXT } from './scalarControls';
import type { Widget, WidgetProps } from './widgetTypes';

function FontControl({ controlId, describedBy, shown = '', unset, context, onShown }: WidgetProps) {
  return (
    <TextInput
      id={controlId}
      describedBy={describedBy}
      value={shown as string}
      placeholder={unset as string | undefined}
      suggestions={context.refs?.font}
      onCommit={onShown}
    />
  );
}

/** As text, below its label: a font's name is longer than the value column. */
export const FONT: Widget = { ...TEXT, wide: true, Control: FontControl };
