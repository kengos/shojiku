// When the row of the minimum height stands under the height of fixed rows.

import { describe, expect, it } from 'vitest';
import { minHeightRow } from './tableKeyRows';

const row = (height: number | null, capabilities?: readonly string[]) =>
  minHeightRow(
    (key) => key,
    () => ({ type: 'table', row: { height, minHeight: 40 } }),
    capabilities,
    'body.items[0]',
  );

describe('minHeightRow', () => {
  it('is the one key of fixed rows, not to be edited', () => {
    const list = row(20);
    expect(list?.fields.map(({ key, editable }) => [key, editable])).toEqual([
      ['minHeight', false],
    ]);
    expect(list?.values).toEqual({ height: 20, minHeight: 40 });
  });

  it('is absent while the rows are auto, and in an engine without row heights', () => {
    expect(row(null)).toBeUndefined();
    expect(row(20, ['table.style'])).toBeUndefined();
    expect(row(20, ['table.row.height'])).toBeDefined();
  });
});
