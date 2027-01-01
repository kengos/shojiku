// The words an item's decoration-tab sections have for some of their keys while they
// are closed — what the DOCUMENT sets on the item itself, like the table's twin
// (`tableDecorationSummaries`), whose text parts and "not set" wording this reuses so
// the two panels speak one vocabulary.

import { labelled } from './schema/keyWords';
import type { Wording } from './styleLabels';
import { ownPart, type SummaryPart } from './summaryPart';
import { lengthText, type SummaryI18n } from './tableContentSummaries';
import { bandTextParts } from './tableDecorationSummaries';
import type { BandView } from './tableStyleModel';

/** The words of a fill of one colour. */
export function fillWords({ t }: SummaryI18n): (value: string) => string {
  return (value) => t('panel.tableSection.band.fill', { value });
}

/** The parts of a text: those of a table's bands (face, size, weight, colour,
 * alignment, vertical alignment) and letter spacing. `wording` has the words for the
 * alignment, where the place has its own. */
export function textParts(
  i18n: SummaryI18n,
  band: BandView,
  letterSpacing: string,
  wording?: Wording,
): readonly SummaryPart[] {
  return [
    ...bandTextParts(i18n, band, wording),
    ownPart('letterSpacing', letterSpacing, (value) =>
      labelled(i18n.t('panel.field.letterSpacing'), lengthText(value)),
    ),
  ];
}
