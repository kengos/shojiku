import { describe, expect, it } from 'vitest';
import { BORDERABLE_TYPES } from './borderTypes';

describe('BORDERABLE_TYPES', () => {
  it('exposes every boxed item type the engine draws a border for', () => {
    for (const type of ['text', 'rect', 'container', 'table', 'image', 'qr_code']) {
      expect(BORDERABLE_TYPES.has(type)).toBe(true);
    }
    expect(BORDERABLE_TYPES.has('line')).toBe(false);
  });
});
