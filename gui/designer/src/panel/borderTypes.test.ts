import { describe, expect, it } from 'vitest';
import { WIRE_ITEM_TYPES } from '../testkit/itemTypes';
import { hasBorderBox } from './borderTypes';

describe('hasBorderBox', () => {
  it('holds for every item type the engine draws a border box for', () => {
    expect(WIRE_ITEM_TYPES.filter(hasBorderBox)).toEqual([
      'text',
      'rect',
      'table',
      'page_number',
      'image',
      'container',
      'qr_code',
      'list',
    ]);
  });

  it('does not answer for a type the engine does not know', () => {
    expect(hasBorderBox('nope')).toBe(false);
    expect(hasBorderBox('constructor')).toBe(false);
  });
});
