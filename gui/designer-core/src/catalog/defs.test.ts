import { describe, expect, it } from 'vitest';
import { itemTypes } from './defs';

describe('itemTypes', () => {
  it('lists the item types in the catalog Item.oneOf order', () => {
    expect(itemTypes()).toEqual([
      'text',
      'rect',
      'line',
      'table',
      'page_number',
      'image',
      'container',
      'repeat',
      'repeat_flow',
      'qr_code',
      'list',
      'page_break',
      'char_grid',
      'ellipse',
      'checkbox',
    ]);
  });
});
