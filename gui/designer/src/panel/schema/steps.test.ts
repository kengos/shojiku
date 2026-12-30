// How far one ▲▼ click moves a style key.

import { describe, expect, it } from 'vitest';
import { stepOf } from './steps';

describe('stepOf', () => {
  it('moves a ratio by a tenth, and spacing and a border by half a point', () => {
    expect(stepOf('lineHeight')).toBe(0.1);
    expect(stepOf('letterSpacing')).toBe(0.5);
    expect(stepOf('borderWidth')).toBe(0.5);
  });

  it('moves every other key by one, one the Designer does not know included', () => {
    expect(stepOf('fontSize')).toBe(1);
    expect(stepOf('borderRadius')).toBe(1);
    expect(stepOf('textGlow')).toBe(1);
    expect(stepOf('constructor')).toBe(1);
  });
});
