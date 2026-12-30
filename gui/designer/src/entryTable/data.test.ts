// The entry table of the values compared with data, and the data items: what a
// typed entry and a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/data.txt`.

import { expect, it } from 'vitest';
import { DATA_ENTRIES } from '../testkit/entryTable/dataEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the data fields write what expected/data.txt says',
  async () => {
    await expect(entryTable(DATA_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/data.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
