import { describe, expect, it } from 'vitest';
import { enumValues } from './enumValues';

describe('enumValues', () => {
  it('lists the values of a shape written as one `enum` list', () => {
    expect(enumValues('AnchorEdge')).toEqual(['top', 'right', 'bottom', 'left', 'center']);
  });

  it('lists the values of a shape written as one `const` per value', () => {
    expect(enumValues('ImageFit')).toEqual(['contain', 'stretch', 'cover', 'none']);
  });

  it('lists the values of a shape that mixes the two, in the order written', () => {
    expect(enumValues('JustifyContent')).toEqual([
      'start',
      'center',
      'end',
      'space_between',
      'space_around',
      'space_evenly',
    ]);
  });

  it('lists only the named values of a shape that also takes a map', () => {
    expect(enumValues('PageSize')).toEqual([
      'A3',
      'A4',
      'A5',
      'B4',
      'B5',
      'Letter',
      'Legal',
      'Tabloid',
    ]);
  });

  it('lists nothing for a shape that names no values', () => {
    expect(enumValues('Length')).toEqual([]);
    expect(enumValues('Style')).toEqual([]);
  });

  it('lists nothing for a name the catalog does not have', () => {
    expect(enumValues('NoSuchShape')).toEqual([]);
    expect(enumValues('constructor')).toEqual([]);
  });
});
