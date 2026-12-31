// Localized wording for the style enums' WIRE spellings. The engine's vocabulary
// (`normal` / `bold` / `italic` / `left` …) is what gets authored and what an AI
// emits, but it is not what the nontech-pm reads — a thickness picker offering
// 「normal / bold」 asks them to know English typography terms. These helpers map
// spelling → catalog key so every surface that renders a style enum shows the
// same localized wording while still committing the wire spelling.
//
// A spelling can come from a document, so every lookup reads own properties
// only: a spelling such as `constructor` has no wording and shows as itself.

/** `style.value.<field>.<spelling>` for every enum option `STYLE_FIELDS` offers.
 * A field/spelling pair with no entry falls back to the wire spelling, so a new
 * engine variant degrades to its spelling rather than to a raw catalog key. */
const OPTION_KEYS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  fontWeight: {
    normal: 'style.value.fontWeight.normal',
    bold: 'style.value.fontWeight.bold',
  },
  fontStyle: {
    normal: 'style.value.fontStyle.normal',
    italic: 'style.value.fontStyle.italic',
  },
  textAlign: {
    left: 'style.value.textAlign.left',
    center: 'style.value.textAlign.center',
    right: 'style.value.textAlign.right',
  },
  verticalAlign: {
    top: 'style.value.verticalAlign.top',
    middle: 'style.value.verticalAlign.middle',
    bottom: 'style.value.verticalAlign.bottom',
  },
  textOverflow: {
    visible: 'style.value.textOverflow.visible',
    shrink: 'style.value.textOverflow.shrink',
    ellipsis: 'style.value.textOverflow.ellipsis',
    clip: 'style.value.textOverflow.clip',
  },
  overflow: {
    visible: 'style.value.overflow.visible',
    hidden: 'style.value.overflow.hidden',
  },
  // The border's one-value form, read by the catalog-driven section; the words
  // are the border editor's own pen names.
  borderStyle: {
    solid: 'border.style.solid',
    double: 'border.style.double',
    dashed: 'border.style.dashed',
    dotted: 'border.style.dotted',
  },
  // The typesetting keys (`typesettingModel`); `textCombineUpright` is keyed by
  // the select's TOKENS, its `{ digits: N }` map read as `digitsN`.
  writingMode: {
    horizontal_tb: 'style.value.writingMode.horizontal_tb',
    vertical_rl: 'style.value.writingMode.vertical_rl',
  },
  textOrientation: {
    mixed: 'style.value.textOrientation.mixed',
    upright: 'style.value.textOrientation.upright',
  },
  textCombineUpright: {
    none: 'style.value.textCombineUpright.none',
    digits2: 'style.value.textCombineUpright.digits2',
    digits3: 'style.value.textCombineUpright.digits3',
    digits4: 'style.value.textCombineUpright.digits4',
    all: 'style.value.textCombineUpright.all',
    invalid: 'style.value.textCombineUpright.invalid',
  },
  lineBreak: {
    normal: 'style.value.lineBreak.normal',
    strict: 'style.value.lineBreak.strict',
    loose: 'style.value.lineBreak.loose',
    anywhere: 'style.value.lineBreak.anywhere',
  },
  textSpacingTrim: {
    space_all: 'style.value.textSpacingTrim.space_all',
    normal: 'style.value.textSpacingTrim.normal',
    trim_start: 'style.value.textSpacingTrim.trim_start',
  },
  hangingPunctuation: {
    none: 'style.value.hangingPunctuation.none',
    allow_end: 'style.value.hangingPunctuation.allow_end',
    force_end: 'style.value.hangingPunctuation.force_end',
  },
  // Not a style key: a binding declaration's `scope`, which the catalog
  // section draws with the same select (`bindingsModel`). Looked up by the
  // key's name alone, like every row here: a `scope` elsewhere meaning
  // something else would need its own wording.
  scope: {
    element: 'panel.binding.scope.element',
    document: 'panel.binding.scope.document',
  },
};

/** A translate function of the shape `useI18n().t`. */
export type Translate = (key: string, args?: Record<string, string | number>) => string;

/** How a surface names the values of a choice. */
export type Wording = (t: Translate, field: string, option: string) => string;

/** The localized wording for one enum option, or the wire spelling when the
 * field/option is not one this table covers. */
export function styleOptionLabel(t: Translate, field: string, option: string): string {
  if (!Object.hasOwn(OPTION_KEYS, field)) {
    return option;
  }
  const perField = OPTION_KEYS[field];
  return Object.hasOwn(perField, option) ? t(perField[option]) : option;
}

/** A `textAlign` option where the line runs VERTICALLY (a vertical char_grid):
 * the engine reads `left`/`center`/`right` as the start/middle/end of the line,
 * which is top/middle/bottom there. */
const VERTICAL_TEXT_ALIGN: Readonly<Record<string, string>> = {
  left: 'style.value.textAlign.vertical.left',
  center: 'style.value.textAlign.vertical.center',
  right: 'style.value.textAlign.vertical.right',
};

/** `styleOptionLabel`, with `textAlign` named for a vertical line. */
export function verticalOptionLabel(t: Translate, field: string, option: string): string {
  return field === 'textAlign' && Object.hasOwn(VERTICAL_TEXT_ALIGN, option)
    ? t(VERTICAL_TEXT_ALIGN[option])
    : styleOptionLabel(t, field, option);
}

/** The label for a select's UNSET option: the value in effect, then that it is
 * not set. The value comes first because a narrow select cuts off the end of
 * its text. A box filled with the value alone would read as a setting the user
 * had made. `wording` names the value. */
export function unsetLabel(
  t: Translate,
  field: string,
  value: string | undefined,
  wording: Wording = styleOptionLabel,
): string {
  return value === undefined
    ? t('defaults.unset')
    : t('defaults.unsetWith', { value: wording(t, field, value) });
}
