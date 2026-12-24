// `cellUnder` for a box inside a repeat cell: the cell its path names, and no
// target when the read of the box throws.

import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import type { PlacedBox } from '../engine/types';
import { cellUnder } from './cellTarget';

const BOX = 'sections.body.items[0].cell.items[0]';
const RECT = { x: 0, y: 0, w: 100, h: 20 };
const BOXES: readonly PlacedBox[] = [{ path: BOX, border: RECT, content: RECT }];
const POINT = { x: 10, y: 10 };

describe('cellUnder', () => {
  it('returns the enclosing cell for a box whose path holds no map', () => {
    expect(cellUnder(() => undefined, BOXES, POINT)).toEqual({
      items: 'sections.body.items[0].cell.items',
      owner: 'sections.body.items[0]',
      depth: 6,
    });
  });

  it('returns null when the read of the box throws', () => {
    const throwing: ReadFn = () => {
      throw new Error('alias bomb');
    };
    expect(cellUnder(throwing, BOXES, POINT)).toBeNull();
  });
});
