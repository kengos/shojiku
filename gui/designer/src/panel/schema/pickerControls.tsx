// The widgets for a name the host lists, a data key or a format: the panel's pickers
// without their label, over the codec of text (`TEXT`).

import { FieldPickerInput } from '../FieldPicker';
import { FormatPickerInput } from '../FormatPicker';
import { TEXT } from './scalarControls';
import type { RefOptions, Widget, WidgetProps } from './widgetTypes';

/** A data key from the host's list, or typed. The registry routes here only where
 * the host offers data keys. */
function DataKeyControl({ controlId, describedBy, shown = '', context, onShown }: WidgetProps) {
  const { dataKey } = context.refs as Required<Pick<RefOptions, 'dataKey'>>;
  return (
    <FieldPickerInput
      id={controlId}
      describedBy={describedBy}
      value={shown as string}
      options={dataKey}
      onCommit={onShown}
    />
  );
}

/** A format from the host's list, or typed; as `DataKeyControl`. */
function FormatControl({ controlId, describedBy, shown = '', context, onShown }: WidgetProps) {
  const { format } = context.refs as Required<Pick<RefOptions, 'format'>>;
  return (
    <FormatPickerInput
      id={controlId}
      describedBy={describedBy}
      value={shown as string}
      options={format}
      onCommit={onShown}
    />
  );
}

/** The same codec as text: a picker shows the value's text, and no placeholder. */
export const DATA_KEY: Widget = {
  ...TEXT,
  placeholder: false,
  wide: true,
  Control: DataKeyControl,
};
export const FORMAT: Widget = { ...DATA_KEY, Control: FormatControl };
