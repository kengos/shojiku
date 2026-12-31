// What an item renders a key with once its own value is gone, over real cascade
// contexts: the value, and the place in the document that made it.

import { describe, expect, it } from 'vitest';
import { EMPTY_CASCADE } from '../testkit/cascade';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { type ValueInEffect, valueInEffect, withInitial } from './valueInEffect';

/** The layers of a text in something with `outer`, in a document with `defaults`. */
const layers = (outer: object, defaults: object = {}): Partial<CascadeContext> => ({
  layers: {
    outer: [{ style: outer, styleNames: undefined }],
    defaults: [{ style: defaults, styleNames: undefined }],
  },
});

describe('valueInEffect', () => {
  const cases: readonly [string, Partial<CascadeContext>, string, string, ValueInEffect][] = [
    [
      'a named style',
      {
        own: { style: undefined, styleNames: ['見出し'] },
        registry: { 見出し: { fontWeight: 'bold' } },
      },
      'fontWeight',
      'normal',
      { value: 'bold', source: { kind: 'style', name: '見出し' } },
    ],
    [
      'a container',
      layers({ fontSize: 12 }),
      'fontSize',
      '10',
      { value: '12', source: { kind: 'container' } },
    ],
    [
      'the document defaults',
      layers({}, { lineHeight: 1.6 }),
      'lineHeight',
      '1.4',
      { value: '1.6', source: { kind: 'document' } },
    ],
    ['the engine', { floor: { fontSize: '10' } }, 'fontSize', '10', { value: '10', source: null }],
    [
      'the initial value of a key that does not inherit',
      layers({ verticalAlign: 'bottom' }),
      'verticalAlign',
      'top',
      { value: 'top', source: null },
    ],
    [
      'the named style under a value of the item',
      {
        own: { style: { fontSize: 9 }, styleNames: ['見出し'] },
        registry: { 見出し: { fontSize: 12 } },
      },
      'fontSize',
      '10',
      { value: '12', source: { kind: 'style', name: '見出し' } },
    ],
    [
      'the font the engine starts at, which the schema does not state',
      { floor: { fontFamily: 'biz-udp-gothic' } },
      'fontFamily',
      '',
      { value: 'biz-udp-gothic', source: null },
    ],
    [
      'a relative length, as it is written',
      layers({ fontSize: '2em' }),
      'fontSize',
      '10',
      { value: '2em', source: { kind: 'container' } },
    ],
    ['nothing', {}, 'borderRadius', '', { value: '', source: null }],
  ];

  it.each(cases)('is the value of %s', (_, context, key, initial, expected) => {
    expect(valueInEffect(effectiveValueIn({ ...EMPTY_CASCADE, ...context }, key), initial)).toEqual(
      expected,
    );
  });
});

describe('withInitial', () => {
  it('keeps a value by side of the place’s own, over one of a named style', () => {
    const ctx: CascadeContext = {
      ...EMPTY_CASCADE,
      own: { style: { borderWidth: { top: 3 } }, styleNames: ['s'] },
      registry: { s: { borderWidth: 5 } },
    };
    expect(withInitial(effectiveValueIn(ctx, 'borderWidth'), '0')).toMatchObject({
      value: '',
      origin: 'own',
      bySide: true,
    });
  });
});
