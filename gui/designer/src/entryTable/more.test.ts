// The entry table of 「その他の設定」, drawn from the catalog: what a typed entry and a
// ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/more.txt`.

import { expect, it } from 'vitest';
import { MORE_ENTRIES } from '../testkit/entryTable/moreEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the more fields write what expected/more.txt says',
  async () => {
    await expect(entryTable(MORE_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/more.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
