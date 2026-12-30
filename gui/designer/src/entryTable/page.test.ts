// The entry table of the page setup, the document's version and the bands: what
// a typed entry and a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/page.txt`.

import { expect, it } from 'vitest';
import { PAGE_ENTRIES } from '../testkit/entryTable/pageEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the page fields write what expected/page.txt says',
  async () => {
    await expect(entryTable(PAGE_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/page.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
