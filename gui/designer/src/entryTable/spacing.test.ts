// The entry table of the size limits, the padding and the margin: what a typed
// entry and a ▲▼ click write, one line a field, held in
// `testkit/entryTable/expected/spacing.txt`.

import { expect, it } from 'vitest';
import { SPACING_ENTRIES } from '../testkit/entryTable/spacingEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

it(
  'the spacing fields write what expected/spacing.txt says',
  async () => {
    await expect(entryTable(SPACING_ENTRIES)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/spacing.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
