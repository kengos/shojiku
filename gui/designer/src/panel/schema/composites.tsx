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
import { type Decoration, decorationOf, hasLineThrough, hasUnderline } from '../../text/spanRuns';
import { SelectInput } from '../choiceFields';
import { DecorationBoxes } from '../DecorationBoxes';
import { FitSelect } from '../FitField';
import { styleOptionLabel, type Translate } from '../styleLabels';
import { joinParts } from '../tableContentSummaries';
import { toggledDecoration } from '../textLookOps';
import { combineToken, combineWire, typesettingOptions } from '../typesettingModel';
import { combinedDecorationOffered } from '../valueChoices';
import { choiceWordAt } from './keyWords';
import { noneLabelOf } from './noneLabel';
import { ENUM, optionsHere } from './scalarControls';
import type { Widget, WidgetProps } from './widgetTypes';

/** `TextDecoration`: an underline box and a strikethrough box over the one
 * wire value. Either order of the two-line value reads as both, and on an engine
 * that takes one line at a time ticking one box clears the other
 * (`toggledDecoration`). */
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

/** The lines a decoration draws, or that it draws none. */
function decorationWords(t: Translate, decoration: Decoration): string {
  const lines = joinParts({ t }, [
    hasUnderline(decoration) ? t('flow.underline') : '',
    hasLineThrough(decoration) ? t('flow.lineThrough') : '',
  ]);
  return lines || t('panel.tableSection.none');
}

/** `TextCombineUpright`: the tate-chu-yoko select over the token codec the
 * typesetting section uses (`{ digits: N }` is the `digitsN` option). */
function TextCombineUprightControl(props: WidgetProps) {
  const { field, controlId, describedBy, shown = '', context, onShown } = props;
  const { t } = useI18n();
  const token = shown as string;
  const offered = typesettingOptions('textCombineUpright', context.capabilities);
  return (
    <SelectInput
      id={controlId}
      describedBy={describedBy}
      value={token}
      options={optionsHere(field, offered, token)}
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

export const COMPOSITES: ReadonlyMap<string, Widget> = new Map<string, Widget>([
  [
    'TextDecoration',
    {
      row: 'group',
      drawsUnsetAs: 'none',
      decode: readDecoration,
      encode: (shown) => shown,
      words: (shown, _, t) => decorationWords(t, shown as Decoration),
      Control: TextDecorationControl,
    },
  ],
  [
    'TextCombineUpright',
    {
      row: 'input',
      decode: combineToken,
      // The token of a shape the engine cannot parse is refused, so the row says that
      // its value cannot be shown.
      encode: (shown) => {
        const token = shown as string;
        return token.trim() === '' ? undefined : combineWire(token);
      },
      words: (shown, field, t, context) => choiceWordAt(t, context, field.key, shown as string),
      Control: TextCombineUprightControl,
    },
  ],
  // The codec of any other choice, with room for the pictures and long words.
  ['ImageFit', { ...ENUM, row: 'group', wide: true, Control: ImageFitControl }],
]);
