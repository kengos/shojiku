// What a style section says while it is closed: the values the item itself sets,
// and of its border or its one outline those of a named style too, in the words
// the panel's other sections use.

import type { CatalogField, ReadFn } from '@shojiku/designer-core';
import type { EffectiveValue } from '../toolbar/effective';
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
  /** Whether a row of the section says that its value cannot be shown. */
  readonly unshown: boolean;
}

/** The keys of the section that are set and that `said` picks, each in words. */
function settings(
  { t }: SummaryI18n,
  { shape, fields, values }: SummarisedItem,
  said: (key: string) => boolean,
): readonly string[] {
  return fields
    .filter(({ key }) => said(key) && isSet(values, key))
    .map((field) => settingWord(t, shape, field, valueAt(values, field.key)));
}

/** The stroke of a line: every key of the section it sets, since a key the engine
 * adds to a line is one of them. */
function lineOf(i18n: SummaryI18n, item: SummarisedItem): Stroke {
  const { value } = item;
  return {
    width: value('width').value,
    color: value('color').value,
    others: settings(i18n, item, (key) => key !== 'width' && key !== 'color'),
    fill: '',
  };
}

/** The one outline a form mark draws, whose keys nothing further out than the
 * item's named styles gives. A value by side is said by its source, as on its row;
 * one source of both is said once. */
function outlineOf({ t }: SummaryI18n, { value }: SummarisedItem): Stroke {
  const [width, color] = [value('borderWidth'), value('borderColor')];
  const sides = [width, color].flatMap(({ bySide, origin, styleName }) => {
    const source = sourceFrom(origin, styleName);
    return bySide && source !== null ? [sourceText(t, source, { bySide })] : [];
  });
  return {
    width: width.value,
    color: color.value,
    others: [...new Set(sides)],
    fill: value('backgroundColor').value,
  };
}

/** `keys` are the section's, in display order. */
export function styleSectionSummary(
  i18n: SummaryI18n,
  item: SummarisedItem,
  id: StyleSectionId,
  keys: readonly string[],
): string {
  const { read, path, type, value, unshown } = item;
  if (unshown) {
    // In the row's own words: the summaries below would leave the value out, or
    // spell it as if it were in a field.
    return i18n.t('panel.schema.readOnly.value');
  }
  const own = (key: string) => value(key).own;
  switch (id) {
    case 'text': {
      const { t } = i18n;
      const decoration = own('textDecoration');
      return itemTextSummary(i18n, readBand(read(path)), own('letterSpacing'), decoration, {
        others: [
          ...settings(i18n, item, (key) => key === 'lineHeight'),
          // A decoration of `none` draws no line to name.
          decoration === 'none'
            ? `${t('panel.field.textDecoration')} ${t('panel.tableSection.none')}`
            : '',
        ],
      });
    }
    case 'fill':
      return hasBorderBox(type)
        ? fillSectionSummary(
            i18n,
            read,
            path,
            type,
            own('backgroundColor'),
            settings(i18n, item, (key) => key === 'borderRadius'),
          )
        : strokeSummary(i18n, type === 'line' ? lineOf(i18n, item) : outlineOf(i18n, item));
    case 'opacity':
      return opacitySummary(i18n, own('opacity'));
    case 'typesetting':
    case 'overflow':
      return choicesSummary(i18n, keys, own);
  }
}
