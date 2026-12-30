// The entry table of a container's grid and gaps: what a typed entry and a ▲▼
// click write, one line a field, held in
// `testkit/entryTable/expected/grid.txt`.

import { expect, it } from 'vitest';
import { GRID_ENTRIES } from '../testkit/entryTable/gridEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

/** What the lines of the two counts mean by their columns. */
const COUNTS = `A grid with \`columns\` it cannot read has no count fields, and its row count is
the one its two cells need, whatever \`rows\` holds.
`;

it(
  'the grid fields write what expected/grid.txt says',
  async () => {
    await expect(entryTable(GRID_ENTRIES, COUNTS)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/grid.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
