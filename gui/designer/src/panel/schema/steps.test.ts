// How far one ▲▼ click moves a style key.

import { describe, expect, it } from 'vitest';
import { stepOf, stepsFromEmpty } from './steps';

describe('stepOf', () => {
  it('moves a ratio by a tenth, and spacing and a border by half a point', () => {
    expect(stepOf('Style', 'lineHeight')).toBe(0.1);
    expect(stepOf('Style', 'letterSpacing')).toBe(0.5);
    expect(stepOf('Style', 'borderWidth')).toBe(0.5);
    expect(stepOf('LineStyle', 'width')).toBe(0.5);
    expect(stepOf('Item.text', 'rubySize')).toBe(0.5);
    expect(stepOf('Item.char_grid', 'rubySize')).toBe(0.5);
  });

  it('moves the height of a band by four points', () => {
    expect(stepOf('Band', 'height')).toBe(4);
  });

  it('moves every other key by one, one the Designer does not know included', () => {
    expect(stepOf('Style', 'fontSize')).toBe(1);
    expect(stepOf('Style', 'borderRadius')).toBe(1);
    expect(stepOf('Style', 'textGlow')).toBe(1);
    expect(stepOf('Style', 'constructor')).toBe(1);
  });
});

describe('stepsFromEmpty', () => {
  it('is false for the two ruby sizes, whose unset size depends on the text or the cell', () => {
    expect(stepsFromEmpty('Item.text', 'rubySize')).toBe(false);
    expect(stepsFromEmpty('Item.char_grid', 'rubySize')).toBe(false);
  });

  it('is false for the height of a band, which has none while it is unset', () => {
    expect(stepsFromEmpty('Band', 'height')).toBe(false);
  });

  it('is true for every other key', () => {
    expect(stepsFromEmpty('Item.repeat_flow', 'gap')).toBe(true);
    expect(stepsFromEmpty('Item.rect', 'rubySize')).toBe(true);
  });
});
