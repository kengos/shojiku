// What a style section says while it is closed: `closedSummary` over its rows, and
// over the words this file has for some of the keys: the values the item itself sets,
// and of its border or its one outline those of a named style too, in the words the
// panel's other sections use.

import type { ReadFn } from '@shojiku/designer-core';
import { type EffectiveValue, effectiveValueIn } from '../toolbar/effective';
import { hasAnyBorder, readBorder } from './borderModel';
import { hasBorderBox } from './borderTypes';
import { closedSummary } from './closedSummary';
import { fillWords, textParts } from './itemSectionSummaries';
import { isSet } from './schema/fieldEdit';
import type { KeyRowList } from './schema/keyRowList';
import { labelled } from './schema/keyWords';
import { setRows } from './schema/SchemaFields';
import type { StyleRows } from './schema/styleRows';
import type { StyleSectionId } from './schema/styleSections';
import { valueWords } from './schema/valueWords';
import { sourceText } from './sourceName';
import { ownPart, type SummaryPart } from './summaryPart';
import { borderParts, borderWidthRaw } from './tableBorderSummary';
import { lengthText, type SummaryI18n } from './tableContentSummaries';
import { readBand } from './tableStyleModel';
import { sourceFrom } from './valueInEffect';

/** The rows of a style, and what its keys are in effect with. */
interface StyleValues {
  readonly rows: KeyRowList;
  readonly value: (key: string) => EffectiveValue;
}

export interface SummarisedItem extends StyleValues {
  readonly read: ReadFn;
  readonly path: string;
  readonly type: string;
  /** The keys the picture of the border edits, none where there is no picture. */
  readonly picture: readonly string[];
}

/** What of the item's own values the parts read. */
interface Own {
  /** The item's own values that a control of their row could show, whether it has one
   * or not: `abc` is no size, and a word made for a size would not fit it. */
  readonly shown: Readonly<Record<string, unknown>>;
  /** One of them as text, `''` for none. */
  readonly own: (key: string) => string;
  /** Each of them in the words its row has for a value, by key. */
  readonly said: ReadonlyMap<string, string>;
}

type OwnValues = SummarisedItem & Own;

function ownValues<Item extends StyleValues>({ t }: SummaryI18n, item: Item): Item & Own {
  const { fields, values, context } = item.rows;
  const editable = fields.map((field) => ({ ...field, editable: true }));
  const held = setRows(editable, values, context).filter(({ widget }) => widget !== undefined);
  const shown = Object.fromEntries(held.map(({ field, value }) => [field.key, value]));
  const own = (key: string) => (Object.hasOwn(shown, key) ? item.value(key).own : '');
  const said = held.map(
    ({ field, value }) => [field.key, valueWords(t, context, field, value)] as const,
  );
  return { ...item, shown, own, said: new Map(said) };
}

/** The words of `key`, a named style's value included: that one is not the item's
 * own, so its part names no key. It has none where the item sets the key to what the
 * engine cannot read: the named style's value is not in effect, and the row says so. */
function partInEffect(
  { rows, value, own }: OwnValues,
  key: string,
  words: (value: string) => string,
): SummaryPart {
  const { value: inEffect, origin } = value(key);
  if (origin === 'own') {
    return ownPart(key, own(key), words);
  }
  return { words: inEffect === '' || isSet(rows.values, key) ? '' : words(inEffect) };
}

const asWritten = (value: string) => value;

/** The stroke of a line. A key the engine adds to a line is a row like any other. */
function lineParts(item: OwnValues): readonly SummaryPart[] {
  return [partInEffect(item, 'width', lengthText), partInEffect(item, 'color', asWritten)];
}

/** The one outline a form mark draws, whose keys nothing further out than the
 * item's named styles gives. A value by side of one is said by its source, as on its
 * row; one source of both is said once. */
