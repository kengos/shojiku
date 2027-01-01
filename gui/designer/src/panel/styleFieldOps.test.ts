import { describe, expect, it } from 'vitest';
import { createStyleWithFieldsOps, updateStyleFieldsOps } from './styleFieldOps';
import { mostStyles } from './stylesModel';

describe('createStyleWithFieldsOps', () => {
  it('authors the entry, then an op for each key left at a value, in one batch', () => {
    const plan = createStyleWithFieldsOps(
      'framed',
      {
        fontSize: 18,
        fontWeight: 'bold',
        // Set and removed again.
        lineHeight: undefined,
        borderWidth: { top: 1 },
      },
      ['heading'],
    );
    expect(plan).toEqual({
      ok: true,
      ops: [
        { op: 'putValue', keys: ['styles', 'framed'], value: {} },
        { op: 'setScalar', keys: ['styles', 'framed', 'fontSize'], value: 18 },
        { op: 'setScalar', keys: ['styles', 'framed', 'fontWeight'], value: 'bold' },
        { op: 'putValue', keys: ['styles', 'framed', 'borderWidth'], value: { top: 1 } },
      ],
    });
  });

  it('authors just the empty map when no key is set', () => {
    expect(createStyleWithFieldsOps('bare', {}, [])).toEqual({
      ok: true,
      ops: [{ op: 'putValue', keys: ['styles', 'bare'], value: {} }],
    });
  });

  it('refuses an empty, duplicate, or over-cap name', () => {
    expect(createStyleWithFieldsOps('', {}, [])).toEqual({ ok: false, reason: 'empty_name' });
    expect(createStyleWithFieldsOps('heading', {}, ['heading'])).toEqual({
      ok: false,
      reason: 'duplicate_name',
    });
    const full = Array.from({ length: mostStyles() }, (_, i) => `s${i}`);
    expect(createStyleWithFieldsOps('one-more', {}, full)).toEqual({
      ok: false,
      reason: 'too_many_styles',
    });
  });
});

describe('updateStyleFieldsOps', () => {
  it('writes a key only when its value moved from the saved one', () => {
    const plan = updateStyleFieldsOps(
      's',
      // Re-picked as saved, cleared over `~`, never set and cleared, changed,
      // removed, and a map value.
      {
        lineBreak: 'strict',
        hangingPunctuation: undefined,
        letterSpacing: undefined,
        opacity: 0.5,
        overflow: undefined,
        borderWidth: { top: 1 },
      },
      { lineBreak: 'strict', hangingPunctuation: null, opacity: 1, overflow: 'hidden' },
    );
    expect(plan).toEqual({
      ok: true,
      ops: [
        { op: 'setScalar', keys: ['styles', 's', 'opacity'], value: 0.5 },
        { op: 'removeKey', keys: ['styles', 's', 'overflow'] },
        { op: 'putValue', keys: ['styles', 's', 'borderWidth'], value: { top: 1 } },
      ],
    });
  });

  it('never references a key the form did not edit, so it survives byte-intact', () => {
    const plan = updateStyleFieldsOps(
      'framed',
      { fontSize: 10 },
      { borderColor: { top: '#ff0000' }, color: '#333333' },
    );
    expect(plan).toEqual({
      ok: true,
      ops: [{ op: 'setScalar', keys: ['styles', 'framed', 'fontSize'], value: 10 }],
    });
  });

  it('yields an empty, inert batch when nothing changed', () => {
    expect(updateStyleFieldsOps('h', {}, { fontSize: 12 })).toEqual({ ok: true, ops: [] });
  });
});
