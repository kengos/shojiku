// The one-line summaries the table's DECORATION-tab sections show while closed.
// The content-tab twin is `tableContentSummaries.ts`, which also owns the shared
// helpers. Pure over the read models the sections render from
// (`readTableStyle` + `matchPreset`, the band views, the rule list, `styleNames`).
// The border's is in `tableBorderSummary.ts`.
//
// Colours and style names are document strings, interpolated verbatim.

import { formatList } from '../i18n/format';
import { styleOptionLabel, type Wording } from './styleLabels';
import { ownPart, partsText, type SummaryPart } from './summaryPart';
import { joinParts, lengthText, type SummaryI18n } from './tableContentSummaries';
import type { BandView, TableStyleView } from './tableStyleModel';
import { matchPreset } from './tableStylePresets';

/** An alignment's label, or — for a spelling the closed label map lacks, which a
 * document can carry — the spelling itself rather than the catalog KEY
 * `translate` returns for a miss. Shared with the rule chips. */
export function alignLabel(t: SummaryI18n['t'], value: string): string {
  return styleOptionLabel(t, 'textAlign', value);
}

/** `alignLabel`'s vertical twin. */
export function valignLabel(t: SummaryI18n['t'], value: string): string {
  return styleOptionLabel(t, 'verticalAlign', value);
}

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

/** One band's authored values — what the DOCUMENT sets on the band, not what
 * the cascade resolves: a closed section answers "did anyone set this row's
 * look?". Named styles on the band are part of that answer, so they are listed
 * by name (their contents are the styles' business). */
export function bandSummary(
  i18n: SummaryI18n,
  band: BandView,
  styleNames: readonly string[],
  /** Whether to report the band's vertical alignment: the header band's caller
   * passes `true` unconditionally; the body band's passes whether the engine
   * honours it (`bodyValignOffered`), since against an older engine a body band's
   * value does nothing and is not reported as if it did. */
  verticalAlign = false,
): string {
  const { t, locale } = i18n;
  const text = joinParts(i18n, [
    alignLabel(t, band.textAlign),
    band.backgroundColor === ''
      ? ''
      : t('panel.tableSection.band.fill', { value: band.backgroundColor }),
    band.color === '' ? '' : t('panel.tableSection.band.color', { value: band.color }),
    styleOptionLabel(t, 'fontWeight', band.fontWeight),
    ...typeParts(i18n, band),
    valignPart(i18n, band, verticalAlign),
    styleNames.length === 0
      ? ''
      : t('panel.tableSection.band.styles', { names: formatList(styleNames, locale) }),
  ]);
  return text === '' ? t('panel.tableSection.band.unset') : text;
}

/** A band's vertical alignment as a summary part — '' when the section does
 * not offer it or nothing is authored; an unknown spelling as its own text. */
function valignPart(i18n: SummaryI18n, band: BandView, offered: boolean): string {
  return offered ? valignLabel(i18n.t, band.verticalAlign) : '';
}

/** The type-face parts of a band — family, size, italic — which the table's
 * own 「文字」 section summarises by themselves. */
function typeParts(i18n: SummaryI18n, band: BandView): readonly string[] {
  return [
    band.fontFamily,
    band.fontSize === '' ? '' : lengthText(band.fontSize),
    styleOptionLabel(i18n.t, 'fontStyle', band.fontStyle),
  ];
}

/** The text settings of one style as AUTHORED, each the words of its key: the type
 * face, weight, colour and alignment, and the vertical alignment where the engine
 * honours it (the same gate as `bandSummary`'s). */
export function bandTextParts(
  i18n: SummaryI18n,
  band: BandView,
  verticalAlign: boolean,
  wording: Wording = styleOptionLabel,
): readonly SummaryPart[] {
  const { t } = i18n;
  const [family, size, slant] = typeParts(i18n, band);
  return [
    { key: 'fontFamily', words: family },
    { key: 'fontSize', words: size },
    { key: 'fontStyle', words: slant },
    { key: 'fontWeight', words: styleOptionLabel(t, 'fontWeight', band.fontWeight) },
    ownPart('color', band.color, (value) => t('panel.tableSection.band.color', { value })),
    { key: 'textAlign', words: wording(t, 'textAlign', band.textAlign) },
    { key: 'verticalAlign', words: valignPart(i18n, band, verticalAlign) },
  ];
}

/** The table's own text settings (`table.style`), which it hands every cell. */
export function textSummary(i18n: SummaryI18n, table: BandView, verticalAlign = false): string {
  const parts = bandTextParts(i18n, table, verticalAlign);
  return partsText(i18n, parts);
}

export function conditionsSummary(i18n: SummaryI18n, count: number): string {
  return count === 0
    ? i18n.t('panel.tableSection.none')
    : i18n.t('panel.tableSection.conditions.count', { n: count });
}

export function styleNamesSummary(i18n: SummaryI18n, names: readonly string[]): string {
  return names.length === 0 ? i18n.t('panel.tableSection.none') : formatList(names, i18n.locale);
}
