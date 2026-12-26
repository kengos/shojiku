// Tests for data/scratch.ts: the text a batch leaves, and each reason for none.
import { describe, expect, it } from 'vitest';
import { applyScratch } from './scratch';

describe('applyScratch', () => {
  it('answers null for text that does not parse or a batch the editor refuses', () => {
    expect(applyScratch(': [', [{ op: 'removeKey', keys: ['a'] }], 1_048_576)).toBeNull();
    expect(applyScratch('a: 1\n', [{ op: 'removeKey', keys: ['missing'] }], 1_048_576)).toBeNull();
    expect(applyScratch('a: 1\n', [], 1)).toBe('a: 1\n');
  });
});
