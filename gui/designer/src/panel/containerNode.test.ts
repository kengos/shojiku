// `readContainerNode` when the document read throws.

import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { readContainerNode } from './containerNode';

describe('readContainerNode', () => {
  it('returns null when the read throws', () => {
    const throwing: ReadFn = () => {
      throw new Error('alias bomb');
    };
    expect(readContainerNode(throwing, 'sections.body.items[0]')).toBeNull();
  });
});
