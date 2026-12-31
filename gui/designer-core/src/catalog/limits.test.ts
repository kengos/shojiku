import { describe, expect, it } from 'vitest';
import { keyBounds, keyLimit, maxCells, shapeBounds } from './limits';

// Over the REAL committed catalog: each range below is one the engine states.
const open = { minimum: undefined, exclusiveMinimum: undefined, maximum: undefined };
/** The size past which the engine drops a length. */
const LENGTH = 1_000_000;

describe('keyBounds', () => {
  it('gives the range a number is held to', () => {
    expect(keyBounds('LineStyle', 'width')).toEqual({ ...open, minimum: 0, maximum: 1000 });
    expect(keyBounds('Style', 'borderWidth')).toEqual({ ...open, minimum: 0, maximum: 1000 });
    expect(keyBounds('Style', 'letterSpacing')).toEqual({ ...open, minimum: -1000, maximum: 1000 });
    expect(keyBounds('Style', 'lineHeight')).toEqual({
      ...open,
      exclusiveMinimum: 0,
      maximum: 1000,
    });
  });

  it('gives the range of a length on the key itself', () => {
    expect(keyBounds('Item.repeat_flow', 'gap')).toEqual({ ...open, minimum: 0, maximum: LENGTH });
    expect(keyBounds('Item.table', 'cellPadding')).toEqual({ ...open, minimum: 0 });
    expect(keyBounds('OptBox', 'x')).toEqual({ ...open, minimum: -LENGTH, maximum: LENGTH });
  });

  it('reads the range of a side of a per-side map', () => {
    expect(keyBounds('BorderWidth', 'top')).toEqual({ ...open, minimum: 0 });
  });

  it('reads the range of a key in a form with no name', () => {
    const side = { ...open, exclusiveMinimum: 0, maximum: 14_400 };
    expect(keyBounds('PageSize', 'w')).toEqual(side);
    expect(keyBounds('PageSize', 'h')).toEqual(side);
  });

  it('reads the range of a key of the shape that a shape, or its form, refers to', () => {
    expect(keyBounds('PageMargin', 'top')).toEqual({ ...open, minimum: 0, maximum: LENGTH });
    expect(keyBounds('EdgeSpec', 'top')).toEqual({ ...open, minimum: -LENGTH, maximum: LENGTH });
    expect(keyBounds('PageMargin', 'nope')).toEqual(open);
  });

  it('reads the range of the shape a key refers to, through every reference', () => {
    const inset = { ...open, minimum: 0, maximum: LENGTH };
    expect(keyBounds('OptBox', 'padding')).toEqual(inset);
    expect(keyBounds('PageSpec', 'margin')).toEqual(inset);
    expect(keyBounds('OptBox', 'margin')).toEqual({ ...open, minimum: -LENGTH, maximum: LENGTH });
  });

  it('reads the range of the count, not of an element, for a key that takes a count or a list', () => {
    expect(keyBounds('OptBox', 'columns')).toEqual({ ...open, minimum: 1, maximum: 64 });
    expect(keyBounds('OptBox', 'rows')).toEqual({ ...open, minimum: 1, maximum: 64 });
  });

  it('has no end for a key without a range, and for one the catalog lacks', () => {
    expect(keyBounds('Item.table', 'autoPageBreak')).toEqual(open);
    expect(keyBounds('LineStyle', 'nope')).toEqual(open);
    expect(keyBounds('LineStyle', 'constructor')).toEqual(open);
    expect(keyBounds('Nope', 'width')).toEqual(open);
  });
});

describe('keyLimit', () => {
  it('gives the most entries of a list or a map, and the most characters of a string', () => {
    expect(keyLimit('Item.text', 'spans')).toEqual({ maxItems: 256 });
    expect(keyLimit('Item.text', 'bindings')).toEqual({ maxProperties: 256 });
    expect(keyLimit('RubyPair', 'base')).toEqual({ maxLength: 64 });
    expect(keyLimit('RowSpec', 'conditionalStyles')).toEqual({ maxItems: 16 });
    expect(keyLimit('Template', 'styles')).toEqual({ maxProperties: 256 });
  });

  it('gives the limit of the list form of a key that takes a count or a list', () => {
    expect(keyLimit('OptBox', 'columns')).toEqual({ maxItems: 64 });
    expect(keyLimit('OptBox', 'rows')).toEqual({ maxItems: 64 });
  });

  it('is empty for a key without a limit, and for one the catalog lacks', () => {
    // The limit on each name of the list is not the list's.
    expect(keyLimit('Item.text', 'styleNames')).toEqual({});
    expect(keyLimit('Item.text', 'nope')).toEqual({});
    expect(keyLimit('Nope', 'spans')).toEqual({});
  });
});

describe('maxCells', () => {
  it('gives the keys whose product is held, and its maximum', () => {
    expect(maxCells('GridSpec')).toEqual({ keys: ['columns', 'rows'], max: 64 });
    expect(maxCells('CharGridSpec')).toEqual({ keys: ['charsPerLine', 'lines'], max: 4096 });
  });

  it('is undefined for a shape without one, and for one the catalog lacks', () => {
    expect(maxCells('OptBox')).toBeUndefined();
    expect(maxCells('Nope')).toBeUndefined();
  });
});

describe('shapeBounds', () => {
  it('gives the range of a shape that is one value', () => {
    expect(shapeBounds('GridTrack')).toEqual({
      minimum: 0,
      exclusiveMinimum: undefined,
      maximum: 1_000_000,
    });
  });

  it('has no end for a shape that states none, and for one the catalog lacks', () => {
    const none = { minimum: undefined, exclusiveMinimum: undefined, maximum: undefined };
    expect(shapeBounds('GridSpec')).toEqual(none);
    expect(shapeBounds('Nope')).toEqual(none);
  });
});
