// Every row of the entry table, and every numeric key no field takes a typed
// number for, with the reason.

import { BOX_ENTRIES } from './boxEntries';
import { DATA_ENTRIES } from './dataEntries';
import type { Entry } from './entry';
import { GRID_ENTRIES } from './gridEntries';
import { LINE_ENTRIES } from './lineEntries';
import { LOOK_ENTRIES } from './lookEntries';
import { MORE_ENTRIES } from './moreEntries';
import { PAGE_ENTRIES } from './pageEntries';
import { SHEET_ENTRIES } from './sheetEntries';
import { SPACING_ENTRIES } from './spacingEntries';
import { STROKE_ENTRIES } from './strokeEntries';
import { TABLE_ENTRIES } from './tableEntries';
import { TYPE_ENTRIES } from './typeEntries';

/** The rows by area. Each area has its table in `expected/<area>.txt` and the test
 * that makes it in `src/entryTable/<area>.test.ts`. */
export const AREAS = {
  box: BOX_ENTRIES,
  spacing: SPACING_ENTRIES,
  grid: GRID_ENTRIES,
  sheet: SHEET_ENTRIES,
  type: TYPE_ENTRIES,
  look: LOOK_ENTRIES,
  stroke: STROKE_ENTRIES,
  more: MORE_ENTRIES,
  page: PAGE_ENTRIES,
  line: LINE_ENTRIES,
  table: TABLE_ENTRIES,
  data: DATA_ENTRIES,
} satisfies Readonly<Record<string, readonly Entry[]>>;

export const ENTRIES: readonly Entry[] = Object.values(AREAS).flat();

export const NO_FIELD: Readonly<Record<string, string>> = {
  'GridSpec.gap': 'shown as the placeholder of the two gaps, which the panel writes instead',
  'Schema.recommendedStyle': 'a set of style keys, not a number: picked as a named style',
  'Style.textCombineUpright.digits': 'picked from a list of 2, 3 and 4',
};
