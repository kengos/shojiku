// What a style section says while it is closed: the values the item itself sets,
// and of its border or its one outline those of a named style too, in the words
// the panel's other sections use. A key those words leave out is named after them
// (`settings`), so that a section never says less than its rows show as set.

import type { CatalogField, ReadFn } from '@shojiku/designer-core';
import { decorationOf } from '../text/spanRuns';
import type { EffectiveValue } from '../toolbar/effective';
import { hasAnyBorder, readBorder } from './borderModel';
import { hasBorderBox } from './borderTypes';
import {
  choicesSummary,
  fillSectionSummary,
  itemTextSummary,
  opacitySummary,
  type Stroke,
  strokeSummary,
} from './itemSectionSummaries';
import { type FieldValues, isSet, valueAt } from './schema/fieldEdit';
import { settingWord } from './schema/keyWords';
import type { StyleSectionId } from './schema/styleSections';
import { sourceText } from './sourceName';
import type { Wording } from './styleLabels';
import type { SummaryI18n } from './tableContentSummaries';
import { readBand } from './tableStyleModel';
import { sourceFrom } from './valueInEffect';

export interface SummarisedItem {
  readonly read: ReadFn;
  readonly path: string;
  readonly type: string;
  /** The shape its style keys are of (`SchemaContext`). */
  readonly shape: string;
  /** The fields of the section's rows, in display order. */
  readonly fields: readonly CatalogField[];
  /** The keys of its own style. */
  readonly values: FieldValues;
  /** What a style key is in effect with. */
  readonly value: (key: string) => EffectiveValue;
  /** The words for a value of a choice, where they are the place's own
   * (`SchemaContext`). */
  readonly wording?: Wording;
  /** Whether a row of the section says that its value cannot be shown. */
  readonly unshown: boolean;
}

/** The keys of the section that are set, each in words, but for the ones that
 * `named` answers the summary has words for already. */
function settings(
  { t }: SummaryI18n,
  { shape, fields, values }: SummarisedItem,
  named: (key: string) => boolean,
): readonly string[] {
  return fields
    .filter(({ key }) => !named(key) && isSet(values, key))
    .map((field) => settingWord(t, shape, field, valueAt(values, field.key)));
}

/** The stroke of a line: every key of the section it sets, since a key the engine
 * adds to a line is one of them. */
function lineOf(i18n: SummaryI18n, item: SummarisedItem): Stroke {
  const { value } = item;
  return {
    width: value('width').value,
    color: value('color').value,
    others: settings(i18n, item, (key) => key === 'width' || key === 'color'),
    fill: '',
  };
}

/** The keys the summary of one outline has words for. */
const OUTLINE_KEYS: readonly string[] = ['borderWidth', 'borderColor', 'backgroundColor'];

/** The one outline a form mark draws, whose keys nothing further out than the
 * item's named styles gives. A value by side is said by its source, as on its row;
 * one source of both is said once. */
function outlineOf(i18n: SummaryI18n, item: SummarisedItem): Stroke {
  const { t } = i18n;
  const { value } = item;
  const [width, color] = [value('borderWidth'), value('borderColor')];
  const sides = [width, color].flatMap(({ bySide, origin, styleName }) => {
    const source = sourceFrom(origin, styleName);
    return bySide && source !== null ? [sourceText(t, source, { bySide })] : [];
  });
  return {
    width: width.value,
    color: color.value,
    others: [
      ...new Set(sides),
      // A value of its own that is not one of an outline leaves the style's in effect.
      ...settings(i18n, item, (key) => OUTLINE_KEYS.includes(key) && value(key).origin === 'own'),
    ],
    fill: value('backgroundColor').value,
  };
}

/** The fill, the border of a border box, and what else is set. */
function boxOf(i18n: SummaryI18n, item: SummarisedItem): string {
  const { read, path, type, value } = item;
  const fill = value('backgroundColor').own;
  const named = (key: string) =>
    key === 'backgroundColor'
      ? fill !== ''
      : key === 'borderWidth' && hasAnyBorder(readBorder(read, path));
  return fillSectionSummary(i18n, read, path, type, fill, settings(i18n, item, named));
}

/** The text settings, and what else is set. */
function textOf(i18n: SummaryI18n, item: SummarisedItem): string {
  const { t } = i18n;
  const { read, path, value } = item;
  const band = readBand(read(path));
  const spacing = value('letterSpacing').own;
  const decoration = value('textDecoration').own;
  // `none` draws no line, and has a word below. Any other spelling that draws
  // none is one the engine does not take.
  const decorated = decoration === 'none' || decorationOf(decoration) !== 'none';
  const texts = new Map([...Object.entries(band), ['letterSpacing', spacing]]);
  const named = (key: string) =>
    key === 'textDecoration' ? decorated : (texts.get(key) ?? '') !== '';
  return itemTextSummary(i18n, band, spacing, decoration, {
    wording: item.wording,
    others: [
      ...settings(i18n, item, named),
      decoration === 'none'
        ? `${t('panel.field.textDecoration')} ${t('panel.tableSection.none')}`
        : '',
    ],
  });
}

/** `keys` are the section's, in display order. */
export function styleSectionSummary(
  i18n: SummaryI18n,
  item: SummarisedItem,
  id: StyleSectionId,
  keys: readonly string[],
): string {
  const { type, value, unshown } = item;
  if (unshown) {
    // In the row's own words: the summaries below would leave the value out, or
    // spell it as if it were in a field.
    return i18n.t('panel.schema.readOnly.value');
  }
  const own = (key: string) => value(key).own;
  const others = () => settings(i18n, item, (key) => own(key) !== '');
  switch (id) {
    case 'text':
      return textOf(i18n, item);
    case 'fill':
      return hasBorderBox(type) || type === 'char_grid'
        ? boxOf(i18n, item)
        : strokeSummary(i18n, type === 'line' ? lineOf(i18n, item) : outlineOf(i18n, item));
    case 'opacity':
      return opacitySummary(i18n, own('opacity'), others());
    case 'typesetting':
    case 'overflow':
      return choicesSummary(i18n, keys, own, others());
  }
}
