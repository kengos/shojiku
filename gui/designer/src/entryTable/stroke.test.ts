// The entry table of borders, outlines and lines: what a typed entry and a ▲▼
// click write, one line a field, held in
// `testkit/entryTable/expected/stroke.txt`.

import { expect, it } from 'vitest';
import { STROKE_ENTRIES } from '../testkit/entryTable/strokeEntries';
import { entryTable, TABLE_TIMEOUT_MS } from '../testkit/entryTable/table';

/** What the lines of the border pen and of the edges mean by their columns. */
const PEN = `A border pen holds its width itself, 1 when the screen opens. A click on "All
sides" or on the edge writes it, over what the document holds: a typed column is
an entry in the pen and then that click, so an entry the pen refuses writes the
1. A click column is a click on the pen's button from the width named and then
the same, with no border drawn yet.
`;

it(
  'the stroke fields write what expected/stroke.txt says',
  async () => {
    await expect(entryTable(STROKE_ENTRIES, PEN)).toMatchFileSnapshot(
      '../testkit/entryTable/expected/stroke.txt',
    );
  },
  TABLE_TIMEOUT_MS,
);
