// The value one place gives a key: its own style, then its named styles, the
// last of them first.

import { describe, expect, it } from 'vitest';
import { levelValue, namedValue, ownValue, styledNode } from './styledNode';

const NODE = { style: { fontSize: 9 }, styleNames: ['a', 'b', 'gone', 7] };

describe('styledNode', () => {
  it('keeps the style and the named styles of a map, and has neither without one', () => {
    expect(styledNode({ ...NODE, type: 'text' })).toEqual(NODE);
    expect(styledNode(undefined)).toEqual({ style: undefined, styleNames: undefined });
  });
});

describe('namedValue', () => {
  const from = (a: unknown, b: unknown) =>
    namedValue(NODE, { a: { color: a }, b: { color: b } }, 'color');

  it('takes the later name, and the earlier one where that sets nothing', () => {
    expect(from('red', 'blue')).toEqual({ raw: 'blue', styleName: 'b' });
    for (const empty of [undefined, null]) {
      expect(from('red', empty)).toEqual({ raw: 'red', styleName: 'a' });
    }
  });

  it('takes 0, off, an empty text and a map as values', () => {
    for (const value of [0, false, '', { bottom: 1 }]) {
      expect(from('red', value)).toEqual({ raw: value, styleName: 'b' });
    }
  });

  it('finds nothing in a registry or a list that is no such thing', () => {
    expect(namedValue(NODE, { a: 1, b: 'x' }, 'color')).toBeNull();
    expect(namedValue({ style: {}, styleNames: 'a' }, { a: { color: 'red' } }, 'color')).toBeNull();
    expect(namedValue({ style: {}, styleNames: ['toString'] }, {}, 'length')).toBeNull();
    expect(namedValue({ style: {}, styleNames: ['__proto__'] }, {}, 'toString')).toBeNull();
    const odd = { 7: { color: 'red' }, undefined: { color: 'red' } };
    expect(namedValue(NODE, odd, 'color')).toBeNull();
  });
});

describe('levelValue', () => {
  const registry = { a: { fontSize: 12, color: 'red' } };

  it('takes the own value first, then the named one', () => {
    expect(levelValue(NODE, registry, 'fontSize')).toEqual({ raw: 9, styleName: '' });
    expect(levelValue(NODE, registry, 'color')).toEqual({ raw: 'red', styleName: 'a' });
    expect(levelValue(NODE, registry, 'opacity')).toBeNull();
  });

  it('goes by an own key that sets nothing', () => {
    const node = { style: { color: null }, styleNames: ['a'] };
    expect(ownValue(node, 'color')).toBeUndefined();
    expect(levelValue(node, registry, 'color')).toEqual({ raw: 'red', styleName: 'a' });
  });
});
