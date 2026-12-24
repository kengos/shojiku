import { describe, expect, it } from 'vitest';
import { record } from './record';

describe('record', () => {
  it('returns the same object for a map', () => {
    const map = { type: 'text' };
    expect(record(map)).toBe(map);
  });

  it('returns undefined for undefined', () => {
    expect(record(undefined)).toBeUndefined();
  });

  it('returns undefined for null', () => {
    expect(record(null)).toBeUndefined();
  });

  it('returns undefined for a string', () => {
    expect(record('text')).toBeUndefined();
  });

  it('returns undefined for a number', () => {
    expect(record(12)).toBeUndefined();
  });

  it('returns undefined for a boolean', () => {
    expect(record(true)).toBeUndefined();
  });

  it('returns undefined for an array', () => {
    expect(record([{ type: 'text' }])).toBeUndefined();
  });
});
