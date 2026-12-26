// Tests for data/scratch.ts: the text a batch leaves, and each reason for none.
import { MAX_TEMPLATE_BYTES } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { applyScratch } from './scratch';

describe('applyScratch', () => {
  const CAP = 1_048_576;
  const tooLarge = { ok: false, reason: 'too_large' };

  it('refuses text that does not parse or a batch the editor refuses', () => {
    expect(applyScratch(': [', [{ op: 'removeKey', keys: ['a'] }], CAP)).toEqual(tooLarge);
    expect(applyScratch('a: 1\n', [{ op: 'removeKey', keys: ['b'] }], CAP)).toEqual(tooLarge);
  });

  it('names a YAML alias as the cause', () => {
    const rename = { op: 'renameKey', keys: ['b', 'c'], to: 'd' } as const;
    expect(applyScratch('a: &x { c: 1 }\nb: *x\n', [rename], CAP)).toEqual({
      ok: false,
      reason: 'aliased',
    });
  });

  it('holds the text to the cap, with no op to apply too', () => {
    const rename = { op: 'renameKey', keys: ['a'], to: 'bb' } as const;
    expect(applyScratch('a: 1\n', [], 5)).toEqual({ ok: true, text: 'a: 1\n' });
    expect(applyScratch('a: 1\n', [], 4)).toEqual(tooLarge);
    expect(applyScratch('a: 1\n', [rename], 6)).toEqual({ ok: true, text: 'bb: 1\n' });
    expect(applyScratch('a: 1\n', [rename], 5)).toEqual(tooLarge);
    // A cap the session raised holds for the trial too.
    const long = `# ${'x'.repeat(MAX_TEMPLATE_BYTES)}\n`;
    expect(applyScratch(`${long}a: 1\n`, [rename], 2 * MAX_TEMPLATE_BYTES)).toEqual({
      ok: true,
      text: `${long}bb: 1\n`,
    });
  });

  it('answers the text as it is when there is no op, even one that does not parse', () => {
    expect(applyScratch(': [', [], CAP)).toEqual({ ok: true, text: ': [' });
  });
});
