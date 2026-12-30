// The entry table of an item's box, a card's size, the body's region and the
// gaps: what a typed entry and a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/box.txt`.

import { expect, it } from 'vitest';
import { BOX_ENTRIES } from '../testkit/entryTable/boxEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the box fields write what expected/box.txt says',
  async () => {
    await expect(entryTable(BOX_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/box.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
