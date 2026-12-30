import { describe, expect, it } from 'vitest';
import { keyBounds } from './limits';

// Over the REAL committed catalog: each range below is one the engine states.
describe('keyBounds', () => {
  it('gives the range a number is held to', () => {
    expect(keyBounds('LineStyle', 'width')).toEqual({
      minimum: 0,
      exclusiveMinimum: undefined,
      maximum: 1000,
    });
    expect(keyBounds('Style', 'borderWidth')).toEqual({
      minimum: 0,
      exclusiveMinimum: undefined,
      maximum: 1000,
    });
    expect(keyBounds('Style', 'letterSpacing')).toEqual({
      minimum: -1000,
      exclusiveMinimum: undefined,
      maximum: 1000,
    });
    expect(keyBounds('Style', 'lineHeight')).toEqual({
      minimum: undefined,
      exclusiveMinimum: 0,
      maximum: 1000,
    });
  });

  it('reads the range of a side of a per-side map', () => {
    expect(keyBounds('BorderWidth', 'top')).toEqual({
      minimum: 0,
      exclusiveMinimum: undefined,
      maximum: undefined,
    });
  });

  it('has no end for a key without a range, and for one the catalog lacks', () => {
    const open = { minimum: undefined, exclusiveMinimum: undefined, maximum: undefined };
    expect(keyBounds('Item.table', 'autoPageBreak')).toEqual(open);
    expect(keyBounds('LineStyle', 'nope')).toEqual(open);
    expect(keyBounds('LineStyle', 'constructor')).toEqual(open);
    expect(keyBounds('Nope', 'width')).toEqual(open);
  });
});
