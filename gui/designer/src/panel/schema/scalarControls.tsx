// The widgets for the catalog kinds whose value is one scalar, each the
// panel's existing input for that kind, without its label — a select, a text
// box, the swatch picker, a checkbox — with the codec between the wire value and
// what the control draws.

import type { CatalogField, FieldSpec } from '@shojiku/designer-core';
import { useI18n } from '../../i18n/context';
import { isHexColor } from '../../ui/chipContrast';
import { SelectInput, withAuthored } from '../choiceFields';
import { offeredValues } from '../engineSupport';
import { TextInput } from '../fields';
import { ColorValue } from '../PanelColorRow';
import { textEntry } from './entries';
import { lineText } from './fieldEdit';
import { choiceWordAt, switchWord } from './keyWords';
import { noneLabelOf } from './noneLabel';
import type { Shown, Widget, WidgetProps } from './widgetTypes';

/** The spec of one kind. A control is only ever handed the kind the registry
 * routes to it, so the casts below name a fact, not a hope. */
export type SpecOf<K extends FieldSpec['kind']> = Extract<FieldSpec, { kind: K }>;

/** A typed or picked text: empty removes the key. */
const encodeText = (shown: Shown) => textEntry(shown as string);

/** The words of a value that is said as it is written. */
const asShown = (shown: Shown) => shown as string;

/** The options of a select over `offered`, the values the engine takes: the ones
 * that do something here, and the one the file has (`withAuthored`). */
export function optionsHere(
  { inert }: CatalogField,
  offered: readonly string[],
  value: string,
): readonly string[] {
  return withAuthored(
    offered.filter((option) => !inert.includes(option)),
    value,
  );
}

/** A closed set: the wire spellings the engine takes, localized, plus an
 * authored value outside them shown as its own spelling. */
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
      options={optionsHere(field, offered, value)}
      noneLabel={noneLabelOf(t, props)}
      optionLabel={(option) => choiceWordAt(t, context, field.key, option)}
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
function ColorControl({ label, unset = '', shown = unset, bySide, onShown }: WidgetProps) {
  return <ColorValue label={label} value={shown as string} bySide={bySide} onCommit={onShown} />;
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

/** A string is its own option row; `''` is the unset row's display. */
export const ENUM: Widget = {
  row: 'input',
  decode: (value) => (typeof value === 'string' ? value : null),
  encode: encodeText,
  words: (shown, field, t, context) => choiceWordAt(t, context, field.key, shown as string),
  Control: EnumControl,
};
/** A string of one line or a finite number, as the input shows it. */
export const TEXT: Widget = {
  row: 'input',
  placeholder: true,
  decode: lineText,
  encode: encodeText,
  words: asShown,
  Control: TextControl,
};
/** Only the `#rrggbb` the chip and its label can draw (`isHexColor`). */
export const COLOR: Widget = {
  row: 'group',
  decode: (value) => (typeof value === 'string' && isHexColor(value) ? value : null),
  encode: encodeText,
  words: asShown,
  Control: ColorControl,
};
export const BOOLEAN: Widget = {
  row: 'input',
  drawsUnsetAs: false,
  decode: (value) => (typeof value === 'boolean' ? value : null),
  encode: (shown) => shown,
  words: (shown, _, t) => switchWord(t, shown as boolean),
  Control: BooleanControl,
};
