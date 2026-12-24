import type { ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { isRecord, readRecord, record } from './record';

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

describe('isRecord', () => {
  it('is true for a map', () => {
    expect(isRecord({ type: 'text' })).toBe(true);
  });

  it('is false for undefined, null, a string, a number, a boolean and an array', () => {
    expect(isRecord(undefined)).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord('text')).toBe(false);
    expect(isRecord(12)).toBe(false);
    expect(isRecord(true)).toBe(false);
    expect(isRecord([{ type: 'text' }])).toBe(false);
  });
});

describe('readRecord', () => {
  const map = { type: 'text' };
  const values: Record<string, unknown> = {
    'sections.body': map,
    'sections.body.items': [{ type: 'text' }],
  };
  const read: ReadFn = (path) => values[path];

  it('returns the map the path holds', () => {
    expect(readRecord(read, 'sections.body')).toBe(map);
  });

  it('returns undefined for a path holding an array', () => {
    expect(readRecord(read, 'sections.body.items')).toBeUndefined();
  });

  it('returns undefined for a path holding nothing', () => {
    expect(readRecord(read, 'sections.header')).toBeUndefined();
  });

  it('returns undefined when the read throws', () => {
    const throwing: ReadFn = () => {
      throw new Error('alias bomb');
    };
    expect(readRecord(throwing, 'sections.body')).toBeUndefined();
  });

  it('reads the path given, once', () => {
    const paths: string[] = [];
    readRecord((path) => {
      paths.push(path);
      return undefined;
    }, 'styles');
    expect(paths).toEqual(['styles']);
  });
});
