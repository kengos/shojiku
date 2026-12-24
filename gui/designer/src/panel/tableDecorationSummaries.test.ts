// `borderWidthRaw` when the document read throws.

import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { borderWidthRaw } from './tableDecorationSummaries';

describe('borderWidthRaw', () => {
  it('returns undefined when the read throws', () => {
    const throwing: ReadFn = () => {
      throw new Error('alias bomb');
    };
    expect(borderWidthRaw(throwing, 'sections.body.items[0]')).toBeUndefined();
  });
});
