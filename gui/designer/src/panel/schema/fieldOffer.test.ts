// Tests for fieldOffer.ts: which keys of an object get a row, and which of the
// rows edit.

import type { CatalogField } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { type OfferInput, offeredFields } from './fieldOffer';

const field = (key: string, needs: readonly string[] = []): CatalogField => ({
  key,
  spec: { kind: 'text' },
  needs,
  required: false,
  initial: undefined,
  condition: undefined,
  inert: [],
  below: [],
});

/** The rows for `fields`, as `key` or `key (value only)`. */
function rows(input: Partial<OfferInput>): readonly string[] {
  const offered = offeredFields({
    fields: [field('shade'), field('glow', ['item.glow'])],
    own: {},
    capabilities: undefined,
    special: [],
    notOffered: [],
    ...input,
  });
  return offered.map(({ key, editable }) => (editable ? key : `${key} (value only)`));
}

describe('offeredFields', () => {
  it('offers every key the engine has, set or not, in the order given', () => {
    expect(rows({})).toEqual(['shade', 'glow']);
    expect(rows({ capabilities: ['item.glow'], own: { glow: 'soft' } })).toEqual(['shade', 'glow']);
  });

  it('shows a key the engine lacks only where the document has it', () => {
    expect(rows({ capabilities: [] })).toEqual(['shade']);
    expect(rows({ capabilities: [], own: { glow: 'soft' } })).toEqual([
      'shade',
      'glow (value only)',
    ]);
  });

  it('shows a key not offered here only where the document has it', () => {
    expect(rows({ notOffered: ['shade'] })).toEqual(['glow']);
    expect(rows({ notOffered: ['shade'], own: { shade: 'soft' } })).toEqual([
      'shade (value only)',
      'glow',
    ]);
    expect(rows({ notOffered: ['shade'], own: { shade: null } })).toEqual(['glow']);
  });

  it('leaves a key with an editor of its own out, set or not', () => {
    expect(rows({ special: ['shade'], own: { shade: 'soft' } })).toEqual(['glow']);
  });

  it('keeps a value it cannot read as a row', () => {
    expect(rows({ own: { shade: { deep: 1 } } })).toEqual(['shade', 'glow']);
  });
});
