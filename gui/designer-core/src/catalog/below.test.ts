// Where the engine looks a style key up next on each surface, from the catalog.

import { describe, expect, it } from 'vitest';
import { styleKeyBelow } from './below';
import type { StyleSurface } from './styleSurface';
import { surfaceFields } from './surface';

const COLUMN = { kind: 'columnStyle', content: 'text' } as const;
const RULE = { kind: 'tableStyle', place: 'rule' } as const;

describe('styleKeyBelow', () => {
  it('answers the parts a key reaches, each with the places it is looked up in, nearest first', () => {
    expect(styleKeyBelow(COLUMN, 'textAlign')).toEqual([
      { part: 'body', layers: ['row', 'table', 'outer', 'defaults'] },
      { part: 'label', layers: ['header', 'table', 'outer', 'defaults'] },
    ]);
  });

  it('answers the capabilities a place needs', () => {
    expect(styleKeyBelow(RULE, 'verticalAlign')).toEqual([
      {
        part: 'body',
        layers: ['row', 'table'],
        needs: {
          row: ['table.style.verticalAlign'],
          table: ['table.style.verticalAlign'],
        },
      },
    ]);
  });

  it.each([
    ['a key of the box alone', { kind: 'itemStyle', type: 'text' }, 'backgroundColor'],
    ['a key char_grid reads for itself', { kind: 'itemStyle', type: 'char_grid' }, 'fontSize'],
    ['a key the surface does not take', { kind: 'columnStyle', content: 'cell' }, 'opacity'],
    ['a named style', { kind: 'style' }, 'fontSize'],
    ['an item type nothing knows', { kind: 'itemStyle', type: 'nope' }, 'fontSize'],
    ['a name only an object prototype has', RULE, 'constructor'],
  ] as const)('answers nothing for %s', (_, surface: StyleSurface, key) => {
    expect(styleKeyBelow(surface, key)).toEqual([]);
  });

  it('is what the fields of a surface carry', () => {
    const fields = surfaceFields(RULE, new Set<string>());
    expect(fields.find(({ key }) => key === 'opacity')?.below).toEqual([
      { part: 'own', layers: ['row'] },
    ]);
  });
});
