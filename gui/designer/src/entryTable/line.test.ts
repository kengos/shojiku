// The entry table of a line's two ends: what a typed entry and a ▲▼ click
// write, one line a field, held in `testkit/entryTable/expected/line.txt`.

import { expect, it } from 'vitest';
import { LINE_ENTRIES } from '../testkit/entryTable/lineEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the line fields write what expected/line.txt says',
  async () => {
    await expect(entryTable(LINE_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/line.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
