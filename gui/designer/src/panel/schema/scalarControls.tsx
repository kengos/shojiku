// The widgets for the catalog kinds whose value is one scalar, each the
// panel's existing input for that kind, without its label — a select, a text
// box, the swatch picker, a checkbox, the data-key and format pickers — with the
// codec between the wire value and what the control draws.

import type { FieldSpec } from '@shojiku/designer-core';
import { useI18n } from '../../i18n/context';
import { isHexColor } from '../../ui/chipContrast';
import { SelectInput, withAuthored } from '../choiceFields';
import { offeredValues } from '../engineSupport';
import { FieldPickerInput } from '../FieldPicker';
import { FormatPickerInput } from '../FormatPicker';
import { TextInput } from '../fields';
import { ColorValue } from '../PanelColorRow';
import { type Translate, unsetLabel } from '../styleLabels';
import { textEntry } from './entries';
import { lineText } from './fieldEdit';
import { choiceWord } from './keyWords';
import type { RefOptions, Shown, Widget, WidgetProps } from './widgetTypes';

/** The spec of one kind. A control is only ever handed the kind the registry
 * routes to it, so the casts below name a fact, not a hope. */
export type SpecOf<K extends FieldSpec['kind']> = Extract<FieldSpec, { kind: K }>;

/** A select's unset row: 「…（未設定）」 naming the value `unset`, or
 * 「（既定）」 where the surface shows none. */
export function noneLabelOf(
  t: Translate,
  { field, context, unset }: Pick<WidgetProps, 'field' | 'context' | 'unset'>,
): string {
  return context.unset === 'blank'
    ? t('panel.field.formatNone')
    : unsetLabel(t, field.key, unset as string | undefined, (_, key, value) =>
        choiceWord(t, context.shape, key, value),
      );
}

/** A typed or picked text: empty removes the key. */
const encodeText = (shown: Shown) => textEntry(shown as string);

/** A closed set: the wire spellings the engine takes, localized, plus an
 * authored value outside them shown as its own spelling (`withAuthored`). */
function EnumControl(props: WidgetProps) {
  const { field, controlId, describedBy, shown = '', context, onShown } = props;
  const { t } = useI18n();
  const value = shown as string;
  const { choice, values } = field.spec as SpecOf<'enum'>;
  const offered = choice === undefined ? values : offeredValues(context.capabilities, choice);
  return (
    <SelectInput
      id={controlId}
      describedBy={describedBy}
      value={value}
      options={withAuthored(offered, value)}
      noneLabel={noneLabelOf(t, props)}
      optionLabel={(option) => choiceWord(t, context.shape, field.key, option)}
      onCommit={onShown}
    />
  );
}

/** Free text, committed on blur. */
function TextControl({ controlId, describedBy, shown = '', unset, onShown }: WidgetProps) {
  return (
    <TextInput
      id={controlId}
      describedBy={describedBy}
      value={shown as string}
      placeholder={unset as string | undefined}
      onCommit={onShown}
    />
  );
}

/** A colour from the swatch picker, named in words beside the chip; unset, the one it
 * renders with. `label` names the swatch button. */
function ColorControl({ label, unset = '', shown = unset, onShown }: WidgetProps) {
  return <ColorValue label={label} value={shown as string} onCommit={onShown} />;
}

/** The checkbox alone, without its label. */
export function CheckInput({
  id,
  describedBy,
  checked,
  onToggle,
}: {
  /** The checkbox's id, which the layout's `<label>` points at. */
  readonly id: string;
  /** The id of the element that describes the checkbox, such as a row's note. */
  readonly describedBy?: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <input
      id={id}
      aria-describedby={describedBy}
      type="checkbox"
      className="accent-accent"
      checked={checked}
      onChange={onToggle}
    />
  );
}

/** On or off. */
function BooleanControl({ controlId, describedBy, unset, shown = unset, onShown }: WidgetProps) {
  const checked = shown === true;
  return (
    <CheckInput
      id={controlId}
      describedBy={describedBy}
      checked={checked}
      onToggle={() => onShown(!checked)}
    />
  );
}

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

/** A string is its own option row; `''` is the unset row's display. */
export const ENUM: Widget = {
  row: 'input',
  decode: (value) => (typeof value === 'string' ? value : null),
  encode: encodeText,
  Control: EnumControl,
};
/** A string of one line or a finite number, as the input shows it. */
export const TEXT: Widget = {
  row: 'input',
  placeholder: true,
  decode: lineText,
  encode: encodeText,
  Control: TextControl,
};
/** The same codec as text: a picker shows the value's text, and no placeholder. */
export const DATA_KEY: Widget = {
  ...TEXT,
  placeholder: false,
  wide: true,
  Control: DataKeyControl,
};
export const FORMAT: Widget = { ...DATA_KEY, Control: FormatControl };
/** Only the `#rrggbb` the chip and its label can draw (`isHexColor`). */
export const COLOR: Widget = {
  row: 'group',
  decode: (value) => (typeof value === 'string' && isHexColor(value) ? value : null),
  encode: encodeText,
  Control: ColorControl,
};
export const BOOLEAN: Widget = {
  row: 'input',
  drawsUnsetAs: false,
  decode: (value) => (typeof value === 'boolean' ? value : null),
  encode: (shown) => shown,
  Control: BooleanControl,
};
