// Tests for keyWords.ts: the words of one key of one shape.

import { describe, expect, it } from 'vitest';
import { emptyWord, noteOf } from './keyWords';

const t = (key: string) => key;

describe('emptyWord', () => {
  it('is 0 for the corners of a style, and nothing for any other key', () => {
    expect(emptyWord(t, 'Style', 'borderRadius')).toBe('0');
    expect(emptyWord(t, 'Style', 'letterSpacing')).toBeUndefined();
    expect(emptyWord(t, 'Item.rect', 'borderRadius')).toBeUndefined();
  });
});

describe('noteOf', () => {
  it('explains the last line of a list, and no other key', () => {
    expect(noteOf(t, 'Item.list', 'overflowText')).toBe('panel.overflowText.note');
    expect(noteOf(t, 'Item.list', 'text')).toBeUndefined();
    expect(noteOf(t, 'Item.text', 'overflowText')).toBeUndefined();
  });
});