function outlineParts(i18n: SummaryI18n, item: OwnValues): readonly SummaryPart[] {
  const sides = ['borderWidth', 'borderColor'].flatMap((key) => {
    const { bySide, origin, styleName } = item.value(key);
    const source = sourceFrom(origin, styleName);
    return bySide && source !== null && !isSet(item.rows.values, key)
      ? [sourceText(i18n.t, source, { bySide })]
      : [];
  });
  return [
    partInEffect(item, 'borderWidth', lengthText),
    partInEffect(item, 'borderColor', asWritten),
    ...Array.from(new Set(sides), (words) => ({ words })),
    partInEffect(item, 'backgroundColor', fillWords(i18n)),
  ];
}

/** The fill, and what the picture of a border says: no row says that. */
function boxParts(i18n: SummaryI18n, item: OwnValues): readonly SummaryPart[] {
  const { read, path, picture } = item;
  const bordered = picture.length > 0 && hasAnyBorder(readBorder(read, path));
  return [fillPart(i18n, item), { words: bordered ? i18n.t('panel.itemSection.fill.border') : '' }];
}

/** What the picture of a table's border says, which no row does. */
function tableBorderParts(
  i18n: SummaryI18n,
  { read, path, picture }: OwnValues,
): readonly SummaryPart[] {
  return borderParts(i18n, readBorder(read, path), borderWidthRaw(read, path), picture);
}

/** Whether the picture of the border shows a value, the item's own or a named style's:
 * the section then does not say that nothing is set, also where the picture has no
 * words for the value (`borderWidth: abc`, a color without a width). */
function borderIsSet({ read, path, picture }: SummarisedItem): boolean {
  const { width, color, style } = readBorder(read, path);
  const shown = picture.includes('borderStyle') ? [width, color, style] : [width, color];
  return picture.length > 0 && shown.some(({ origin }) => origin !== 'unset');
}

/** The lines of the text, whose words say what they are but for "None". */
function decorationPart({ t }: SummaryI18n, { own, said }: Own): SummaryPart {
  const key = 'textDecoration';
  const words = said.get(key) ?? '';
  return {
    key,
    words: own(key) === 'none' ? labelled(t('panel.field.textDecoration'), words) : words,
  };
}

/** The text settings. */
function textSettingParts(i18n: SummaryI18n, item: StyleValues & Own): readonly SummaryPart[] {
  const { rows, shown, own } = item;
  return [
    ...textParts(i18n, readBand({ style: shown }), own('letterSpacing'), rows.context.wording),
    decorationPart(i18n, item),
  ];
}

function fillPart(i18n: SummaryI18n, { own }: Own): SummaryPart {
  return ownPart('backgroundColor', own('backgroundColor'), fillWords(i18n));
}

function partsOf(i18n: SummaryI18n, item: OwnValues, id: StyleSectionId): readonly SummaryPart[] {
  const { type, said } = item;
  switch (id) {
    case 'text':
      return textSettingParts(i18n, item);
    case 'fill':
      if (type === 'line') {
        return lineParts(item);
      }
      if (type === 'table') {
        return tableBorderParts(i18n, item);
      }
      return hasBorderBox(type) || type === 'char_grid'
        ? boxParts(i18n, item)
        : outlineParts(i18n, item);
    case 'opacity':
    case 'typesetting':
    case 'overflow':
      // A choice, whose word alone says which key it is of, or the one value there.
      return Array.from(said, ([key, words]) => ({ key, words }));
  }
}

/** The words for the keys of a style that is in one section as a whole. */
export function wholeStyleParts(i18n: SummaryI18n, rows: StyleRows): readonly SummaryPart[] {
  const item = ownValues(i18n, { rows, value: (key) => effectiveValueIn(rows.cascade, key) });
  return [...textSettingParts(i18n, item), fillPart(i18n, item)];
}

export function styleSectionSummary(
  i18n: SummaryI18n,
  item: SummarisedItem,
  id: StyleSectionId,
): string {
  const empty = id === 'fill' && borderIsSet(item) ? '' : undefined;
  return closedSummary(i18n, [item.rows], partsOf(i18n, ownValues(i18n, item), id), empty);
}
