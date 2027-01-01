// The catalog section's value reads and entry rules: what an edited object
// holds, whether an edit changes it, the op a live host makes of one, and what
// a typed numeric entry authors under the catalog's bounds.

import { describe, expect, it } from 'vitest';
import { countEntry, inBounds, lengthEntry, numberEntry, textEntry } from './entries';
import {
  fieldEditOp,
  isSet,
  lineText,
  partValues,
  sameValue,
  scalarText,
  setCount,
  valueAt,
} from './fieldEdit';

describe('the edited object', () => {
  it('reads own keys only, and counts a `~` as unset', () => {
    const values = { lineBreak: 'strict', opacity: null };
    expect(valueAt(values, 'lineBreak')).toBe('strict');
    expect(valueAt(values, 'constructor')).toBeUndefined();
    expect(isSet(values, 'lineBreak')).toBe(true);
    expect(isSet(values, 'opacity')).toBe(false);
    expect(isSet(values, 'overflow')).toBe(false);
    expect(setCount(values, ['lineBreak', 'opacity', 'overflow'])).toBe(1);
  });

  it('shows a string or a finite number as text, and nothing else', () => {
    expect(scalarText('12mm')).toBe('12mm');
    expect(scalarText(0.5)).toBe('0.5');
    expect(scalarText(Number.NaN)).toBeNull();
    expect(scalarText(true)).toBeNull();
    expect(scalarText({ top: 1 })).toBeNull();
  });

  it('shows a text with a line break in no one-line input', () => {
    expect(lineText('a b')).toBe('a b');
    expect(lineText(0.5)).toBe('0.5');
    expect(lineText(true)).toBeNull();
    expect(lineText('a\nb')).toBeNull();
    expect(lineText('a\rb')).toBeNull();
    expect(lineText('a b\n')).toBeNull();
    expect(lineText('a b\r\n')).toBeNull();
  });
});

describe('sameValue', () => {
  it('treats absent and `~` as one unset state', () => {
    expect(sameValue(undefined, undefined)).toBe(true);
    expect(sameValue(null, undefined)).toBe(true);
    expect(sameValue('strict', undefined)).toBe(false);
    expect(sameValue(undefined, 'strict')).toBe(false);
    expect(sameValue(null, 'strict')).toBe(false);
  });

  it('compares scalars by value and maps by their serialized form', () => {
    expect(sameValue(12, 12)).toBe(true);
    expect(sameValue('12', 12)).toBe(false);
    expect(sameValue({ digits: 2 }, { digits: 2 })).toBe(true);
    expect(sameValue({ digits: 2 }, { digits: 3 })).toBe(false);
  });
});

describe('fieldEditOp', () => {
  it('removes, writes a scalar in place, or replaces a map, under the base keys', () => {
    expect(
      fieldEditOp(undefined, ['styles', 's'], { keys: ['opacity'], value: undefined }),
    ).toEqual({ op: 'removeKey', path: undefined, keys: ['styles', 's', 'opacity'] });
    expect(fieldEditOp('body.items[0]', [], { keys: ['overflowText'], value: 'more' })).toEqual({
      op: 'setScalar',
      path: 'body.items[0]',
      keys: ['overflowText'],
      value: 'more',
    });
    expect(
      fieldEditOp(undefined, ['defaults', 'style'], {
        keys: ['textCombineUpright'],
        value: { digits: 2 },
      }),
    ).toEqual({
      op: 'putValue',
      path: undefined,
      keys: ['defaults', 'style', 'textCombineUpright'],
      value: { digits: 2 },
    });
  });
});

describe('partValues', () => {
  it('reads the map at the base keys, and the node itself at none', () => {
    const node = { row: { height: 9 } };
    expect(partValues(node, [])).toBe(node);
    expect(partValues(node, ['row'])).toBe(node.row);
  });

  it('reads an absent part as empty', () => {
    expect(partValues({}, ['a', 'constructor'])).toEqual({});
  });

  it.each([[['a']], [['a', 'b']]])('reads a `~` on the way to %j as empty', (base) => {
    expect(partValues({ a: null }, base)).toEqual({});
  });

  it('has no part where a value that is no map is in the way', () => {
    expect(partValues({ a: 5 }, ['a'])).toBeUndefined();
    expect(partValues({ a: [] }, ['a', 'b'])).toBeUndefined();
  });
});

