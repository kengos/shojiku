import { describe, expect, it } from 'vitest';
import { styleKeys } from './style';
import type { StyleSurface } from './styleSurface';
import { surfaceFields, surfaceKeys, surfaceShape } from './surface';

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
  fontFamily: 'ref',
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
    // `data` is no such key: not every type has it, and each that has edits it its own way.
    expect(list).toContain('data');
    const structural = ['type', 'id', 'box', 'style', 'styleNames', 'visible'];
    expect(list.filter((key) => structural.includes(key))).toEqual([]);
    expect(surfaceKeys({ kind: 'item', type: 'nope' })).toEqual([]);
  });

  it('lists every key of a shape by its name', () => {
    expect(surfaceKeys({ kind: 'shape', shape: 'TableHeaderSpec' })).toEqual(
      expect.arrayContaining(['height', 'style', 'styleNames', 'visuallyHidden']),
    );
    expect(surfaceKeys({ kind: 'shape', shape: 'Item.list' })).toContain('box');
    expect(surfaceKeys({ kind: 'shape', shape: 'Nope' })).toEqual([]);
    expect(surfaceKeys({ kind: 'shape', shape: 'ImageFit' })).toEqual([]);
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
      needs: ['style.opacity', 'image.opacity'],
      required: false,
      initial: 1,
      condition: undefined,
      inert: [],
      below: [],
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

const TEXT = [
  'fontSize',
  'fontFamily',
  'lineHeight',
  'color',
  'textAlign',
  'verticalAlign',
  'lineBreak',
  'textSpacingTrim',
  'hangingPunctuation',
];
const BOX = ['backgroundColor', 'borderWidth', 'borderColor', 'borderStyle', 'borderRadius'];
const TURNED = ['writingMode', 'textOrientation', 'textCombineUpright'];
const FACE = ['fontWeight', 'fontStyle', 'letterSpacing'];

describe('the keys of a style that is on no item', () => {
  const HEADER = [...TEXT, ...BOX, 'textOverflow', ...FACE, 'textDecoration', 'opacity', ...TURNED];
  const ROW = [...TEXT, ...BOX, ...FACE, 'opacity', ...TURNED];
  const MEDIA = ['textAlign', 'verticalAlign', ...BOX, 'opacity'];
  const SURFACES: readonly (readonly [string, StyleSurface, readonly string[]])[] = [
    [
      'a frame',
      { kind: 'frameStyle' },
      [
        ...TEXT.filter((key) => key !== 'verticalAlign'),
        ...BOX,
        ...FACE,
        'overflow',
        'opacity',
        ...TURNED,
      ],
    ],
    [
      'the circle around a text',
      { kind: 'markStyle' },
      ['backgroundColor', 'borderWidth', 'borderColor', 'opacity'],
    ],
    [
      'a span',
      { kind: 'spanStyle' },
      ['fontSize', 'fontFamily', 'color', ...FACE, 'textDecoration', 'textCombineUpright'],
    ],
    ['a table’s header', { kind: 'tableStyle', place: 'header' }, HEADER],
    ['a header group', { kind: 'tableStyle', place: 'group' }, HEADER],
    ['a table’s rows', { kind: 'tableStyle', place: 'row' }, ROW],
    ['every other row', { kind: 'tableStyle', place: 'alternateRow' }, ROW],
    ['a conditional style', { kind: 'tableStyle', place: 'rule' }, ROW],
    ['a column of text', { kind: 'columnStyle', content: 'text' }, HEADER],
    ['a column of QR codes', { kind: 'columnStyle', content: 'qr_code' }, MEDIA],
    ['a column of images', { kind: 'columnStyle', content: 'image' }, MEDIA],
    ['a column of a type without a rule', { kind: 'columnStyle', content: 'constructor' }, HEADER],
    ['a column of cells', { kind: 'columnStyle', content: 'cell' }, [...TEXT, ...FACE, ...TURNED]],
  ];

  it.each(SURFACES)('of %s', (_, surface, keys) => {
    expect(known(surfaceKeys(surface))).toEqual(keys);
    expect(surfaceFields(surface, COMPOSITES).map(({ key }) => key)).toEqual(surfaceKeys(surface));
  });

  it('are a shape of their own on a line', () => {
    const keys = surfaceKeys({ kind: 'lineStyle' });
    expect(keys).toEqual(expect.arrayContaining(['color', 'opacity', 'style', 'width']));
    expect(keys).not.toContain('backgroundColor');
    const width = surfaceFields({ kind: 'lineStyle' }, COMPOSITES).find(
      ({ key }) => key === 'width',
    );
    expect(width).toMatchObject({ spec: { kind: 'number', unit: 'pt' }, initial: 1 });
  });

  it.each([
    ['a table’s header', { kind: 'tableStyle', place: 'header' }, 'backgroundColor', '#ededed'],
    ['a header group', { kind: 'tableStyle', place: 'group' }, 'backgroundColor', '#ededed'],
    ['a table’s rows', { kind: 'tableStyle', place: 'row' }, 'verticalAlign', 'middle'],
    ['a column of images', { kind: 'columnStyle', content: 'image' }, 'verticalAlign', 'middle'],
    ['the circle around a text', { kind: 'markStyle' }, 'borderWidth', 1],
    ['a named style', { kind: 'style' }, 'borderWidth', 0],
    ['document defaults', { kind: 'defaultsStyle' }, 'fontSize', 10],
  ] as const)('start where the engine does on %s', (_, surface, key, initial) => {
    const field = surfaceFields(surface, COMPOSITES).find((one) => one.key === key);
    expect(field).toHaveProperty('initial', initial);
  });
});

describe('what a field says of the place it is in', () => {
  const field = (surface: StyleSurface, key: string) =>
    surfaceFields(surface, COMPOSITES).find((one) => one.key === key);
  const text = (spans: boolean): StyleSurface => ({ kind: 'itemStyle', type: 'text', spans });
  const GRID: StyleSurface = { kind: 'itemStyle', type: 'char_grid' };
  const HEADER: StyleSurface = { kind: 'tableStyle', place: 'header' };

  it.each([
    ['a text with spans', text(true), 'hangingPunctuation', { writingMode: 'vertical_rl' }],
    ['a text without', text(false), 'hangingPunctuation', undefined],
    ['a text without', text(false), 'textOrientation', { writingMode: 'vertical_rl' }],
    ['a named style', { kind: 'style' }, 'textOrientation', { writingMode: 'vertical_rl' }],
    ['a table’s header', HEADER, 'verticalAlign', { writingMode: 'horizontal_tb' }],
  ] as const)('on %s, when %s acts', (_, surface, key, condition) => {
    expect(field(surface, key)).toHaveProperty('condition', condition);
  });

  it.each([
    ['a text with spans', text(true), 'textOverflow', ['shrink', 'ellipsis']],
    ['a text without', text(false), 'textOverflow', []],
    ['a char_grid', GRID, 'textCombineUpright', ['all']],
  ] as const)('on %s, which values of %s do nothing', (_, surface, key, inert) => {
    expect(field(surface, key)).toHaveProperty('inert', inert);
  });

  it.each([
    [
      'a column of images',
      { kind: 'columnStyle', content: 'image' },
      'verticalAlign',
      ['style.verticalAlign', 'table.header.style.verticalAlign'],
    ],
    [
      'a header group',
      { kind: 'tableStyle', place: 'group' },
      'borderRadius',
      ['style.borderRadius', 'table.headerGroups.style.fill'],
    ],
    ['a line', { kind: 'lineStyle' }, 'style', ['line.style']],
  ] as const)('on %s, every capability %s needs', (_, surface, key, needs) => {
    expect(field(surface, key)).toHaveProperty('needs', needs);
  });
});

describe('surfaceFields', () => {
  it('reads every Style key to a kind a control edits', () => {
    const kinds = Object.fromEntries(
      surfaceFields({ kind: 'style' }, COMPOSITES).map((field) => [field.key, field.spec.kind]),
    );
    expect(kinds).toEqual(expect.objectContaining(KINDS));
  });

  it('carries the needs, requiredness and initial value of each key', () => {
    const style = surfaceFields({ kind: 'defaultsStyle' }, COMPOSITES);
    expect(style.map(({ key }) => key)).toEqual(surfaceKeys({ kind: 'defaultsStyle' }));
    expect(style.find((field) => field.key === 'lineBreak')).toEqual({
      key: 'lineBreak',
      spec: {
        kind: 'enum',
        choice: 'LineBreak',
        values: expect.arrayContaining(['normal', 'strict', 'loose', 'anywhere']),
      },
      needs: ['style.lineBreak'],
      required: false,
      initial: 'normal',
      condition: undefined,
      inert: [],
      below: [],
    });
    expect(style.find((field) => field.key === 'fontSize')?.needs).toEqual([]);

    const list = surfaceFields({ kind: 'item', type: 'list' }, COMPOSITES);
    const bindings = list.find((field) => field.key === 'bindings');
    expect(bindings?.needs).toEqual(['binding.declarations']);
    expect(bindings?.spec.kind).toBe('map');
    expect(list.find((field) => field.key === 'overflowText')).toEqual({
      key: 'overflowText',
      spec: { kind: 'text' },
      needs: [],
      required: false,
      initial: '+{count}',
      condition: undefined,
      inert: [],
      below: [],
    });
    expect(surfaceFields({ kind: 'item', type: 'nope' }, COMPOSITES)).toEqual([]);
  });

  it('carries the same of each key of a shape', () => {
    const header = surfaceFields({ kind: 'shape', shape: 'TableHeaderSpec' }, COMPOSITES);
    expect(header.find((field) => field.key === 'visuallyHidden')).toEqual({
      key: 'visuallyHidden',
      spec: { kind: 'boolean' },
      needs: ['table.header.visuallyHidden'],
      required: false,
      initial: false,
      condition: undefined,
      inert: [],
      below: [],
    });
    expect(surfaceFields({ kind: 'shape', shape: 'ImageFit' }, COMPOSITES)).toEqual([]);
  });
});

describe('surfaceShape', () => {
  it.each([
    [{ kind: 'style' }, 'Style'],
    [{ kind: 'itemStyle', type: 'text' }, 'Style'],
    [{ kind: 'lineStyle' }, 'LineStyle'],
    [{ kind: 'item', type: 'table' }, 'Item.table'],
    [{ kind: 'shape', shape: 'RowSpec' }, 'RowSpec'],
  ] as const)('names the shape of %o', (surface, shape) => {
    expect(surfaceShape(surface)).toBe(shape);
  });
});
