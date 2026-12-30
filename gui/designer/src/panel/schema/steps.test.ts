// How far one ▲▼ click moves a style key.

import { describe, expect, it } from 'vitest';
import { stepOf } from './steps';

describe('stepOf', () => {
  it('moves a ratio by a tenth, and spacing and a border by half a point', () => {
    expect(stepOf('Style', 'lineHeight')).toBe(0.1);
    expect(stepOf('Style', 'letterSpacing')).toBe(0.5);
    expect(stepOf('Style', 'borderWidth')).toBe(0.5);
    expect(stepOf('LineStyle', 'width')).toBe(0.5);
  });

  it('moves every other key by one, one the Designer does not know included', () => {
    expect(stepOf('Style', 'fontSize')).toBe(1);
    expect(stepOf('Style', 'borderRadius')).toBe(1);
    expect(stepOf('Style', 'textGlow')).toBe(1);
    expect(stepOf('Style', 'constructor')).toBe(1);
  });
});
