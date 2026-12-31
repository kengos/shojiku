// The one-line summaries an item's decoration-tab sections show while closed —
// what the DOCUMENT sets on the item itself, like the table's twin
// (`tableDecorationSummaries`), whose band text summary and "not set" wording
// this reuses so the two panels speak one vocabulary.

import type { ReadFn } from '@shojiku/designer-core';
import { decorationOf, hasLineThrough, hasUnderline } from '../text/spanRuns';
import { hasAnyBorder, readBorder } from './borderModel';
import { type BorderView, hasBorderBox } from './borderTypes';
import { labelled } from './schema/keyWords';
import { styleOptionLabel, type Wording } from './styleLabels';
import { ownPart, partsText, type SummaryPart } from './summaryPart';
import { joinParts, lengthText, type SummaryI18n } from './tableContentSummaries';
import { bandTextParts } from './tableDecorationSummaries';
import type { BandView } from './tableStyleModel';
import { opacityPercent } from './textLookOps';

function unsetOr(i18n: SummaryI18n, text: string): string {
  return text === '' ? i18n.t('panel.tableSection.band.unset') : text;
}

/** The choices set among `keys`, in the reader's words. `own` answers the item's own
 * value of a key, `''` for none. */
export function choiceParts(
  { t }: SummaryI18n,
  keys: readonly string[],
  own: (key: string) => string,
): readonly SummaryPart[] {
  return keys.map((key) => ownPart(key, own(key), (value) => styleOptionLabel(t, key, value)));
}

/** `choiceParts` and what else is set, in words. */
export function choicesSummary(
  i18n: SummaryI18n,
  keys: readonly string[],
  own: (key: string) => string,
  others: readonly string[] = [],
): string {
  return unsetOr(i18n, joinParts(i18n, [partsText(i18n, choiceParts(i18n, keys, own)), ...others]));
}

/** The fill colour, whether any border side is drawn, and what else is set, in
 * words. */
export function fillSummary(
  i18n: SummaryI18n,
  fill: string,
  border: BorderView | null,
  others: readonly string[] = [],
): string {
  return unsetOr(
    i18n,
    joinParts(i18n, [
      fill === '' ? '' : i18n.t('panel.tableSection.band.fill', { value: fill }),
      border !== null && hasAnyBorder(border) ? i18n.t('panel.itemSection.fill.border') : '',
      ...others,
    ]),
  );
}

/** The item's own opacity as the percentage the field shows, or what is set in
 * place of one, in words. */
export function opacitySummary(
  i18n: SummaryI18n,
  own: string,
  others: readonly string[] = [],
): string {
  return unsetOr(i18n, joinParts(i18n, [own === '' ? '' : `${opacityPercent(own)}%`, ...others]));
}

export interface TextPartsOptions {
  readonly verticalAlign?: boolean;
  /** The words for the alignment, where the place has its own. */
  readonly wording?: Wording;
}

export interface ItemTextOptions extends TextPartsOptions {
  readonly others?: readonly string[];
}

/** The text section: those of a table's text (face, size, weight, colour,
 * alignment, vertical alignment when the host offers it) plus letter spacing and
 * the decoration lines. */
export function textParts(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  textDecoration: string,
  { verticalAlign = true, wording }: TextPartsOptions = {},
): readonly SummaryPart[] {
  const { t } = i18n;
  const decoration = decorationOf(textDecoration);
  const lines = [
    hasUnderline(decoration) ? t('flow.underline') : '',
    hasLineThrough(decoration) ? t('flow.lineThrough') : '',
  ];
  return [
    ...bandTextParts(i18n, band, verticalAlign, wording),
    ownPart('letterSpacing', letterSpacing, (value) =>
      labelled(t('panel.field.letterSpacing'), lengthText(value)),
    ),
    { key: 'textDecoration', words: joinParts(i18n, lines) },
  ];
}

/** `textParts` and what else is set, in words. The table's own text section reads it
 * too, for the letter spacing its cells inherit. */
export function itemTextSummary(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  textDecoration: string,
  { others = [], ...options }: ItemTextOptions = {},
): string {
  const parts = textParts(i18n, band, letterSpacing, textDecoration, options);
  return unsetOr(i18n, joinParts(i18n, [partsText(i18n, parts), ...others]));
}

/** The fill-and-border section: the fill, the border of a border box, and what
 * else is set, in words. */
export function fillSectionSummary(
  i18n: SummaryI18n,
  read: ReadFn,
  path: string,
  type: string,
  fill: string,
  others: readonly string[] = [],
): string {
  return fillSummary(i18n, fill, hasBorderBox(type) ? readBorder(read, path) : null, others);
}

/** One outline that is no border box's; `''` for what is not set. */
export interface Stroke {
  readonly width: string;
  readonly color: string;
  /** What else it is set with, in words. */
  readonly others: readonly string[];
  readonly fill: string;
}

/** The outline's width and colour, what else it is set with, and the fill inside it. */
export function strokeSummary(i18n: SummaryI18n, { width, color, others, fill }: Stroke): string {
  return unsetOr(
    i18n,
    joinParts(i18n, [
      width === '' ? '' : lengthText(width),
      color,
      ...others,
      fill === '' ? '' : i18n.t('panel.tableSection.band.fill', { value: fill }),
    ]),
  );
}
