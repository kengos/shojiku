// The words an item's decoration-tab sections have for some of their keys while they
// are closed — what the DOCUMENT sets on the item itself, like the table's twin
// (`tableDecorationSummaries`), whose text parts and "not set" wording this reuses so
// the two panels speak one vocabulary.

import { decorationOf, hasLineThrough, hasUnderline } from '../text/spanRuns';
import { labelled } from './schema/keyWords';
import { styleOptionLabel, type Wording } from './styleLabels';
import { ownPart, partsText, type SummaryPart } from './summaryPart';
import { joinParts, lengthText, type SummaryI18n } from './tableContentSummaries';
import { bandTextParts } from './tableDecorationSummaries';
import type { BandView } from './tableStyleModel';
import { opacityPercent } from './textLookOps';

function unsetOr(i18n: SummaryI18n, parts: readonly SummaryPart[]): string {
  return partsText(i18n, parts, i18n.t('panel.tableSection.band.unset'));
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

/** `choiceParts` in one line, for the table's section, which has no rows. */
export function choicesSummary(
  i18n: SummaryI18n,
  keys: readonly string[],
  own: (key: string) => string,
): string {
  return unsetOr(i18n, choiceParts(i18n, keys, own));
}

/** The words of a fill of one colour. */
export function fillWords({ t }: SummaryI18n): (value: string) => string {
  return (value) => t('panel.tableSection.band.fill', { value });
}

/** The item's own opacity as the percentage the field shows. */
export function opacityPart(own: string): SummaryPart {
  return ownPart('opacity', own, (value) => `${opacityPercent(value)}%`);
}

export interface TextPartsOptions {
  readonly verticalAlign?: boolean;
  /** The words for the alignment, where the place has its own. */
  readonly wording?: Wording;
}

/** The lines a decoration draws, or that it draws none. */
function decorationWords({ t }: SummaryI18n, value: string): readonly string[] {
  if (value === 'none') {
    return [labelled(t('panel.field.textDecoration'), t('panel.tableSection.none'))];
  }
  const decoration = decorationOf(value);
  return [
    hasUnderline(decoration) ? t('flow.underline') : '',
    hasLineThrough(decoration) ? t('flow.lineThrough') : '',
  ];
}

/** The text section: the parts of a table's text (face, size, weight, colour,
 * alignment, vertical alignment when the host offers it) plus letter spacing and
 * the decoration lines. */
export function textParts(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  textDecoration: string,
  { verticalAlign = true, wording }: TextPartsOptions = {},
): readonly SummaryPart[] {
  return [
    ...bandTextParts(i18n, band, verticalAlign, wording),
    ownPart('letterSpacing', letterSpacing, (value) =>
      labelled(i18n.t('panel.field.letterSpacing'), lengthText(value)),
    ),
    { key: 'textDecoration', words: joinParts(i18n, decorationWords(i18n, textDecoration)) },
  ];
}

/** `textParts` in one line, for the table's own text section, which has no rows and
 * takes no decoration line. */
export function itemTextSummary(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  verticalAlign: boolean,
): string {
  return unsetOr(i18n, textParts(i18n, band, letterSpacing, '', { verticalAlign }));
}
