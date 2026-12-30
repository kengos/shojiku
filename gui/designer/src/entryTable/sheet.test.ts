// The entry table of a repeat's cells and a manuscript grid: what a typed entry
// and a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/sheet.txt`.

import { expect, it } from 'vitest';
import { SHEET_ENTRIES } from '../testkit/entryTable/sheetEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the sheet fields write what expected/sheet.txt says',
  async () => {
    await expect(entryTable(SHEET_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/sheet.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
