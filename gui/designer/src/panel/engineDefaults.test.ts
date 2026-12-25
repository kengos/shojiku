import { describe, expect, it } from 'vitest';
import { buildStyleFloor, engineDefault, engineStyleDefaults } from './engineDefaults';

const DEFAULTS = {
  fontSize: '10',
  fontWeight: 'normal',
  fontStyle: 'normal',
  textAlign: 'left',
  lineHeight: '1.4',
  color: '#000000',
};

describe('engineDefault', () => {
  it('gives the value an unset key means at the document root', () => {
    expect(engineDefault('fontSize')).toBe('10');
    expect(engineDefault('borderStyle')).toBe('solid');
    expect(engineDefault('verticalAlign')).toBe('top');
  });

  it('gives an item type its own value where it has one', () => {
    expect(engineDefault('verticalAlign', 'table')).toBe('middle');
    expect(engineDefault('borderWidth', 'ellipse')).toBe('1');
    expect(engineDefault('borderWidth', 'checkbox')).toBe('1');
    expect(engineDefault('borderWidth', 'char_grid')).toBe('0.5');
    expect(engineDefault('fontSize', 'table')).toBe('10');
  });

  it('is empty where absence is the value, or the item works it out', () => {
    expect(engineDefault('backgroundColor')).toBe('');
    expect(engineDefault('fontFamily')).toBe('');
    expect(engineDefault('fontSize', 'char_grid')).toBe('');
  });

  it('is empty for a key the engine does not take', () => {
    expect(engineDefault('nope')).toBe('');
    expect(engineDefault('constructor', 'table')).toBe('');
  });
});

describe('engineStyleDefaults', () => {
  it('has every inherited style field but the host-derived fontFamily', () => {
    expect(engineStyleDefaults()).toEqual(DEFAULTS);
  });
});

describe('buildStyleFloor', () => {
  it('returns the catalog’s defaults when no default family is given', () => {
    expect(buildStyleFloor()).toEqual(DEFAULTS);
    expect(buildStyleFloor(undefined)).toEqual(DEFAULTS);
  });

  it('treats an empty family as absent (a floor entry is always a real value)', () => {
    expect(buildStyleFloor('')).toEqual(DEFAULTS);
    expect('fontFamily' in buildStyleFloor('')).toBe(false);
  });

  it('adds the host default face as the fontFamily floor', () => {
    const floor = buildStyleFloor('biz-udp-gothic');
    expect(floor.fontFamily).toBe('biz-udp-gothic');
    // The catalog's defaults are still present.
    expect(floor.fontSize).toBe('10');
  });
});
