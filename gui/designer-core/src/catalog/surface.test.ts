import { describe, expect, it } from 'vitest';
import { styleKeys } from './style';
import { surfaceFields, surfaceKeys } from './surface';

// Over the REAL committed catalog. The lists below hold the keys the engine has
// had so far: one it drops, renames or moves to another surface fails here, and
// one it adds does not.
const COMPOSITES: ReadonlySet<string> = new Set(['TextDecoration', 'TextCombineUpright']);

/** The kind of each `Style` key. */
const KINDS = {
  backgroundColor: 'color',
  borderColor: 'sides',
  borderRadius: 'length',
  borderStyle: 'sides',
  borderWidth: 'sides',
  color: 'color',
  fontFamily: 'text',
  fontSize: 'length',
  fontStyle: 'enum',
  fontWeight: 'enum',
  hangingPunctuation: 'enum',
  letterSpacing: 'length',
  lineBreak: 'enum',
  lineHeight: 'number',
  opacity: 'percent',
  overflow: 'enum',
  textAlign: 'enum',
  textCombineUpright: 'composite',
  textDecoration: 'composite',
  textOrientation: 'enum',
  textOverflow: 'enum',
  textSpacingTrim: 'enum',
  verticalAlign: 'enum',
  writingMode: 'enum',
} as const;

/** `keys` without the ones added after `KINDS` was written. */
function known(keys: readonly string[]): readonly string[] {
  return keys.filter((key) => Object.hasOwn(KINDS, key));
}

describe('surfaceKeys', () => {
  it('lists every Style key for a named style', () => {
    expect(surfaceKeys({ kind: 'style' })).toEqual(styleKeys());
    expect(known(surfaceKeys({ kind: 'style' }))).toEqual(Object.keys(KINDS));
  });

  it('lists the Style keys defaults.style takes', () => {
    expect(known(surfaceKeys({ kind: 'defaultsStyle' }))).toEqual([
      'fontSize',
      'fontFamily',
      'lineHeight',
      'color',
      'textAlign',
      'lineBreak',
      'textSpacingTrim',
      'hangingPunctuation',
      'fontWeight',
      'fontStyle',
      'letterSpacing',
      'writingMode',
      'textOrientation',
      'textCombineUpright',
    ]);
  });

  it('lists an item type own keys without the structural ones', () => {
    const list = surfaceKeys({ kind: 'item', type: 'list' });
    expect(list).toEqual(expect.arrayContaining(['bindings', 'overflowText', 'text']));
    const structural = ['type', 'id', 'box', 'style', 'styleNames', 'visible', 'data'];
    expect(list.filter((key) => structural.includes(key))).toEqual([]);
    expect(surfaceKeys({ kind: 'item', type: 'nope' })).toEqual([]);
  });
});

describe('the style keys an item type takes', () => {
  const fields = (type: string) => surfaceFields({ kind: 'itemStyle', type }, COMPOSITES);
  const field = (type: string, key: string) => fields(type).find((one) => one.key === key);

  it('lists them in the order the item type states them', () => {
    const ellipse = ['backgroundColor', 'borderWidth', 'borderColor', 'opacity'];
    const keys = surfaceKeys({ kind: 'itemStyle', type: 'ellipse' });
    expect(known(keys)).toEqual(ellipse);
    expect(fields('ellipse').map(({ key }) => key)).toEqual(keys);
  });

  it.each(['line', 'page_break', 'nope', 'constructor'])('lists none for %s', (type) => {
    expect(surfaceKeys({ kind: 'itemStyle', type })).toEqual([]);
    expect(fields(type)).toEqual([]);
  });

  it('carries what the catalog says of the key', () => {
    expect(field('image', 'opacity')).toEqual({
      key: 'opacity',
      spec: { kind: 'percent' },
      // The key's own: what the item type needs on top is `surfaceNeeds`'s.
      capability: 'style.opacity',
      required: false,
      initial: 1,
    });
  });

  it.each([
    ['a table’s border', 'table', 'borderWidth', 0.5],
    ['a table’s alignment', 'table', 'verticalAlign', 'middle'],
    ['an ellipse’s outline', 'ellipse', 'borderWidth', 1],
    ['a key the item starts where every item does', 'table', 'fontSize', 10],
    ['a rectangle’s border', 'rect', 'borderWidth', 0],
    ['a char_grid’s size, which it takes from its cells', 'char_grid', 'fontSize', undefined],
    ['a key with no value of its own', 'text', 'backgroundColor', undefined],
  ])('starts %s where the engine does', (_, type, key, initial) => {
    expect(field(type, key)).toHaveProperty('initial', initial);
  });
});

describe('surfaceFields', () => {
  it('reads every Style key to a kind a control edits', () => {
    const kinds = Object.fromEntries(
      surfaceFields({ kind: 'style' }, COMPOSITES).map((field) => [field.key, field.spec.kind]),
    );
    expect(kinds).toEqual(expect.objectContaining(KINDS));
  });

  it('carries the capability, requiredness and initial value of each key', () => {
    const style = surfaceFields({ kind: 'defaultsStyle' }, COMPOSITES);
    expect(style.map(({ key }) => key)).toEqual(surfaceKeys({ kind: 'defaultsStyle' }));
    expect(style.find((field) => field.key === 'lineBreak')).toEqual({
      key: 'lineBreak',
      spec: {
        kind: 'enum',
        choice: 'LineBreak',
        values: expect.arrayContaining(['normal', 'strict', 'loose', 'anywhere']),
      },
      capability: 'style.lineBreak',
      required: false,
      initial: 'normal',
    });
    expect(style.find((field) => field.key === 'fontSize')?.capability).toBeUndefined();

    const list = surfaceFields({ kind: 'item', type: 'list' }, COMPOSITES);
    const bindings = list.find((field) => field.key === 'bindings');
    expect(bindings?.capability).toBe('binding.declarations');
    expect(bindings?.spec.kind).toBe('map');
    expect(list.find((field) => field.key === 'overflowText')).toEqual({
      key: 'overflowText',
      spec: { kind: 'text' },
      capability: undefined,
      required: false,
      initial: '+{count}',
    });
    expect(surfaceFields({ kind: 'item', type: 'nope' }, COMPOSITES)).toEqual([]);
  });
});
