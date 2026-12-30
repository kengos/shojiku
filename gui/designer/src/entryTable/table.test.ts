// The entry table of a table's own sizes: what a typed entry and a ▲▼ click
// write, one line a field, held in `testkit/entryTable/expected/table.txt`.

import { expect, it } from 'vitest';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';
import { TABLE_ENTRIES } from '../testkit/entryTable/tableEntries';

it(
  'the table fields write what expected/table.txt says',
  async () => {
    await expect(entryTable(TABLE_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/table.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
