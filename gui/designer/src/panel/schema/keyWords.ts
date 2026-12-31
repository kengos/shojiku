// What the panel says about one key of one shape, where the key catalog has no
// word of its own for it.

import type { CatalogField } from '@shojiku/designer-core';
import { choiceLabel } from '../../i18n/choiceLabel';
import { decorationOf, hasLineThrough, hasUnderline } from '../../text/spanRuns';
import { styleOptionLabel, type Translate } from '../styleLabels';
import { joinParts, lengthText } from '../tableContentSummaries';
import { percentWords } from '../textLookOps';
import { scalarText } from './fieldEdit';
import { fieldLabel } from './fieldLabel';
import type { RowHelp, SchemaContext } from './widgetTypes';

/** What an empty field shows, by `shape.key`, for a key the catalog states no
 * initial value for. */
const EMPTY = new Map<string, (t: Translate) => string>([
  // Square corners. The engine does tell 0 from unset: a radius it ignores is
  // reported only where one is written, a 0 included.
  ['Style.borderRadius', () => '0'],
  // It follows the size of the text, or of the cell.
  ['Item.text.rubySize', (t) => t('panel.ruby.sizeAuto')],
  ['Item.char_grid.rubySize', (t) => t('panel.ruby.sizeAuto')],
]);

/** What a field shows while it is empty and has no value to show; `undefined`
 * for nothing. A word, not a value: it is never written or named as the value
 * in effect. */
export function emptyWord(t: Translate, shape: string, key: string): string | undefined {
  return EMPTY.get(`${shape}.${key}`)?.(t);
}

/** What is said under the rows about a key whose label alone does not say what it
 * does, by `shape.key`. */
const NOTES: ReadonlyMap<string, string> = new Map([
  ['Item.list.overflowText', 'panel.overflowText.note'],
]);

/** The note on `key` of `shape`, for the end of the block its row is in;
 * `undefined` for a key without one. */
export function noteOf(t: Translate, shape: string, key: string): string | undefined {
  const id = NOTES.get(`${shape}.${key}`);
  return id === undefined ? undefined : t(id);
}

/** What the `?` of a row says, by `shape.key`: the string of its text, and of its
 * title where that is more than the row's own label. */
const HELP: ReadonlyMap<string, { readonly title?: string; readonly body: string }> = new Map([
  ['Style.borderRadius', { title: 'help.borderRadius.title', body: 'border.radiusHint' }],
  [
    'Item.qr_code.errorCorrection',
    { title: 'help.errorCorrection.title', body: 'help.errorCorrection.body' },
  ],
  ['Item.page_number.format', { body: 'panel.pageFormat.hint' }],
  ['Item.text.rubySize', { title: 'help.rubySize.title', body: 'help.rubySize.text' }],
  ['Item.char_grid.rubySize', { title: 'help.rubySize.title', body: 'help.rubySize.charGrid' }],
  ['Item.char_grid.kinsoku', { title: 'help.kinsoku.title', body: 'help.kinsoku.body' }],
  ['Item.char_grid.markup', { body: 'panel.charGrid.markupHint' }],
  ['Item.repeat.breakBefore', { body: 'panel.repeat.breakBeforeHint' }],
  ['Item.repeat.cutMarks', { body: 'panel.repeat.cutMarksHint' }],
  ['Band.height', { body: 'panel.band.heightHint' }],
]);

/** The `?` of the row of `key` of `shape`; `undefined` for a row without one. */
export function helpOf(t: Translate, shape: string, key: string): RowHelp | undefined {
  const help = HELP.get(`${shape}.${key}`);
  if (help === undefined) {
    return undefined;
  }
  // Not the label alone: the row's input already has that name.
  const title =
    help.title === undefined
      ? t('panel.section.helpLabel', { title: fieldLabel(t, shape, key) })
      : t(help.title);
  return { title, body: t(help.body) };
}

/** Where the words of a choice are, by `shape.key`, for one that is no choice of
 * a `Style`. */
const CHOICES: ReadonlyMap<string, string> = new Map([
  ['Item.qr_code.errorCorrection', 'panel.qr.ec'],
  ['LineStyle.style', 'border.style'],
  ['Item.table.emptyBehavior', 'panel.tableSettings.empty'],
  ['Item.repeat.breakBefore', 'panel.repeat.breakBefore'],
  ['Item.char_grid.kinsoku', 'panel.charGrid.kinsoku'],
  ['Item.char_grid.markup', 'panel.charGrid.markup'],
  ['Band.repeat', 'panel.band.repeat'],
  ['PageSpec.orientation', 'pageSetup'],
]);

/** The word for one value of the choice `key` of `shape`; its own spelling where
 * there is none. */
export function choiceWord(t: Translate, shape: string, key: string, value: string): string {
  const prefix = CHOICES.get(`${shape}.${key}`);
  return prefix === undefined ? styleOptionLabel(t, key, value) : choiceLabel(t, prefix, value);
}

/** `choiceWord` where the place of `context` is, in that place's own words where it
 * has them. */
export function choiceWordAt(
  t: Translate,
  { shape, wording }: Pick<SchemaContext, 'shape' | 'wording'>,
  key: string,
  value: string,
): string {
  return wording === undefined ? choiceWord(t, shape, key, value) : wording(t, key, value);
}

/** The lines a decoration draws, or that it draws none; a spelling the engine does not
 * take as it is. */
function decorationWords(t: Translate, value: string): string {
  const decoration = decorationOf(value);
  const lines = joinParts({ t }, [
    hasUnderline(decoration) ? t('flow.underline') : '',
    hasLineThrough(decoration) ? t('flow.lineThrough') : '',
  ]);
  return lines || (value === 'none' ? t('panel.tableSection.none') : value);
}

/** A value in the panel's words: a switch as on or off, a length or a number of
 * points with its unit, a fraction as a percentage, a decoration by its lines, a choice
 * in its word, any other text as it is. The row of a key without effect and a closed
 * section both take their words from here. */
export function valueWords(
  t: Translate,
  context: Pick<SchemaContext, 'shape' | 'wording'>,
  { key, spec }: CatalogField,
  value: string | boolean,
): string {
  if (typeof value === 'boolean') {
    return t(value ? 'panel.schema.on' : 'panel.schema.off');
  }
  const scalar = spec.kind === 'sides' ? spec.scalar : spec;
  if (scalar.kind === 'percent') {
    return percentWords(value);
  }
  if (scalar.kind === 'composite' && scalar.name === 'TextDecoration') {
    return decorationWords(t, value);
  }
  return scalar.kind === 'length' || (scalar.kind === 'number' && scalar.unit === 'pt')
    ? lengthText(value)
    : choiceWordAt(t, context, key, value);
}

/** `label` and `words` as a summary joins them. */
export function labelled(label: string, words: string): string {
  return `${label} ${words}`;
}

/** What a summary says of a key that is set: a choice in its word alone, any other
 * value after the key's label (`valueWords`), and the label alone for a value that is
 * no scalar. */
export function settingWord(
  t: Translate,
  context: Pick<SchemaContext, 'shape' | 'wording'>,
  field: CatalogField,
  value: unknown,
): string {
  const said = typeof value === 'boolean' ? value : scalarText(value);
  const label = fieldLabel(t, context.shape, field.key);
  if (said === null) {
    return label;
  }
  const words = valueWords(t, context, field, said);
  return field.spec.kind === 'enum' && typeof value === 'string' ? words : labelled(label, words);
}