describe('numeric entries', () => {
  it('takes a whole number inside the bounds for a count', () => {
    const bounds = { minimum: 2, maximum: 9 };
    expect(countEntry(' 2 ', bounds)).toBe(2);
    expect(countEntry('9', bounds)).toBe(9);
    for (const refused of ['', ' ', '1', '10', '2.5', 'abc', '4mm']) {
      expect(countEntry(refused, bounds), refused).toBeNull();
    }
  });

  const bounds = { minimum: 0, maximum: 1000 };
  /** The units most lengths take, and those of a letter spacing. */
  const LENGTH = ['pt', 'mm', 'cm', 'in', 'em', 'rem', '%'];
  const SPACING = ['pt', 'mm', 'cm', 'in', 'em', 'rem'];

  it('holds a value to every bound the catalog states', () => {
    expect(inBounds(0, bounds)).toBe(true);
    expect(inBounds(-1, bounds)).toBe(false);
    expect(inBounds(1001, bounds)).toBe(false);
    expect(inBounds(0, { exclusiveMinimum: 0 })).toBe(false);
    expect(inBounds(0.1, { exclusiveMinimum: 0 })).toBe(true);
    expect(inBounds(-5, {})).toBe(true);
  });

  it('authors a bare length as a number, a unit length as typed, and refuses one out of bounds', () => {
    expect(lengthEntry('  ', bounds, LENGTH)).toBeUndefined();
    expect(lengthEntry(' 12 ', bounds, LENGTH)).toBe(12);
    expect(lengthEntry('-0', bounds, LENGTH)).toBe(0);
    expect(lengthEntry('3mm', bounds, LENGTH)).toBe('3mm');
    expect(lengthEntry('-1', bounds, LENGTH)).toBeNull();
    expect(lengthEntry('40cm', bounds, LENGTH)).toBeNull();
    expect(lengthEntry('abc', bounds, LENGTH)).toBeNull();
    expect(lengthEntry('auto', bounds, LENGTH)).toBeNull();
  });

  it('takes a unit only where the key lists it, and a bare number everywhere', () => {
    expect(lengthEntry(' 50% ', bounds, LENGTH)).toBe('50%');
    expect(lengthEntry('50%', bounds, SPACING)).toBeNull();
    expect(lengthEntry('2rem', bounds, SPACING)).toBe('2rem');
    expect(lengthEntry('2em', bounds, ['pt'])).toBeNull();
    expect(lengthEntry('3mm', bounds, ['pt'])).toBeNull();
    expect(lengthEntry('3', bounds, [])).toBe(3);
  });

  it('holds a relative length to the lower bound by its sign alone, and to no upper bound', () => {
    expect(lengthEntry('-5%', bounds, LENGTH)).toBeNull();
    expect(lengthEntry('-2em', bounds, LENGTH)).toBeNull();
    expect(lengthEntry('0em', bounds, LENGTH)).toBe('0em');
    expect(lengthEntry('2000%', bounds, LENGTH)).toBe('2000%');
    expect(lengthEntry('0em', { exclusiveMinimum: 0 }, LENGTH)).toBeNull();
    expect(lengthEntry('-2em', { exclusiveMinimum: 0 }, LENGTH)).toBeNull();
    expect(lengthEntry('0.1em', { exclusiveMinimum: 0 }, LENGTH)).toBe('0.1em');
    expect(lengthEntry('0em', { minimum: 5 }, LENGTH)).toBeNull();
    expect(lengthEntry('1em', { minimum: 5 }, LENGTH)).toBe('1em');
    expect(lengthEntry('-5%', { minimum: -1000000 }, LENGTH)).toBe('-5%');
    expect(lengthEntry('-2000em', { minimum: -1000 }, LENGTH)).toBe('-2000em');
    expect(lengthEntry('-2em', {}, LENGTH)).toBe('-2em');
  });

  it('authors a finite number within bounds and refuses anything else', () => {
    expect(numberEntry('', bounds)).toBeUndefined();
    expect(numberEntry('1.5', bounds)).toBe(1.5);
    expect(numberEntry('abc', bounds)).toBeNull();
    expect(numberEntry('2000', bounds)).toBeNull();
  });

  it('removes the key for an empty text and keeps any other text as typed', () => {
    expect(textEntry('  ')).toBeUndefined();
    expect(textEntry(' +{count} more')).toBe(' +{count} more');
  });
});
