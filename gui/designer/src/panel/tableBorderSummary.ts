// The one-line summary the table's Border section shows while closed, over the read
// model the section renders from (`readBorder`) and the raw width. The section is made
// by hand and has no rows, so it says nothing of what has no field in it.
//
// A colour is a document string, interpolated verbatim.

import { enumValues, type ReadFn } from '@shojiku/designer-core';
import { namedValue, ownValue, styledNode } from '../toolbar/styledNode';
import { readRecord, record } from '../wire/record';
import { allEqual } from './borderSides';
import { type BorderView, borderEditorKeys } from './borderTypes';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { labelled } from './schema/keyWords';
import { styleOptionLabel } from './styleLabels';
import type { SummaryPart } from './summaryPart';
import { joinParts, lengthText, type SummaryI18n } from './tableContentSummaries';

/** A line style worth naming: not the one an unset key draws. */
function namedLineStyle(style: string): boolean {
  return style !== engineDefault('borderStyle') && enumValues('BorderStyleKind').includes(style);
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
 * outer frame (a per-side map). Line style and colour ride along only when every
 * side agrees. A hostile shape says nothing of the lines. The style is left out on
 * an engine without it, where `BorderEditor` has no field for it. No row has these
 * keys, so the parts name none. */
export function borderParts(
  { t }: SummaryI18n,
  view: BorderView,
  widthRaw: unknown,
  capabilities: readonly string[] | undefined,
): readonly SummaryPart[] {
  const lineTypes = borderEditorKeys(capabilities).includes('borderStyle');
  return drawnBorder(t, view, widthRaw, lineTypes).map((words) => ({ words }));
}

/** `borderParts` in one line, and the corner radius (`''` = none), which the section
 * has a field for though a table draws none; left out on an engine without it. */
export function borderSummary(
  i18n: SummaryI18n,
  view: BorderView,
  widthRaw: unknown,
  radius: string,
  capabilities: readonly string[] | undefined,
): string {
  const corners =
    radius === '' || !hasCapability(capabilities, 'style.borderRadius')
      ? ''
      : labelled(i18n.t('panel.field.borderRadius'), lengthText(radius));
  const parts = borderParts(i18n, view, widthRaw, capabilities);
  return joinParts(i18n, [...parts.map(({ words }) => words), corners]);
}
