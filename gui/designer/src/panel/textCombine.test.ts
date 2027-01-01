// The `textCombineUpright` tokens: which of them an engine takes, what a value reads
// as (its map form included, hostile shapes degrading rather than throwing), and what
// a token writes.

import { Editor, type SnippetValue } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { combineOptions, combineToken, combineWire, UNREADABLE_COMBINE } from './textCombine';

describe('the tokens an engine takes', () => {
  it('are all of them, `all` behind its own key', () => {
    expect(combineOptions(undefined)).toEqual(['none', 'digits2', 'digits3', 'digits4', 'all']);
    expect(combineOptions(['style.textCombineUpright.all'])).toContain('all');
    expect(combineOptions(['style.textCombineUpright'])).toEqual([
      'none',
      'digits2',
      'digits3',
      'digits4',
    ]);
  });
});

describe('the textCombineUpright token codec', () => {
  it('reads the keywords and the digits map', () => {
    expect(combineToken('none')).toBe('none');
    expect(combineToken('all')).toBe('all');
    expect(combineToken({ digits: 2 })).toBe('digits2');
    expect(combineToken({ digits: 4 })).toBe('digits4');
  });

  it('keeps an integer outside the range as its own token', () => {
    expect(combineToken({ digits: 9 })).toBe('digits9');
  });

  it('reads an absent value as unset', () => {
    expect(combineToken(undefined)).toBe('');
    expect(combineToken(null)).toBe('');
  });

  it('reads a present shape the engine cannot parse as unreadable, never as unset or a throw', () => {
    for (const hostile of [
      3,
      true,
      [],
      [2],
      {},
      { digits: '2' },
      { digits: 2.5 },
      { digits: 2, extra: 1 },
      { other: 2 },
      JSON.parse('{"__proto__": {"digits": 2}}'),
    ]) {
      expect(combineToken(hostile)).toBe(UNREADABLE_COMBINE);
    }
  });
});

describe('what a token spells on the wire', () => {
  it.each([
    ['digits2', { digits: 2 }],
    ['digits12', { digits: 12 }],
    ['digits-1', { digits: -1 }],
    ['all', 'all'],
    ['digitsx', 'digitsx'],
    ['xdigits2', 'xdigits2'],
    ['digits2x', 'digits2x'],
    ['', null],
    ['invalid', null],
  ])('%j is %j', (token, wire) => {
    expect(combineWire(token)).toEqual(wire);
  });
});

describe('a digits map over a value that is there', () => {
  const write = (text: string, token: string) => {
    const editor = Editor.create(text);
    const value = combineWire(token) as SnippetValue;
    const op = { op: 'putValue', path: 't', keys: ['style', 'textCombineUpright'], value } as const;
    expect(editor.apply(op).ok).toBe(true);
    return editor.text();
  };

  it('keeps the comment of a null', () => {
    expect(write('t:\n  style:\n    textCombineUpright: ~ # c\n    color: red\n', 'digits3')).toBe(
      't:\n  style:\n    textCombineUpright:\n      # c\n      digits: 3\n    color: red\n',
    );
  });

  it('replaces an empty string', () => {
    expect(write('t:\n  style:\n    textCombineUpright: ""\n', 'digits2')).toBe(
      't:\n  style:\n    textCombineUpright:\n      digits: 2\n',
    );
  });
});
