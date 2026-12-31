// The editors for catalog types a single control cannot show, keyed by the
// type's `$defs` name — never by a style key, so the same editor serves the
// type wherever the catalog uses it. Each is VALUE-IN / VALUE-OUT: it reads
// the value it is handed and reports the value to author, with no controller
// of its own, because one section serves the named-style form's draft and the
// live surfaces alike.
//
// This map is also the `composites` argument `surfaceFields` takes: a `$ref`
// it names reads as a `composite` field and is routed back here.

import { useI18n } from '../../i18n/context';
import { type Decoration, decorationOf } from '../../text/spanRuns';
import { SelectInput, withAuthored } from '../choiceFields';
import { DecorationBoxes } from '../DecorationBoxes';
import { FitSelect } from '../FitField';
import { styleOptionLabel } from '../styleLabels';
import { toggledDecoration } from '../textLookOps';
import {
  combineToken,
  combineWire,
  typesettingOptions,
  UNREADABLE_COMBINE,
} from '../typesettingModel';
import { combinedDecorationOffered } from '../valueChoices';
import { noneLabelOf } from './noneLabel';
import { ENUM } from './scalarControls';
import type { Shown, Widget, WidgetProps } from './widgetTypes';

/** `TextDecoration`: an underline box and a strikethrough box over the one
 * wire value. Either order of the two-line value reads as both, and on an engine
 * that takes one line at a time ticking one box clears the other
 * (`toggledDecoration`, as on the decoration tab). */
function TextDecorationControl({ unset, shown = unset, context, onShown }: WidgetProps) {
  const current = shown as Decoration;
  const combined = combinedDecorationOffered(context.capabilities);
  return (
    <DecorationBoxes
      current={current}
      onToggle={(line) => onShown(toggledDecoration(current, line, combined))}
    />
  );
}

/** The decoration a value writes; `null` for a spelling the engine does not
 * take (`overline`), which `decorationOf` reads as no line. */
function readDecoration(value: unknown): Decoration | null {
  if (typeof value !== 'string') {
    return null;
  }
  const decoration = decorationOf(value);
  return decoration === 'none' && value !== 'none' ? null : decoration;
}

/** `TextCombineUpright`: the tate-chu-yoko select over the token codec the
 * typesetting section uses (`{ digits: N }` is the `digitsN` row; a shape the
 * engine cannot parse is its own row, so the unset row can remove it). */
function TextCombineUprightControl(props: WidgetProps) {
  const { field, controlId, describedBy, shown = '', context, onShown } = props;
  const { t } = useI18n();
  const token = shown as string;
  return (
    <SelectInput
      id={controlId}
      describedBy={describedBy}
      value={token}
      options={withAuthored(typesettingOptions('textCombineUpright', context.capabilities), token)}
      noneLabel={noneLabelOf(t, props)}
      optionLabel={(option) => styleOptionLabel(t, field.key, option)}
      onCommit={onShown}
    />
  );
}

/** `ImageFit`: a list that draws what each way of filling the box does. */
function ImageFitControl({ label, shown = '', context, onShown }: WidgetProps) {
  return (
    <FitSelect
      label={label}
      value={shown as string}
      capabilities={context.capabilities}
      onCommit={onShown}
    />
  );
}

export const COMPOSITES: ReadonlyMap<string, Widget> = new Map([
  [
    'TextDecoration',
    {
      row: 'group',
      drawsUnsetAs: 'none',
      decode: readDecoration,
      encode: (shown: Shown) => shown,
      Control: TextDecorationControl,
    },
  ],
  [
    'TextCombineUpright',
    {
      row: 'input',
      decode: combineToken,
      encode: (shown: Shown) =>
        shown === UNREADABLE_COMBINE ? shown : (combineWire(shown as string) ?? undefined),
      Control: TextCombineUprightControl,
    },
  ],
  // The codec of any other choice, with room for the pictures and long words.
  ['ImageFit', { ...ENUM, row: 'group', wide: true, Control: ImageFitControl }],
]);
