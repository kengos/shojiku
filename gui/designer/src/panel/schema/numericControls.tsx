// The ▲▼ widgets: a length (pt badge, other units allowed), a number, and a
// fraction shown as a percentage (the decoration tab's opacity rule: 0.4 reads
// 「40」 and a typed 40 authors 0.4). All three are the panel's `StepperInput`
// over the shown text; what differs is the codec between that text and the
// wire.

import type { CatalogField, FieldBounds } from '@shojiku/designer-core';
import { readLength } from '../../canvas/lengths';
import { useI18n } from '../../i18n/context';
import { StepperInput } from '../StepperInput';
import { fractionFromPercent, opacityPercent, steppedOpacity } from '../textLookOps';
import { lengthEntry, numberEntry, steppedMeasure } from './entries';
import { scalarText } from './fieldEdit';
import type { SpecOf } from './scalarControls';
import type { Widget, WidgetProps } from './widgetTypes';

/** Where the ▲▼ start: the value the field shows, its placeholder included, else
 * the catalog's initial value, else 0. A start below the lower bound moves up to
 * the bound: to 0 in the start's own unit where the bound is 0, else to the bound
 * as a bare number, since a bound is in pt. One the ▲▼ cannot read, such as
 * `2em`, stays as it is. */
function stepStart(shownText: string | undefined, { initial }: CatalogField, bounds: FieldBounds) {
  const start = shownText ?? scalarText(initial) ?? '0';
  const lowest = bounds.minimum ?? bounds.exclusiveMinimum;
  const length = readLength(start);
  if (length === null || lowest === undefined || length.pt >= lowest) {
    return start;
  }
  return lowest === 0 && length.unit !== null ? `0${length.unit}` : String(lowest);
}

/** A length or a number, stepped by one and held to the catalog's bounds. */
function MeasureControl({
  field,
  label,
  controlId,
  describedBy,
  shown = '',
  unset,
  onShown,
}: WidgetProps) {
  const { t } = useI18n();
  const length = field.spec.kind === 'length';
  const { bounds } = field.spec as SpecOf<'length' | 'number'>;
  const text = shown as string;
  const placeholder = unset as string | undefined;
  const start = stepStart(text === '' ? placeholder : text, field, bounds);
  return (
    <StepperInput
      id={controlId}
      describedBy={describedBy}
      label={label}
      value={text}
      placeholder={placeholder}
      unit={length ? 'pt' : undefined}
      unitWhenEmpty
      unitHint={length ? t('stepper.unitHint') : undefined}
      canStep={
        steppedMeasure(start, 1, bounds) !== null || steppedMeasure(start, -1, bounds) !== null
      }
      onCommit={onShown}
      onStep={(dir) => {
        const next = steppedMeasure(start, dir, bounds);
        if (next !== null) {
          onShown(String(next));
        }
      }}
    />
  );
}

/** A 0–1 fraction shown and typed as 0–100 %. */
function PercentControl({
  label,
  controlId,
  describedBy,
  shown = '',
  unset,
  onShown,
}: WidgetProps) {
  const text = shown as string;
  const placeholder = unset as string | undefined;
  const stepped = (dir: 1 | -1) => steppedOpacity(text, dir, placeholder);
  return (
    <StepperInput
      id={controlId}
      describedBy={describedBy}
      label={label}
      value={text}
      placeholder={placeholder}
      unit="%"
      unitWhenEmpty
      canStep={stepped(1) !== null || stepped(-1) !== null}
      onCommit={onShown}
      onStep={(dir) => {
        const next = stepped(dir);
        if (next !== null) {
          onShown(next);
        }
      }}
    />
  );
}

/** The input's text; a typed entry is held to the catalog's bounds, and a
 * value outside them is a display the field would refuse to author. */
export const MEASURE: Widget = {
  row: 'input',
  placeholder: true,
  decode: scalarText,
  encode: (shown, field) => {
    const { bounds } = field.spec as SpecOf<'length' | 'number'>;
    const text = shown as string;
    return field.spec.kind === 'length' ? lengthEntry(text, bounds) : numberEntry(text, bounds);
  },
  Control: MeasureControl,
};

/** The fraction as a percentage; a value the conversion leaves verbatim
 * (`1e-7`, `'40%'`) or clamps (`2`) does not survive the round trip. */
export const PERCENT: Widget = {
  row: 'input',
  placeholder: true,
  decode: (value) => {
    const text = scalarText(value);
    return text === null ? null : opacityPercent(text);
  },
  encode: (shown) => fractionFromPercent(shown as string),
  Control: PercentControl,
};
