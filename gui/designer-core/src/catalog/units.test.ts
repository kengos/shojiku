import { describe, expect, it } from 'vitest';
import { keyUnits, shapeUnits } from './units';

// Over the REAL committed catalog.
const ABSOLUTE = ['pt', 'mm', 'cm', 'in'];

describe('keyUnits', () => {
  it('gives the units of the length a key takes, whatever the key refers to', () => {
    const every = [...ABSOLUTE, 'em', 'rem', '%'];
    expect(keyUnits('CharGridSpec', 'cellSize')).toEqual(every);
    expect(keyUnits('Style', 'fontSize')).toEqual(every);
    expect(keyUnits('TextMark', 'padding')).toEqual(every);
    expect(keyUnits('Style', 'letterSpacing')).toEqual([...ABSOLUTE, 'em', 'rem']);
    expect(keyUnits('PageSize', 'w')).toEqual(ABSOLUTE);
  });

  it('is empty for a number with no unit, and for a key the catalog lacks', () => {
    expect(keyUnits('Item.table', 'cellPadding')).toEqual([]);
    expect(keyUnits('GridSpec', 'columns')).toEqual([]);
    expect(keyUnits('GridSpec', 'nope')).toEqual([]);
    expect(keyUnits('Nope', 'cellSize')).toEqual([]);
  });
});

describe('shapeUnits', () => {
  it('gives the units of a shape that is one value', () => {
    expect(shapeUnits('GridTrack')).toEqual([...ABSOLUTE, 'em', 'rem', '%']);
  });

  it('is empty for a shape with no unit, and for one the catalog lacks', () => {
    expect(shapeUnits('GridSpec')).toEqual([]);
    expect(shapeUnits('Nope')).toEqual([]);
  });
});
