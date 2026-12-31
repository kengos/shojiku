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
  return partsText(i18n, choiceParts(i18n, keys, own));
}

/** The words of a fill of one colour. */
export function fillWords({ t }: SummaryI18n): (value: string) => string {
  return (value) => t('panel.tableSection.band.fill', { value });
}

/** The item's own opacity as the percentage the field shows. */
export function opacityPart(own: string): SummaryPart {
  return ownPart('opacity', own, (value) => `${opacityPercent(value)}%`);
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

function spacingPart(i18n: SummaryI18n, own: string): SummaryPart {
  return ownPart('letterSpacing', own, (value) =>
    labelled(i18n.t('panel.field.letterSpacing'), lengthText(value)),
  );
}

/** The text section: the parts of a table's text (face, size, weight, colour,
 * alignment, vertical alignment) plus letter spacing and the decoration lines.
 * `wording` has the words for the alignment, where the place has its own. */
export function textParts(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  textDecoration: string,
  wording?: Wording,
): readonly SummaryPart[] {
  return [
    ...bandTextParts(i18n, band, true, wording),
    spacingPart(i18n, letterSpacing),
    { key: 'textDecoration', words: joinParts(i18n, decorationWords(i18n, textDecoration)) },
  ];
}

/** The same in one line for the table's own text section, which has no rows and takes
 * no decoration line: the vertical alignment when the host offers it. */
export function itemTextSummary(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  verticalAlign: boolean,
): string {
  const parts = bandTextParts(i18n, band, verticalAlign);
  return partsText(i18n, [...parts, spacingPart(i18n, letterSpacing)]);
}
