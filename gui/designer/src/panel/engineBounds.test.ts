// The limits of a list, a string and a grid, as numbers a control can compare
// with whether or not the catalog states one.

import { describe, expect, it } from 'vitest';
import { mostCells, mostCharacters, mostItems } from './engineBounds';

describe('the most a value can hold', () => {
  it('is the number the catalog states', () => {
    expect(mostItems('Item.text', 'spans')).toBe(256);
    expect(mostItems('Item.text', 'ruby')).toBe(256);
    expect(mostItems('RowSpec', 'conditionalStyles')).toBe(16);
    expect(mostCharacters('RubyPair', 'base')).toBe(64);
    expect(mostCharacters('RubyPair', 'text')).toBe(64);
    expect(mostCells('GridSpec')).toBe(64);
  });

  it('has no end where the catalog states none', () => {
    expect(mostItems('Item.table', 'columns')).toBe(Number.POSITIVE_INFINITY);
    expect(mostCharacters('HeaderGroup', 'label')).toBe(Number.POSITIVE_INFINITY);
    expect(mostCells('RowSpec')).toBe(Number.POSITIVE_INFINITY);
  });
});
