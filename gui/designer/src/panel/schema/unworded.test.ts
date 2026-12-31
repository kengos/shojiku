import type { CatalogField, FieldSpec } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { hasWordIn, unwordedKeys } from './unworded';

function field(key: string, spec: FieldSpec): CatalogField {
  return {
    key,
    spec,
    needs: [],
    condition: undefined,
    inert: [],
    below: [],
    required: false,
    initial: undefined,
  };
}

const WORDS = new Set(['lineBreak', 'lineBreak.strict', 'bindings', 'scope', 'borderStyle']);
const hasWord = (key: string, value: string | null) =>
  WORDS.has(value === null ? key : `${key}.${value}`);

const LINE_BREAK = field('lineBreak', { kind: 'enum', values: ['strict', 'extra'] });
const TEXT_GLOW = field('textGlow', { kind: 'length', bounds: {}, units: ['pt'] });

describe('unwordedKeys', () => {
  it('lists a key without a label, and a choice without a word', () => {
    expect(unwordedKeys([TEXT_GLOW, LINE_BREAK], hasWord)).toEqual([
      { key: 'textGlow', value: null },
      { key: 'lineBreak', value: 'extra' },
    ]);
  });

  it('lists nothing where every word is there', () => {
    const strict = field('lineBreak', { kind: 'enum', values: ['strict'] });
    expect(unwordedKeys([strict], hasWord)).toEqual([]);
  });

  it('lists a missing word once', () => {
    const inset = field('glowInset', { kind: 'boolean' });
    const fields = [TEXT_GLOW, inset, LINE_BREAK, LINE_BREAK, TEXT_GLOW];
    expect(unwordedKeys(fields, hasWord)).toEqual([
      { key: 'textGlow', value: null },
      { key: 'glowInset', value: null },
      { key: 'lineBreak', value: 'extra' },
    ]);
  });

  it('looks into the one-value form of a per-side key, and into the entries of a map', () => {
    const scope: FieldSpec = { kind: 'enum', values: ['element'] };
    const style = field('borderStyle', {
      kind: 'sides',
      scalar: { kind: 'enum', values: ['wavy'] },
    });
    const bindings = field('bindings', { kind: 'map', entry: [field('scope', scope), TEXT_GLOW] });
    expect(unwordedKeys([style, bindings], hasWord)).toEqual([
      { key: 'borderStyle', value: 'wavy' },
      { key: 'scope', value: 'element' },
      { key: 'textGlow', value: null },
    ]);
  });
});

describe('hasWordIn', () => {
  const has = hasWordIn(
    {
      'panel.field.lineBreak': 'Line-break rules',
      'style.value.lineBreak.normal': 'normal',
    },
    'Style',
  );

  it('has a label where the table has its string', () => {
    expect([has('lineBreak', null), has('textGlow', null)]).toEqual([true, false]);
  });

  it('has a word for a choice only where the table has the string it names', () => {
    // A word that reads as the spelling is a word; `strict` names a string the
    // table lacks, and `extra` names none.
    expect(['normal', 'strict', 'extra'].map((value) => has('lineBreak', value))).toEqual([
      true,
      false,
      false,
    ]);
  });
});
