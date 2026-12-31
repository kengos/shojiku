// The ▲▼ widgets: a length (pt badge, other units allowed), a number (pt badge
// where the catalog says it is a number of points, and no other unit), and a
// fraction shown as a percentage (the decoration tab's opacity rule: 0.4 reads
// 「40」 and a typed 40 authors 0.4). All three are the panel's `StepperInput`
// over the shown text; what differs is the codec between that text and the
// wire.

import { isRelativeLength } from '../../canvas/lengths';
import { useI18n } from '../../i18n/context';
import { StepperInput } from '../StepperInput';
import { lengthText } from '../tableContentSummaries';
import { fractionFromPercent, opacityPercent, steppedOpacity } from '../textLookOps';
import { lengthEntry, numberEntry } from './entries';
import { scalarText } from './fieldEdit';
import { measureStep } from './measureStep';
import type { SpecOf } from './scalarControls';
import type { Widget, WidgetProps } from './widgetTypes';

/** The string that says which units a length takes beside points; `undefined` for
 * a set of units no string says. */
function unitWords(units: readonly string[]): string | undefined {
  if (units.includes('%')) {
    return 'stepper.unitHint';
  }
  return units.includes('em') ? 'panel.field.letterSpacing.units' : undefined;
}

/** A length or a number, its ▲▼ held to the catalog's bounds. */
function MeasureControl({
  field,
  label,
  controlId,
  describedBy,
  shown = '',
  unset,
  bySide,
  context,
  onShown,
}: WidgetProps) {
  const { t } = useI18n();
  const spec = field.spec as SpecOf<'length' | 'number'>;
  const words = spec.kind === 'length' ? unitWords(spec.units) : undefined;
  const text = shown as string;
  const placeholder = unset as string | undefined;
  const stepped = (dir: 1 | -1) =>
    bySide && text === '' ? null : measureStep(context, field, text, placeholder, dir);
  return (
    <StepperInput
      id={controlId}
      describedBy={describedBy}
      label={label}
      value={text}
      placeholder={placeholder ?? context.emptyWord?.(field.key)}
      unit={spec.kind === 'length' ? 'pt' : spec.unit}
      unitWhenEmpty
      unitHint={words === undefined ? undefined : t(words)}
      canStep={(dir) => stepped(dir) !== null}
      stepHint={
        isRelativeLength(text || (placeholder ?? '')) ? t('stepper.relativeUnit') : undefined
      }
      onCommit={onShown}
      // Never `null`: the button of such a step is disabled.
      onStep={(dir) => onShown(stepped(dir) as string)}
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
    const spec = field.spec as SpecOf<'length' | 'number'>;
    const text = shown as string;
    return spec.kind === 'length'
      ? lengthEntry(text, spec.bounds, spec.units)
      : numberEntry(text, spec.bounds);
  },
  words: (shown, field) => {
    const spec = field.spec as SpecOf<'length' | 'number'>;
    const text = shown as string;
    return spec.kind === 'length' || spec.unit === 'pt' ? lengthText(text) : text;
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
  words: (shown) => `${shown}%`,
  Control: PercentControl,
};
