// The one-line summaries the table's DECORATION-tab sections show while closed.
// The content-tab twin is `tableContentSummaries.ts`, which also owns the shared
// helpers. Pure over the read models the sections render from
// (`readTableStyle` + `matchPreset`, the rule list, `styleNames`).
// The border's is in `tableBorderSummary.ts`.
//
// Colours and style names are document strings, interpolated verbatim.

import { formatList } from '../i18n/format';
import { styleOptionLabel, type Wording } from './styleLabels';
import { type KeyPart, ownPart, type SummaryPart } from './summaryPart';
import { lengthText, type SummaryI18n } from './tableContentSummaries';
import type { BandView, TableStyleView } from './tableStyleModel';
import { matchPreset } from './tableStylePresets';

export function styleParts(
  { t }: SummaryI18n,
  view: TableStyleView,
  gridWidth: string,
): readonly SummaryPart[] {
  const preset = matchPreset(view, gridWidth);
  return [
    {
      words:
        preset === null
          ? t('panel.tableSection.style.custom')
          : t(`panel.tableStyle.preset.${preset}`),
    },
    {
      key: 'visuallyHidden',
      words: view.hiddenHeader ? t('panel.tableSection.style.hiddenHeader') : '',
    },
  ];
}

/** The named styles of a row, which decide its look too: by name, since what they hold
 * is the styles' business. `''` for none. */
export function bandNamesPart({ t, locale }: SummaryI18n, names: readonly string[]): string {
  return names.length === 0
    ? ''
    : t('panel.tableSection.band.styles', { names: formatList(names, locale) });
}

/** The text settings of one style as AUTHORED, each the words of its key: the type
 * face, weight, colour and the two alignments. */
export function bandTextParts(
  i18n: SummaryI18n,
  band: BandView,
  wording: Wording = styleOptionLabel,
): readonly KeyPart[] {
  const { t } = i18n;
  return [
    { key: 'fontFamily', words: band.fontFamily },
    { key: 'fontSize', words: band.fontSize === '' ? '' : lengthText(band.fontSize) },
    { key: 'fontStyle', words: styleOptionLabel(t, 'fontStyle', band.fontStyle) },
    { key: 'fontWeight', words: styleOptionLabel(t, 'fontWeight', band.fontWeight) },
    ownPart('color', band.color, (value) => t('panel.tableSection.band.color', { value })),
    { key: 'textAlign', words: wording(t, 'textAlign', band.textAlign) },
    { key: 'verticalAlign', words: styleOptionLabel(t, 'verticalAlign', band.verticalAlign) },
  ];
}

export function conditionsSummary(i18n: SummaryI18n, count: number): string {
  return count === 0
    ? i18n.t('panel.tableSection.none')
    : i18n.t('panel.tableSection.conditions.count', { n: count });
}

export function styleNamesSummary(i18n: SummaryI18n, names: readonly string[]): string {
  return names.length === 0 ? i18n.t('panel.tableSection.none') : formatList(names, i18n.locale);
}
