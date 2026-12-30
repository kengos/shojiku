// The entry table of the font size and the line height: what a typed entry and
// a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/type.txt`.

import { expect, it } from 'vitest';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';
import { TYPE_ENTRIES } from '../testkit/entryTable/typeEntries';

it(
  'the type fields write what expected/type.txt says',
  async () => {
    await expect(entryTable(TYPE_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/type.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
