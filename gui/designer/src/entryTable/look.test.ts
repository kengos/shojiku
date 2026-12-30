// The entry table of letter spacing, opacity, rubies and the circle around a
// text: what a typed entry and a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/look.txt`.

import { expect, it } from 'vitest';
import { LOOK_ENTRIES } from '../testkit/entryTable/lookEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the look fields write what expected/look.txt says',
  async () => {
    await expect(entryTable(LOOK_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/look.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
