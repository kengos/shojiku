import { describe, expect, it } from 'vitest';
import { itemInitialOverrides, lineStyleInitial, textMarkInitialOverrides } from './initials';

// Over the REAL committed catalog: each value below is one the engine states.
describe('itemInitialOverrides', () => {
  it('names where an item starts a key elsewhere', () => {
    expect(itemInitialOverrides('table')).toEqual({ borderWidth: 0.5, verticalAlign: 'middle' });
    expect(itemInitialOverrides('char_grid')).toEqual({ borderWidth: 0.5, fontSize: null });
    expect(itemInitialOverrides('text')).toEqual({});
    expect(itemInitialOverrides('nope')).toEqual({});
  });
});

describe('lineStyleInitial', () => {
  it('gives the value a line starts each stroke key at', () => {
    expect(lineStyleInitial('style')).toBe('solid');
    expect(lineStyleInitial('width')).toBe(1);
  });

  it('is undefined for a key the shape does not have', () => {
    expect(lineStyleInitial('fontSize')).toBeUndefined();
    expect(lineStyleInitial('constructor')).toBeUndefined();
  });
});

describe('textMarkInitialOverrides', () => {
  it('starts the outline at 1 pt', () => {
    expect(textMarkInitialOverrides()).toEqual({ borderWidth: 1 });
  });
});
