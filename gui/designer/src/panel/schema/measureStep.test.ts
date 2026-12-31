// The value one ▲▼ click reaches from the text a catalog-driven length or number
// shows: the digits and the unit it keeps, and where it stops.

import { describe, expect, it } from 'vitest';
import { measureStep, steppedMeasure } from './measureStep';

describe('steppedMeasure', () => {
  const bounds = { minimum: 0, maximum: 1000 };

  it('keeps every decimal of a bare number and of a pt length', () => {
    expect(steppedMeasure('12', 1, bounds, 1)).toBe(13);
    expect(steppedMeasure('2.25', 1, bounds, 1)).toBe(3.25);
    expect(steppedMeasure('2.25pt', 1, bounds, 1)).toBe('3.25pt');
    expect(steppedMeasure(' 2.25pt ', 1, bounds, 1)).toBe('3.25pt');
    expect(steppedMeasure(' 4.0625 ', -1, bounds, 1)).toBe(3.0625);
    expect(steppedMeasure('4.0625', 1, bounds, 0.5)).toBe(4.5625);
    // Without the noise of a binary fraction (1.0999999999999999).
    expect(steppedMeasure('1.2', -1, bounds, 0.1)).toBe(1.1);
  });

  it('moves another unit by points, at the decimals of the unit', () => {
    expect(steppedMeasure('4mm', 1, bounds, 1)).toBe('4.4mm');
    expect(steppedMeasure('4.25mm', 1, bounds, 1)).toBe('4.6mm');
    expect(steppedMeasure('2mm', -1, bounds, 1)).toBe('1.6mm');
    expect(steppedMeasure('4.25mm', 1, bounds, 0.5)).toBe('4.4mm');
  });

  it('gives nothing past a bound', () => {
    expect(steppedMeasure('0.5', -1, bounds, 1)).toBeNull();
    expect(steppedMeasure('0.5', -1, bounds, 0.5)).toBe(0);
    expect(steppedMeasure('0', -1, bounds, 1)).toBeNull();
    expect(steppedMeasure('1000', 1, bounds, 1)).toBeNull();
    expect(steppedMeasure('999.5pt', 1, bounds, 1)).toBeNull();
  });

  it('holds the value it writes to the bounds, after rounding', () => {
    // 999.996pt before the rounding, 1000.06pt as written.
    expect(steppedMeasure('352.6mm', 1, bounds, 1)).toBeNull();
    // A hair under 0 before the rounding.
    expect(steppedMeasure('0.34mm', -1, bounds, 1)).toBe('0mm');
    expect(steppedMeasure('1.0000001', -1, { exclusiveMinimum: 0 }, 1)).toBeNull();
  });

  it('writes plain digits from just above a whole step', () => {
    expect(steppedMeasure('1.0000001', -1, { minimum: 0 }, 1)).toBe(0);
    expect(steppedMeasure('1.0000001pt', -1, { minimum: 0 }, 1)).toBe('0pt');
  });

  it('gives nothing over a text it cannot step, or a number the step cannot move', () => {
    expect(steppedMeasure('', 1, bounds, 1)).toBeNull();
    expect(steppedMeasure('50%', 1, bounds, 1)).toBeNull();
    expect(steppedMeasure('100000000000000000', 1, {}, 1)).toBeNull();
    expect(steppedMeasure('100000000000000000pt', 1, {}, 1)).toBeNull();
  });
});

describe('where a step starts over an empty field', () => {
  const size = (initial: unknown) =>
    ({ key: 'fontSize', initial, spec: { kind: 'length', bounds: {}, units: [] } }) as never;

  it('is the initial value, or 0 where the catalog is silent', () => {
    expect(measureStep({ shape: 'Style' }, size(10), '', undefined, 1)).toBe('11');
    expect(measureStep({ shape: 'Style' }, size(undefined), '', undefined, 1)).toBe('1');
  });

  it('is nowhere where the catalog says that there is no initial value, until one is shown', () => {
    expect(measureStep({ shape: 'Style' }, size(null), '', undefined, 1)).toBeNull();
    expect(measureStep({ shape: 'Style' }, size(null), '', '18', 1)).toBe('19');
    expect(measureStep({ shape: 'Style' }, size(null), '9', undefined, 1)).toBe('10');
  });
});
