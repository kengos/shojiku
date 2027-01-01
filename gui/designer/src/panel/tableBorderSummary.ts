// What the picture of a table's border says while its section is closed, over the read
// model the picture draws from (`readBorder`) and the raw width. The keys it edits have
// no row, so it says nothing of what it has no field for.
//
// A colour is a document string, interpolated verbatim.

import { enumValues, type ReadFn } from '@shojiku/designer-core';
import { namedValue, ownValue, styledNode } from '../toolbar/styledNode';
import { readRecord, record } from '../wire/record';
import { allEqual } from './borderSides';
import type { BorderView } from './borderTypes';
import { engineDefault } from './engineDefaults';
import { styleOptionLabel } from './styleLabels';
import type { SummaryPart } from './summaryPart';
import type { SummaryI18n } from './tableContentSummaries';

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
 * side agrees. A hostile shape says nothing of the lines. `picture` are the keys the
 * picture edits: the style is left out where it is none of them, and all of it where
 * there is no picture. The parts name no key, since no row has these. */
export function borderParts(
  { t }: SummaryI18n,
  view: BorderView,
  widthRaw: unknown,
  picture: readonly string[],
): readonly SummaryPart[] {
  return picture.length === 0
    ? []
    : drawnBorder(t, view, widthRaw, picture.includes('borderStyle')).map((words) => ({ words }));
}
