// The one-line summaries the table's DECORATION-tab sections show while closed.
// The content-tab twin is `tableContentSummaries.ts`, which also owns the shared
// helpers. Pure over the read models the sections render from
// (`readTableStyle` + `matchPreset`, `readBorder`, the band views, the rule
// list, `styleNames`).
//
// Colours and style names are document strings, interpolated verbatim.

import { enumValues, type ReadFn } from '@shojiku/designer-core';
import { formatList } from '../i18n/format';
import { namedValue, ownValue, styledNode } from '../toolbar/styledNode';
import { readRecord, record } from '../wire/record';
import { allEqual } from './borderSides';
import { type BorderView, borderEditorKeys } from './borderTypes';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { labelled } from './schema/keyWords';
import { styleOptionLabel, type Wording } from './styleLabels';
import { ownPart, partsText, type SummaryPart } from './summaryPart';
import { joinParts, lengthText, type SummaryI18n } from './tableContentSummaries';
import type { BandView, TableStyleView } from './tableStyleModel';
import { matchPreset } from './tableStylePresets';

/** A line style worth naming: not the one an unset key draws. */
function namedLineStyle(style: string): boolean {
  return style !== engineDefault('borderStyle') && enumValues('BorderStyleKind').includes(style);
}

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

export function styleSummary(i18n: SummaryI18n, view: TableStyleView, gridWidth: string): string {
  return partsText(i18n, styleParts(i18n, view, gridWidth));
}

/** The `borderWidth` the table actually carries — its own, else the winning
 * named style's — as the RAW wire value, because on a table the FORM decides
 * what is drawn: one number is the grid, a per-side map is an outer frame even
 * when its four sides are equal (docs/engine/table.md). The parsed side map
 * cannot tell those two apart. */
export function borderWidthRaw(read: ReadFn, path: string): unknown {
  const node = styledNode(readRecord(read, path));
  return (
    ownValue(node, 'borderWidth') ??
    namedValue(node, readRecord(read, 'styles') ?? {}, 'borderWidth')?.raw
  );
}

/** What the width draws and, where it draws a line, the line's colour and, with
 * `lineTypes`, its style. */
function drawnBorder(
  t: SummaryI18n['t'],
  view: BorderView,
  widthRaw: unknown,
  lineTypes: boolean,
): readonly string[] {
  const style = view.style.effective.top;
  const line = [
    lineTypes && allEqual(view.style.effective) && namedLineStyle(style)
      ? styleOptionLabel(t, 'borderStyle', style)
      : '',
    allEqual(view.color.effective) ? view.color.effective.top : '',
  ];
  if (widthRaw === undefined) {
    return [t('panel.tableSection.border.default'), ...line];
  }
  if (record(widthRaw) !== undefined) {
    return [t('panel.tableSection.border.frame'), ...line];
  }
  if (typeof widthRaw !== 'number') {
    // A hostile shape (an array, a string) the side-map parse reads as no
    // border: no claim either way.
    return [];
  }
  const width = view.width.effective.top;
  return width === 0
    ? [t('panel.tableSection.border.noGrid')]
    : [t('panel.tableSection.border.grid', { value: `${width}pt` }), ...line];
}

/** Grid (one width; the engine default 0.5pt while unset, `0` removes it) or
 * outer frame (a per-side map), and the corner radius (`''` = none), which the
 * section has a field for though a table draws none. Line style and colour ride
 * along only when every side agrees. A hostile shape says nothing of the lines.
 * The style and the radius are left out on an engine without them, where
 * `BorderEditor` has no field for them. */
export function borderSummary(
  i18n: SummaryI18n,
  view: BorderView,
  widthRaw: unknown,
  radius: string,
  capabilities: readonly string[] | undefined,
): string {
  const lineTypes = borderEditorKeys(capabilities).includes('borderStyle');
  const corners =
    radius === '' || !hasCapability(capabilities, 'style.borderRadius')
      ? ''
      : labelled(i18n.t('panel.field.borderRadius'), lengthText(radius));
  return joinParts(i18n, [...drawnBorder(i18n.t, view, widthRaw, lineTypes), corners]);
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
  return partsText(i18n, parts, i18n.t('panel.tableSection.band.unset'));
}

export function conditionsSummary(i18n: SummaryI18n, count: number): string {
  return count === 0
    ? i18n.t('panel.tableSection.none')
    : i18n.t('panel.tableSection.conditions.count', { n: count });
}

export function styleNamesSummary(i18n: SummaryI18n, names: readonly string[]): string {
  return names.length === 0 ? i18n.t('panel.tableSection.none') : formatList(names, i18n.locale);
}
