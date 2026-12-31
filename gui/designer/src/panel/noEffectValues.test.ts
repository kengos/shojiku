// The values with no field as the panel lists them (`noEffectValues.ts`): what each
// says and what removes it, and that a box that cannot be read has none. The rows are
// drawn in `SpacingSection.test.tsx` and `boxFields.test.tsx`.

import { describe, expect, it } from 'vitest';
import { boxTarget } from './boxTarget';
import { type NamedBoxKey, noEffectKeys, noEffectSides } from './noEffectValues';

const PATH = 'sections.body.items[0]';
const t = (key: string) => key;
const reads = (node: unknown) => (path: string) => (path === PATH ? node : undefined);
const BOX = boxTarget(PATH, 'text');

describe('the keys with no field', () => {
  it('are those the box holds, each with its value and the op that removes it', () => {
    const read = reads({ type: 'text', box: { w: 30, padding: { top: 1 } } });
    expect(noEffectKeys(t, read, BOX, ['w', 'h', 'padding'])).toEqual([
      {
        label: 'panel.box.w',
        said: '30',
        clear: { op: 'removeKey', path: PATH, keys: ['box', 'w'] },
      },
      {
        label: 'panel.edge.padding',
        said: null,
        clear: { op: 'removeKey', path: PATH, keys: ['box', 'padding'] },
      },
    ]);
  });

  it('are named as their fields are', () => {
    const box = { x: 1, y: 2, w: 3, h: 4, padding: 5, margin: 6, columnSpan: 7, rowSpan: 8 };
    const keys = Object.keys(box) as NamedBoxKey[];
    expect(noEffectKeys(t, reads({ box }), BOX, keys).map(({ label }) => label)).toEqual([
      'panel.box.x',
      'panel.box.y',
      'panel.box.w',
      'panel.box.h',
      'panel.edge.padding',
      'panel.edge.margin',
      'panel.layout.span.columns',
      'panel.layout.span.rows',
    ]);
  });

  it.each([
    ['an item that is not there', undefined],
    ['an item without a box', { type: 'text' }],
    ['a box that is no map', { type: 'text', box: 5 }],
  ])('are none for %s', (_, node) => {
    expect(noEffectKeys(t, reads(node), BOX, ['w'])).toEqual([]);
    expect(noEffectSides(t, reads(node), BOX, 'margin', ['top'])).toEqual([]);
  });
});
