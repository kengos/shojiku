import { describe, expect, it } from 'vitest';
import {
  itemInitialOverrides,
  itemStyleInitial,
  keyBounds,
  keyInitial,
  lineStyleInitial,
  textMarkInitialOverrides,
} from './initials';

// Over the REAL committed catalog: each value below is one the engine states.
describe('itemInitialOverrides', () => {
  it('names where an item starts a key elsewhere', () => {
    expect(itemInitialOverrides('table')).toEqual({ borderWidth: 0.5, verticalAlign: 'middle' });
    expect(itemInitialOverrides('char_grid')).toEqual({ borderWidth: 0.5, fontSize: null });
    expect(itemInitialOverrides('text')).toEqual({});
    expect(itemInitialOverrides('nope')).toEqual({});
  });
});

describe('itemStyleInitial', () => {
  it.each([
    ['table', 'borderWidth', 0.5],
    ['table', 'verticalAlign', 'middle'],
    ['char_grid', 'borderWidth', 0.5],
    ['ellipse', 'borderWidth', 1],
  ])('starts %s %s where the type does', (type, key, value) => {
    expect(itemStyleInitial(type, key)).toBe(value);
  });

  it.each([
    ['text', 'verticalAlign', 'top'],
    ['table', 'fontSize', 10],
    ['', 'verticalAlign', 'top'],
    ['nope', 'verticalAlign', 'top'],
  ])('gives %j %s the value in Style where the type states none', (type, key, value) => {
    expect(itemStyleInitial(type, key)).toBe(value);
  });

  it('is undefined where the item works the value out itself', () => {
    expect(itemStyleInitial('char_grid', 'fontSize')).toBeUndefined();
  });

  it('is undefined for a key Style does not have', () => {
    expect(itemStyleInitial('table', 'constructor')).toBeUndefined();
    expect(itemStyleInitial('', 'constructor')).toBeUndefined();
    expect(itemStyleInitial('table', 'nope')).toBeUndefined();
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

describe('keyInitial', () => {
  it.each([
    ['AnchorOffset', 'x', 0],
    ['AnchorOffset', 'y', 0],
    ['Band', 'repeat', 'every_page'],
    ['Body.flow', 'gap', 0],
    ['CharGridSpec', 'charGap', 0],
    ['CharGridSpec', 'lineGap', 0],
    ['EdgeMapRepr', 'top', 0],
    ['EdgeMapRepr', 'right', 0],
    ['EdgeMapRepr', 'bottom', 0],
    ['EdgeMapRepr', 'left', 0],
    ['InsetSpec', 'top', 0],
    ['InsetSpec', 'right', 0],
    ['InsetSpec', 'bottom', 0],
    ['InsetSpec', 'left', 0],
    ['BorderWidth', 'top', 0],
    ['BorderColor', 'left', '#000000'],
    ['GridSpec', 'columns', 1],
    ['GridSpec', 'rows', 1],
    ['GridSpec', 'direction', 'row'],
    ['GridSpec', 'gap', 0],
    ['Item.char_grid', 'kinsoku', 'school'],
    ['Item.char_grid', 'writingMode', 'horizontal_tb'],
    ['Item.page_number', 'format', '{page} / {pages}'],
    ['Item.repeat', 'breakBefore', 'page'],
    ['Item.repeat', 'cutMarks', false],
    ['Item.repeat_flow', 'gap', 0],
    ['Item.table', 'autoPageBreak', true],
    ['Item.table', 'cellPadding', 4],
    ['Item.table', 'emptyBehavior', 'collapse'],
    ['Item.table', 'keepTogether', false],
    ['Item.table', 'mergeEmptyCells', false],
    ['Item.table', 'repeatHeader', true],
    ['LineStyle', 'opacity', 1],
    ['OptBox', 'alignItems', 'stretch'],
    ['OptBox', 'columnSpan', 1],
    ['OptBox', 'gap', 0],
    ['OptBox', 'justifyContent', 'start'],
    ['OptBox', 'margin', 0],
    ['OptBox', 'padding', 0],
    ['OptBox', 'rowSpan', 1],
    ['PageSpec', 'margin', 25],
    ['PageSpec', 'orientation', 'portrait'],
    ['PageSpec', 'size', 'A4'],
    ['RowSpec', 'minHeight', 24],
    ['TextMark', 'padding', '0.4em'],
  ])('starts %s %s at %j', (shape, key, value) => {
    expect(keyInitial(shape, key)).toBe(value);
  });

  it('is undefined for a key the engine works out from another one', () => {
    expect(keyInitial('GridSpec', 'columnGap')).toBeUndefined();
    expect(keyInitial('RowSpec', 'height')).toBeUndefined();
  });

  it.each([
    ['a shape', 'Nope', 'gap'],
    ['an item type', 'Item.nope', 'gap'],
    ['a name below an item type', 'Item.table.row', 'cellPadding'],
    ['an item type with a dot inside its name', 'Item.ta.ble', 'cellPadding'],
    ['an item type left empty', 'Item.', 'gap'],
    ['a type of a shape that has none', 'RowSpec.table', 'minHeight'],
    ['a union named without its type', 'Item', 'cellPadding'],
    ['a type of a union told apart by other keys', 'BorderWidth.top', 'top'],
    ['a key', 'Item.table', 'nope'],
    ['a key of no form of a union', 'InsetSpec', 'nope'],
    ['a key only an object prototype has, in a form', 'InsetSpec', 'constructor'],
    ['a key only an object prototype has', 'Item.table', 'constructor'],
    ['a shape only an object prototype has', 'constructor', 'name'],
  ])('is undefined for %s the catalog does not have', (_, shape, key) => {
    expect(keyInitial(shape, key)).toBeUndefined();
  });
});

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
