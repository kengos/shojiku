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

/** The choices set among `keys`, in the reader's words, for the table's section, which
 * has no rows. `own` answers the item's own value of a key, `''` for none. */
export function choicesSummary(
  i18n: SummaryI18n,
  keys: readonly string[],
  own: (key: string) => string,
): string {
  const words = (key: string) => (value: string) => styleOptionLabel(i18n.t, key, value);
  return partsText(
    i18n,
    keys.map((key) => ownPart(key, own(key), words(key))),
  );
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
export function decorationPart(i18n: SummaryI18n, own: string): SummaryPart {
  const { t } = i18n;
  return ownPart('textDecoration', own, (value) => {
    if (value === 'none') {
      return labelled(t('panel.field.textDecoration'), t('panel.tableSection.none'));
    }
    const decoration = decorationOf(value);
    return joinParts(i18n, [
      hasUnderline(decoration) ? t('flow.underline') : '',
      hasLineThrough(decoration) ? t('flow.lineThrough') : '',
    ]);
  });
}

/** The parts of a text: those of a table's bands (face, size, weight, colour,
 * alignment, vertical alignment where `verticalAlign`) and letter spacing. `wording`
 * has the words for the alignment, where the place has its own. */
export function textParts(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  verticalAlign: boolean,
  wording?: Wording,
): readonly SummaryPart[] {
  return [
    ...bandTextParts(i18n, band, verticalAlign, wording),
    ownPart('letterSpacing', letterSpacing, (value) =>
      labelled(i18n.t('panel.field.letterSpacing'), lengthText(value)),
    ),
  ];
}

/** `textParts` in one line, for the table's own text section, which has no rows. */
export function itemTextSummary(...text: Parameters<typeof textParts>): string {
  return partsText(text[0], textParts(...text));
}
