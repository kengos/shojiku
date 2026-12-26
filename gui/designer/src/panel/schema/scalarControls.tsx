// The widgets for the catalog kinds whose value is one scalar, each the
// panel's existing input for that kind, without its label — a select, a text
// box, the swatch picker, a checkbox, the data-key and format pickers — with the
// codec between the wire value and what the control draws.

import type { CatalogField, FieldSpec } from '@shojiku/designer-core';
import { useI18n } from '../../i18n/context';
import { isHexColor } from '../../ui/chipContrast';
import { SelectInput } from '../choiceFields';
import { FieldPickerInput } from '../FieldPicker';
import { FormatPickerInput } from '../FormatPicker';
import { TextInput } from '../fields';
import { ColorValue } from '../PanelColorRow';
import { styleOptionLabel, type Translate, unsetLabel } from '../styleLabels';
import { withAuthored } from '../TextLookFields';
import { textEntry } from './entries';
import { scalarText } from './fieldEdit';
import type { RefOptions, SchemaContext, Shown, Widget, WidgetProps } from './widgetTypes';

/** The spec of one kind. A control is only ever handed the kind the registry
 * routes to it, so the casts below name a fact, not a hope. */
export type SpecOf<K extends FieldSpec['kind']> = Extract<FieldSpec, { kind: K }>;

/** The text an unset input shows: the catalog's initial value where the
 * surface shows initials, nothing where it does not. */
export function placeholderOf(field: CatalogField, context: SchemaContext): string | undefined {
  return context.unset === 'initial' ? (scalarText(field.initial) ?? undefined) : undefined;
}

/** A select's unset row: 「未設定（…）」 naming the initial value, or
 * 「（既定）」 where the surface shows no initials. */
export function noneLabelOf(t: Translate, field: CatalogField, context: SchemaContext): string {
  return context.unset === 'initial'
    ? unsetLabel(t, field.key, placeholderOf(field, context))
    : t('panel.field.formatNone');
}

/** A typed or picked text: empty removes the key. */
const encodeText = (shown: Shown) => textEntry(shown as string);

/** A closed set: the wire spellings, localized, plus an authored value
 * outside them shown as its own spelling (`withAuthored`). */
function EnumControl({ field, controlId, shown = '', context, onShown }: WidgetProps) {
  const { t } = useI18n();
  const value = shown as string;
  return (
    <SelectInput
      id={controlId}
      value={value}
      options={withAuthored((field.spec as SpecOf<'enum'>).values, value)}
      noneLabel={noneLabelOf(t, field, context)}
      optionLabel={(option) => styleOptionLabel(t, field.key, option)}
      onCommit={onShown}
    />
  );
}

/** Free text, committed on blur. */
function TextControl({ field, controlId, shown = '', context, onShown }: WidgetProps) {
  return (
    <TextInput
      id={controlId}
      value={shown as string}
      placeholder={placeholderOf(field, context)}
      onCommit={onShown}
    />
  );
}

/** A colour from the swatch picker, named in words beside the chip. `label`
 * names the swatch button. */
function ColorControl({ label, shown = '', onShown }: WidgetProps) {
  return <ColorValue label={label} value={shown as string} onCommit={onShown} />;
}

/** The checkbox alone, without its label. */
export function CheckInput({
  id,
  checked,
  onToggle,
}: {
  /** The checkbox's id, which the layout's `<label>` points at. */
  readonly id: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <input
      id={id}
      type="checkbox"
      className="accent-accent"
      checked={checked}
      onChange={onToggle}
    />
  );
}

/** On or off. Unset shows the state the catalog's initial value stands for. */
function BooleanControl({ field, controlId, shown, onShown }: WidgetProps) {
  const checked = shown === undefined ? field.initial === true : shown === true;
  return <CheckInput id={controlId} checked={checked} onToggle={() => onShown(!checked)} />;
}

/** A data key from the host's list, or typed. The registry routes here only where
 * the host offers data keys. */
function DataKeyControl({ controlId, shown = '', context, onShown }: WidgetProps) {
  const { dataKey } = context.refs as Required<Pick<RefOptions, 'dataKey'>>;
  return (
    <FieldPickerInput id={controlId} value={shown as string} options={dataKey} onCommit={onShown} />
  );
}

/** A format from the host's list, or typed; as `DataKeyControl`. */
function FormatControl({ controlId, shown = '', context, onShown }: WidgetProps) {
  const { format } = context.refs as Required<Pick<RefOptions, 'format'>>;
  return (
    <FormatPickerInput id={controlId} value={shown as string} options={format} onCommit={onShown} />
  );
}

/** A string is its own option row; `''` is the unset row's display. */
export const ENUM: Widget = {
  row: 'input',
  decode: (value) => (typeof value === 'string' ? value : null),
  encode: encodeText,
  Control: EnumControl,
};
/** A string or a finite number, as the input shows it. */
export const TEXT: Widget = {
  row: 'input',
  decode: scalarText,
  encode: encodeText,
  Control: TextControl,
};
/** The same codec as text: a picker shows the value's text. */
export const DATA_KEY: Widget = { ...TEXT, wide: true, Control: DataKeyControl };
export const FORMAT: Widget = { ...TEXT, wide: true, Control: FormatControl };
/** Only the `#rrggbb` the chip and its label can draw (`isHexColor`). */
export const COLOR: Widget = {
  row: 'group',
  decode: (value) => (typeof value === 'string' && isHexColor(value) ? value : null),
  encode: encodeText,
  Control: ColorControl,
};
/** A tick; the state the initial stands for is the unset display. */
export const BOOLEAN: Widget = {
  row: 'input',
  decode: (value) => (typeof value === 'boolean' ? value : null),
  encode: (shown, field) => (shown === (field.initial === true) ? undefined : shown),
  Control: BooleanControl,
};
