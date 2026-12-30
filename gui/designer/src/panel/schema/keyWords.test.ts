// Tests for keyWords.ts: the words of one key of one shape.

import { describe, expect, it } from 'vitest';
import { emptyWord } from './keyWords';

const t = (key: string) => key;

describe('emptyWord', () => {
  it('is 0 for the corners of a style, and nothing for any other key', () => {
    expect(emptyWord(t, 'Style', 'borderRadius')).toBe('0');
    expect(emptyWord(t, 'Style', 'letterSpacing')).toBeUndefined();
    expect(emptyWord(t, 'Item.rect', 'borderRadius')).toBeUndefined();
  });
});
