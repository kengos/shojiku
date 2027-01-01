// Tests for textLookOps.ts — the opacity ingress rule, the percentage view of
// the 0..1 alpha, and the two decoration lines.

import { describe, expect, it } from 'vitest';
import {
  fractionFromPercent,
  opacityPercent,
  steppedOpacity,
  toggledDecoration,
} from './textLookOps';

describe('opacity', () => {
  it('shows the alpha as a percentage, or the raw text it cannot convert', () => {
    expect(opacityPercent('')).toBe('');
    expect(opacityPercent('0.5')).toBe('50');
    expect(opacityPercent('0.333')).toBe('33.3');
    expect(opacityPercent('1')).toBe('100');
    expect(opacityPercent('half')).toBe('half');
  });

  it('reads a percentage as the alpha, clamped, with or without the sign', () => {
    for (const [entry, alpha] of [
      ['40', 0.4],
      ['12.5%', 0.125],
      ['150', 1],
      ['-20', 0],
      ['', undefined],
    ] as const) {
      expect(fractionFromPercent(entry), entry).toBe(alpha);
    }
    for (const bad of ['abc', '1e1', 'NaN', 'Infinity', '-Infinity', '9'.repeat(17)]) {
      expect(fractionFromPercent(bad), bad).toBeNull();
    }
  });

  it('steps ten points, clamped, starting from fully opaque when unset', () => {
    expect(steppedOpacity('', -1)).toBe('90');
    expect(steppedOpacity('', 1)).toBeNull();
    expect(steppedOpacity('95', 1)).toBe('100');
    expect(steppedOpacity('5', -1)).toBe('0');
    expect(steppedOpacity('0', -1)).toBeNull();
    expect(steppedOpacity('half', 1)).toBeNull();
  });
});

describe('toggledDecoration', () => {
  it.each([
    ['none', 'underline', true, 'underline'],
    ['underline', 'line_through', true, 'underline line_through'],
    ['underline line_through', 'underline', true, 'line_through'],
    ['underline', 'underline', true, 'none'],
  ] as const)('flips one line of %s and keeps the other (%s)', (from, line, combined, to) => {
    expect(toggledDecoration(from, line, combined)).toBe(to);
  });

  it.each([
    ['underline', 'line_through', 'line_through'],
    ['line_through', 'underline', 'underline'],
    ['line_through', 'line_through', 'none'],
    ['underline line_through', 'underline', 'line_through'],
  ] as const)('has one line at a time where the engine takes one: %s, %s', (from, line, to) => {
    expect(toggledDecoration(from, line, false)).toBe(to);
  });
});
