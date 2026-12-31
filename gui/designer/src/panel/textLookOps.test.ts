// Tests for textLookOps.ts — the letter-spacing and opacity ingress rules, and
// the percentage view of the 0..1 alpha.

import { describe, expect, it } from 'vitest';
import {
  letterSpacingOp,
  letterSpacingStepOp,
  opacityOp,
  opacityPercent,
  opacityStepOp,
  steppedOpacity,
  toggledDecoration,
} from './textLookOps';

const P = 'sections.body.items[0]';
const KEYS = ['style', 'letterSpacing'];

describe('letterSpacingOp', () => {
  it('authors a signed number, and a unit length as typed', () => {
    expect(letterSpacingOp(P, '', '1.5')).toEqual({
      op: 'setScalar',
      path: P,
      keys: KEYS,
      value: 1.5,
    });
    expect(letterSpacingOp(P, '', '-0.5')).toEqual({
      op: 'setScalar',
      path: P,
      keys: KEYS,
      value: -0.5,
    });
    expect(letterSpacingOp(P, '', '-0')).toEqual({
      op: 'setScalar',
      path: P,
      keys: KEYS,
      value: 0,
    });
    for (const unit of ['0.1em', '1mm', '2pt', '0.5rem', '-1cm', '0.1in']) {
      expect(letterSpacingOp(P, '', unit)).toEqual({
        op: 'setScalar',
        path: P,
        keys: KEYS,
        value: unit,
      });
    }
  });

  it('clears an own value on empty, and authors nothing over none', () => {
    expect(letterSpacingOp(P, '2', ' ')).toEqual({ op: 'removeKey', path: P, keys: KEYS });
    expect(letterSpacingOp(P, '', '')).toBeNull();
  });

  it('refuses a percentage (a parse error), garbage, and past the engine bound', () => {
    for (const bad of ['10%', 'wide', '1e2', '1001', '-1001', '1'.repeat(17)]) {
      expect(letterSpacingOp(P, '', bad)).toBeNull();
    }
    expect(letterSpacingOp(P, '', '1000')).not.toBeNull();
  });
});

describe('opacity', () => {
  it('shows the alpha as a percentage, or the raw text it cannot convert', () => {
    expect(opacityPercent('')).toBe('');
    expect(opacityPercent('0.5')).toBe('50');
    expect(opacityPercent('0.333')).toBe('33.3');
    expect(opacityPercent('1')).toBe('100');
    expect(opacityPercent('half')).toBe('half');
  });

  it('authors the alpha from a percentage, clamped, with or without the sign', () => {
    const keys = ['style', 'opacity'];
    expect(opacityOp(P, '', '40')).toEqual({ op: 'setScalar', path: P, keys, value: 0.4 });
    expect(opacityOp(P, '', '12.5%')).toEqual({ op: 'setScalar', path: P, keys, value: 0.125 });
    expect(opacityOp(P, '', '150')).toEqual({ op: 'setScalar', path: P, keys, value: 1 });
    expect(opacityOp(P, '', '-20')).toEqual({ op: 'setScalar', path: P, keys, value: 0 });
    expect(opacityOp(P, '0.4', '')).toEqual({ op: 'removeKey', path: P, keys });
  });

  it('authors nothing unchanged, empty over unset, or not a number', () => {
    expect(opacityOp(P, '0.4', '40')).toBeNull();
    expect(opacityOp(P, '', '')).toBeNull();
    for (const bad of ['abc', '1e1', '%', 'NaN', 'Infinity', '-Infinity', '9'.repeat(17)]) {
      expect(opacityOp(P, '', bad)).toBeNull();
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

describe('the ▲▼ ops', () => {
  it('steps letter spacing by half a point from 0, keeping a unit, and not a relative one', () => {
    expect(letterSpacingStepOp(P, '', '', 1)).toEqual({
      op: 'setScalar',
      path: P,
      keys: KEYS,
      value: 0.5,
    });
    expect(letterSpacingStepOp(P, '1', '1', -1)).toEqual({
      op: 'setScalar',
      path: P,
      keys: KEYS,
      value: 0.5,
    });
    expect(letterSpacingStepOp(P, '0.1em', '0.1em', 1)).toBeNull();
  });

  it('steps opacity through the same commit rules, and not past a bound', () => {
    expect(opacityStepOp(P, '0.5', '50', -1)).toEqual({
      op: 'setScalar',
      path: P,
      keys: ['style', 'opacity'],
      value: 0.4,
    });
    expect(opacityStepOp(P, '', '', 1)).toBeNull();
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
