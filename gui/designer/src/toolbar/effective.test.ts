// Tests for effective.ts — resolving one style key over the prepared cascade.
// cascade.ts (the read half: gathering the layers below one item, with every
// guarded/hostile-subtree leg) has no separate public surface and is pinned
// HERE through `effectiveStyles`.
import { Editor, type ReadFn } from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import { cascadeAt, EMPTY_CASCADE } from '../testkit/cascade';
import { effectiveStyles, effectiveValueIn, partsBelow } from './effective';

/** A read function over a flat path → materialized-value table. */
function readOf(doc: Record<string, unknown>): ReadFn {
  return (path) => doc[path];
}

const P = 'sections.body.items[0]';

describe('effectiveStyles — layer resolution', () => {
  it('resolves an own style value with the below-own cascade preserved', () => {
    const read = readOf({
      [P]: { type: 'text', style: { fontWeight: 'normal' }, styleNames: ['title'] },
      styles: { title: { fontWeight: 'bold' } },
    });
    const eff = effectiveStyles(read, P);
    expect(eff.fontWeight).toEqual({
      value: 'normal',
      cascade: 'bold',
      own: 'normal',
      origin: 'own',
      styleName: '',
      cascadeOrigin: 'style',
      cascadeStyleName: 'title',
    });
  });

  it('resolves a named style with LATER names winning', () => {
    const read = readOf({
      [P]: { type: 'text', styleNames: ['a', 'b'] },
      styles: { a: { fontWeight: 'normal', color: '#111111' }, b: { fontWeight: 'bold' } },
    });
    const eff = effectiveStyles(read, P);
    expect(eff.fontWeight).toMatchObject({ value: 'bold', origin: 'style', styleName: 'b' });
    // `b` sets no color, so `a` still wins that key.
    expect(eff.color).toMatchObject({ value: '#111111', origin: 'style', styleName: 'a' });
  });

  it('skips unknown style names (and hostile registry names never crash)', () => {
    const read = readOf({
      [P]: { type: 'text', styleNames: ['missing', '__proto__', 'constructor'] },
      styles: {},
    });
    const eff = effectiveStyles(read, P);
    expect(eff.fontWeight.origin).toBe('unset');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('inherits from the nearest container ancestor (own or named)', () => {
    const path = 'sections.body.items[2].items[1]';
    const read = readOf({
      [path]: { type: 'text' },
      'sections.body.items[2]': { type: 'container', styleNames: ['boxy'] },
      styles: { boxy: { textAlign: 'center' } },
    });
    const eff = effectiveStyles(read, path);
    expect(eff.textAlign).toMatchObject({ value: 'center', origin: 'inherited' });
  });

  it('inherits letter spacing too, though the defaults editor does not offer it', () => {
    const path = 'sections.body.items[2].items[1]';
    const read = readOf({
      [path]: { type: 'text' },
      'sections.body.items[2]': { type: 'container', style: { letterSpacing: 2 } },
      defaults: { style: { letterSpacing: 1 } },
    });
    const ctx = cascadeAt(read, path);
    expect(effectiveValueIn(ctx, 'letterSpacing')).toMatchObject({
      value: '2',
      origin: 'inherited',
    });
  });

  it('prefers the INNER container over an outer one', () => {
    const path = 'sections.body.items[0].items[0].items[0]';
    const read = readOf({
      [path]: { type: 'text' },
      'sections.body.items[0].items[0]': { type: 'container', style: { color: '#222222' } },
      'sections.body.items[0]': { type: 'container', style: { color: '#333333' } },
    });
    expect(effectiveStyles(read, path).color).toMatchObject({
      value: '#222222',
      origin: 'inherited',
    });
  });

  it('inherits every typesetting key, reading the upright-digits MAP at each layer', () => {
    const path = 'sections.body.items[2].items[1]';
    const read = readOf({
      [path]: { type: 'text', style: { textCombineUpright: { digits: 4 } } },
      'sections.body.items[2]': {
        type: 'container',
        style: {
          writingMode: 'vertical_rl',
          textOrientation: 'upright',
          textCombineUpright: { digits: 2 },
          lineBreak: 'strict',
          textSpacingTrim: 'normal',
        },
      },
      defaults: { style: { hangingPunctuation: 'allow_end' } },
    });
    const ctx = cascadeAt(read, path);
    for (const [key, value] of [
      ['writingMode', 'vertical_rl'],
      ['textOrientation', 'upright'],
      ['lineBreak', 'strict'],
      ['textSpacingTrim', 'normal'],
    ]) {
      expect(effectiveValueIn(ctx, key)).toMatchObject({ value, origin: 'inherited' });
    }
    expect(effectiveValueIn(ctx, 'hangingPunctuation')).toMatchObject({
      value: 'allow_end',
      origin: 'default',
    });
    expect(effectiveValueIn(ctx, 'textCombineUpright')).toEqual({
      value: 'digits4',
      cascade: 'digits2',
      own: 'digits4',
      origin: 'own',
      styleName: '',
      cascadeOrigin: 'inherited',
      cascadeStyleName: '',
    });
  });

  it('reads an upright-digits map from defaults.style, and a hostile one as unreadable', () => {
    const at = (value: unknown) =>
      effectiveValueIn(
        cascadeAt(
          readOf({ [P]: { type: 'text' }, defaults: { style: { textCombineUpright: value } } }),
          P,
        ),
        'textCombineUpright',
      );
    expect(at({ digits: 3 })).toMatchObject({ value: 'digits3', origin: 'default' });
    expect(at({ digits: 3, x: 1 })).toMatchObject({ value: 'invalid', origin: 'default' });
    expect(at(undefined)).toMatchObject({ value: '', origin: 'unset' });
  });

  it('falls through non-container ancestors to defaults.style', () => {
    const path = 'sections.body.items[1].cell.items[0]';
    const read = readOf({
      [path]: { type: 'text' },
      'sections.body.items[1]': { type: 'repeat', data: { key: 'rows' } },
      defaults: { style: { fontSize: 12, fontFamily: 'biz-udp-gothic' } },
    });
    const eff = effectiveStyles(read, path);
    expect(eff.fontSize).toEqual({
      value: '12',
      cascade: '12',
      own: '',
      origin: 'default',
      styleName: '',
      cascadeOrigin: 'default',
      cascadeStyleName: '',
    });
    expect(eff.fontFamily).toMatchObject({ value: 'biz-udp-gothic', origin: 'default' });
  });

  it('does NOT inherit backgroundColor (non-inherited property)', () => {
    const path = 'sections.body.items[0].items[0]';
    const read = readOf({
      [path]: { type: 'rect' },
      'sections.body.items[0]': { type: 'container', style: { backgroundColor: '#eeeeee' } },
      defaults: { style: { backgroundColor: '#dddddd' } },
    });
    expect(effectiveStyles(read, path).backgroundColor).toMatchObject({
      value: '',
      origin: 'unset',
    });
  });

  it('a named style DOES carry non-inherited keys (styles are not inheritance)', () => {
    const read = readOf({
      [P]: { type: 'rect', styleNames: ['fill'] },
      styles: { fill: { backgroundColor: '#eeeeee' } },
    });
    expect(effectiveStyles(read, P).backgroundColor).toMatchObject({
      value: '#eeeeee',
      origin: 'style',
      styleName: 'fill',
    });
  });

  it('resolves fully unset keys as unset', () => {
    const read = readOf({ [P]: { type: 'text' } });
    const eff = effectiveStyles(read, P);
    expect(eff.fontWeight).toEqual({
      value: '',
      cascade: '',
      own: '',
      origin: 'unset',
      styleName: '',
      cascadeOrigin: 'unset',
      cascadeStyleName: '',
    });
  });

  it('tolerates a throwing read, a ghost path, and malformed shapes', () => {
    const throwing: ReadFn = () => {
      throw new Error('hostile');
    };
    expect(effectiveStyles(throwing, P).fontWeight.origin).toBe('unset');
    const bad = readOf({
      [P]: { type: 'text', style: 'not a map', styleNames: 'not a list' },
      styles: 'not a map',
      defaults: { style: 'not a map' },
    });
    expect(bad(P)).toBeDefined();
    expect(effectiveStyles(bad, P).fontWeight.origin).toBe('unset');
    // An unparseable path resolves item layers only (no ancestors) — and the
    // item itself does not resolve either, so everything is unset.
    expect(effectiveStyles(readOf({}), 'not a ]path[').fontFamily.origin).toBe('unset');
  });

  it('stringifies numeric style values like the panel display', () => {
    const read = readOf({ [P]: { type: 'text', style: { fontSize: 10.5 } } });
    expect(effectiveStyles(read, P).fontSize).toMatchObject({ value: '10.5', origin: 'own' });
  });
});

describe('effectiveValueIn — which keys an ancestor hands down', () => {
  const reached = (key: string) =>
    effectiveValueIn(
      {
        ...EMPTY_CASCADE,
        layers: { outer: [{ style: { [key]: 'x' }, styleNames: undefined }], defaults: [] },
      },
      key,
    ).origin;

  it.each([
    'color',
    'fontFamily',
    'fontSize',
    'fontStyle',
    'fontWeight',
    'hangingPunctuation',
    'letterSpacing',
    'lineBreak',
    'lineHeight',
    'textAlign',
    'textCombineUpright',
    'textOrientation',
    'textSpacingTrim',
    'writingMode',
  ])('%s is inherited', (key) => {
    expect(reached(key)).toBe('inherited');
  });

  it.each([
    'backgroundColor',
    'borderColor',
    'borderRadius',
    'borderStyle',
    'borderWidth',
    'opacity',
    'overflow',
    'textDecoration',
    'textOverflow',
    'verticalAlign',
    'constructor',
  ])('%s is not', (key) => {
    expect(reached(key)).toBe('unset');
  });
});

describe('effectiveStyles — engine-default floor', () => {
  const FLOOR = {
    fontSize: '10',
    fontWeight: 'normal',
    lineHeight: '1.4',
    color: '#000000',
    fontFamily: 'biz-udp-gothic',
  };

  it('floors every unset inherited key to its engine default with origin `engine`', () => {
    const read = readOf({ [P]: { type: 'text' } });
    const eff = effectiveStyles(read, P, { floor: FLOOR });
    expect(eff.fontSize).toEqual({
      value: '10',
      cascade: '10',
      own: '',
      origin: 'engine',
      styleName: '',
      cascadeOrigin: 'engine',
      cascadeStyleName: '',
    });
    expect(eff.fontWeight).toMatchObject({ value: 'normal', origin: 'engine' });
    expect(eff.color).toMatchObject({ value: '#000000', origin: 'engine' });
    expect(eff.fontFamily).toMatchObject({ value: 'biz-udp-gothic', origin: 'engine' });
  });

  it('lets a defaults.style value win over the floor (origin stays `default`)', () => {
    const read = readOf({
      [P]: { type: 'text' },
      defaults: { style: { fontSize: 12 } },
    });
    const eff = effectiveStyles(read, P, { floor: FLOOR });
    expect(eff.fontSize).toMatchObject({ value: '12', origin: 'default' });
    // A key the defaults do NOT author still floors.
    expect(eff.color).toMatchObject({ value: '#000000', origin: 'engine' });
  });

  it('leaves own / named-style / inherited precedence unchanged above the floor', () => {
    const path = 'sections.body.items[0].items[0]';
    const read = readOf({
      [path]: { type: 'text', style: { fontSize: 20 }, styleNames: ['title'] },
      'sections.body.items[0]': { type: 'container', style: { color: '#123456' } },
      styles: { title: { fontWeight: 'bold' } },
    });
    const eff = effectiveStyles(read, path, { floor: FLOOR });
    expect(eff.fontSize).toMatchObject({ value: '20', origin: 'own' });
    expect(eff.fontWeight).toMatchObject({ value: 'bold', origin: 'style' });
    expect(eff.color).toMatchObject({ value: '#123456', origin: 'inherited' });
    // A toolbar key no layer authors still falls to the floor (fontFamily is in
    // TOOLBAR_STYLE_KEYS; lineHeight is not resolved by the toolbar mirror).
    expect(eff.fontFamily).toMatchObject({ value: 'biz-udp-gothic', origin: 'engine' });
  });

  it('never floors backgroundColor (a non-inherited key) even if the floor lists it', () => {
    const read = readOf({ [P]: { type: 'rect' } });
    const eff = effectiveStyles(read, P, {
      floor: { ...FLOOR, backgroundColor: '#ffffff' },
    });
    expect(eff.backgroundColor).toMatchObject({ value: '', origin: 'unset' });
  });

  it('floors fontFamily only when the floor carries it (a builtin locale omits it)', () => {
    const read = readOf({ [P]: { type: 'text' } });
    const noFamilyFloor = { fontSize: '10' };
    const eff = effectiveStyles(read, P, { floor: noFamilyFloor });
    expect(eff.fontSize).toMatchObject({ value: '10', origin: 'engine' });
    // fontFamily is not in the floor → stays unset, exactly as before.
    expect(eff.fontFamily).toMatchObject({ value: '', origin: 'unset' });
  });

  it('reads the floor by own-property only (a __proto__/constructor key is inert)', () => {
    const read = readOf({ [P]: { type: 'text' } });
    // No floor entry for these keys; the closed style vocab never asks for a
    // prototype name, and the map read is own-property-guarded regardless.
    const eff = effectiveStyles(read, P, { floor: {} });
    expect(eff.fontSize).toMatchObject({ value: '', origin: 'unset' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('a table column’s cascade layers', () => {
  // A column is not an item: the engine resolves a body cell over `row.style`
  // over the TABLE's own style, and neither is a `container` ancestor, so the
  // layer gathering has to know about them by name. Without these layers the
  // toolbar read a right-aligned column as unset and its revert-on-active rule
  // fired on the wrong option.
  const COLUMN = 'sections.body.items[0].columns[1]';
  const TABLE_PATH = 'sections.body.items[0]';

  it('reads the row band and the table as layers below the column', () => {
    const read = readOf({
      [COLUMN]: { label: '金額' },
      [TABLE_PATH]: {
        type: 'table',
        style: { color: '#111111' },
        row: { style: { textAlign: 'right' } },
      },
    });
    const eff = effectiveStyles(read, COLUMN);
    expect(eff.textAlign.value).toBe('right');
    expect(eff.color.value).toBe('#111111');
  });

  it('reads the table alone when it carries no row band', () => {
    const read = readOf({
      [COLUMN]: { label: '金額' },
      [TABLE_PATH]: { type: 'table', style: { textAlign: 'center' } },
    });
    expect(effectiveStyles(read, COLUMN).textAlign.value).toBe('center');
  });

  it('contributes no layer when the owning table is unreadable', () => {
    const read = readOf({ [COLUMN]: { label: '金額' } });
    expect(effectiveStyles(read, COLUMN).textAlign.value).toBe('');
  });

  it('leaves a non-column path resolving exactly as before', () => {
    const read = readOf({ [TABLE_PATH]: { type: 'table', style: { textAlign: 'right' } } });
    expect(effectiveStyles(read, TABLE_PATH).textAlign.value).toBe('right');
  });
});

/** A read function over a real document holding `body` items. */
function readDoc(items: readonly unknown[], root: Record<string, unknown> = {}): ReadFn {
  const text = JSON.stringify({ ...root, sections: { body: { type: 'flow', items } } });
  const editor = Editor.create(text);
  return (path) => editor.read(path);
}

const TEXT = { type: 'text', text: 'x' };
const DEFAULTS_18 = { defaults: { style: { fontSize: 18 } } };

describe('the layers inside a table column’s cell', () => {
  // The same document, with the same sizes, is laid out by the engine in
  // engine/layout/tests/e2e/table/container_cell/styles.rs: a change of the
  // engine's order fails there, and the order here has to follow it.
  const TABLE = 'sections.body.items[0].items[1]';
  const COLUMN = `${TABLE}.columns[2]`;
  const INNER_TEXT = `${COLUMN}.cell.items[3].items[4]`;

  type Layer = 'inner' | 'cell' | 'column' | 'row' | 'table' | 'outer';

  function readWithout(removed: readonly Layer[]): ReadFn {
    const size = (layer: Layer, fontSize: number) =>
      removed.includes(layer) ? {} : { style: { fontSize } };
    const inner = {
      type: 'container',
      ...size('inner', 8),
      items: [TEXT, TEXT, TEXT, TEXT, TEXT],
    };
    const cell = { ...size('cell', 9), items: [TEXT, TEXT, TEXT, inner] };
    const table = {
      type: 'table',
      data: { key: 'rows' },
      ...size('table', 14),
      row: { minHeight: 20, ...size('row', 13) },
      columns: [{ label: 'a' }, { label: 'b' }, { label: 'c', ...size('column', 12), cell }],
    };
    return readDoc(
      [{ type: 'container', ...size('outer', 16), items: [TEXT, table] }],
      DEFAULTS_18,
    );
  }

  it.each<[readonly Layer[], string, string]>([
    [[], '8', 'inherited'],
    [['inner'], '9', 'inherited'],
    [['inner', 'cell'], '12', 'inherited'],
    [['inner', 'cell', 'column'], '13', 'inherited'],
    [['inner', 'cell', 'column', 'row'], '14', 'inherited'],
    [['inner', 'cell', 'column', 'row', 'table'], '16', 'inherited'],
    [['inner', 'cell', 'column', 'row', 'table', 'outer'], '18', 'default'],
  ])('without %j the text is drawn at %s', (removed, value, origin) => {
    expect(effectiveStyles(readWithout(removed), INNER_TEXT).fontSize).toEqual({
      value,
      cascade: value,
      own: '',
      origin,
      styleName: '',
      cascadeOrigin: origin,
      cascadeStyleName: '',
    });
  });

  it('gives a selected cell its column, row, table and outer container, and not itself', () => {
    const size = (removed: readonly Layer[]) =>
      effectiveStyles(readWithout(removed), `${COLUMN}.cell`).fontSize;
    expect(size([])).toMatchObject({ value: '9', cascade: '12', origin: 'own' });
    expect(size(['column'])).toMatchObject({ value: '9', cascade: '13' });
    expect(size(['column', 'row'])).toMatchObject({ value: '9', cascade: '14' });
    expect(size(['column', 'row', 'table'])).toMatchObject({ value: '9', cascade: '16' });
  });

  it('gives a selected column its row, table and outer container, and not itself', () => {
    const size = (removed: readonly Layer[]) =>
      effectiveStyles(readWithout(removed), COLUMN).fontSize;
    expect(size([])).toMatchObject({ value: '12', cascade: '13', origin: 'own' });
    expect(size(['row'])).toMatchObject({ value: '12', cascade: '14' });
    expect(size(['row', 'table'])).toMatchObject({ value: '12', cascade: '16' });
  });

  it('reads the named styles of the row', () => {
    const read = readDoc(
      [
        {
          type: 'table',
          row: { styleNames: ['band'] },
          columns: [{ cell: { items: [TEXT] } }],
        },
      ],
      { styles: { band: { fontSize: 13 } } },
    );
    expect(
      effectiveStyles(read, 'sections.body.items[0].columns[0].cell.items[0]').fontSize,
    ).toMatchObject({ value: '13', origin: 'inherited' });
  });

  it('hands down no fill of the cell, no header style and no style of some rows only', () => {
    const read = readDoc([
      {
        type: 'table',
        header: { style: { fontSize: 20 } },
        row: {
          alternateStyle: { fontSize: 21 },
          conditionalStyles: [{ when: { key: 'late' }, style: { fontSize: 22 } }],
        },
        columns: [{ cell: { style: { backgroundColor: '#eeeeee' }, items: [TEXT] } }],
      },
    ]);
    const eff = effectiveStyles(read, 'sections.body.items[0].columns[0].cell.items[0]');
    expect(eff.backgroundColor).toMatchObject({ value: '', origin: 'unset' });
    expect(eff.fontSize).toMatchObject({ value: '', origin: 'unset' });
  });

  it('goes on to the outer container when the table cannot be read', () => {
    const whole = readWithout(['inner', 'cell', 'column']);
    const read: ReadFn = (path) => {
      if (path === TABLE) {
        throw new Error('unreadable');
      }
      return whole(path);
    };
    expect(effectiveStyles(read, INNER_TEXT).fontSize).toMatchObject({
      value: '16',
      origin: 'inherited',
    });
  });

  it('skips the cell, not the column, when the table cannot be read', () => {
    const whole = readWithout(['inner']);
    const read: ReadFn = (path) => {
      if (path === TABLE) {
        throw new Error('unreadable');
      }
      return whole(path);
    };
    expect(effectiveStyles(read, INNER_TEXT).fontSize).toMatchObject({
      value: '12',
      origin: 'inherited',
    });
  });

  it('reads no list and no section on the way out', () => {
    const whole = readWithout([]);
    const seen: string[] = [];
    effectiveStyles((path) => {
      seen.push(path);
      return whole(path);
    }, INNER_TEXT);
    expect(seen).toContain(TABLE);
    expect(seen.filter((path) => /(^sections|body|items|columns)$/.test(path))).toEqual([]);
  });
});

describe.each([
  ['a repeat’s cell', 'repeat', 'cell'],
  ['a repeat_flow’s card', 'repeat_flow', 'item'],
])('the layers inside %s', (_, type, frame) => {
  const FRAME = `sections.body.items[0].${frame}`;

  type Layer = 'inner' | 'frame';

  function readWithout(removed: readonly Layer[]): ReadFn {
    const size = (layer: Layer, fontSize: number) =>
      removed.includes(layer) ? {} : { style: { fontSize } };
    const inner = { type: 'container', ...size('inner', 8), items: [TEXT, TEXT, TEXT] };
    return readDoc(
      [{ type, data: { key: 'rows' }, [frame]: { ...size('frame', 9), items: [TEXT, inner] } }],
      DEFAULTS_18,
    );
  }

  it('reads the inner container, then the frame, then the document defaults', () => {
    const size = (removed: readonly Layer[]) =>
      effectiveStyles(readWithout(removed), `${FRAME}.items[1].items[2]`).fontSize;
    expect(size([])).toMatchObject({ value: '8', origin: 'inherited' });
    expect(size(['inner'])).toMatchObject({ value: '9', origin: 'inherited' });
    expect(size(['inner', 'frame'])).toMatchObject({ value: '18', origin: 'default' });
  });

  it('gives a text directly in the frame the frame alone', () => {
    expect(effectiveStyles(readWithout([]), `${FRAME}.items[0]`).fontSize).toMatchObject({
      value: '9',
      origin: 'inherited',
    });
  });

  it('gives the selected frame no layer of its own', () => {
    expect(effectiveStyles(readWithout([]), FRAME).fontSize).toMatchObject({
      value: '9',
      cascade: '18',
      origin: 'own',
    });
  });
});

describe('the ancestor layers of nodes the rule names no layer for', () => {
  const sizes = (read: ReadFn, path: string) =>
    cascadeAt(read, path).layers.outer.map(
      (layer) => (layer.style as { fontSize?: number } | undefined)?.fontSize,
    );

  it('takes nothing from a repeat, a section or a `cell` key under a container', () => {
    const read = readDoc([
      {
        type: 'repeat',
        style: { fontSize: 30 },
        cell: { items: [TEXT] },
      },
      {
        type: 'container',
        style: { fontSize: 16 },
        cell: { style: { fontSize: 31 }, items: [TEXT] },
      },
      {
        type: 'container',
        style: { fontSize: 17 },
        cell: { type: 'container', style: { fontSize: 32 }, items: [TEXT] },
      },
    ]);
    expect(sizes(read, 'sections.body.items[0].cell.items[0]')).toEqual([undefined]);
    expect(sizes(read, 'sections.body.items[1].cell.items[0]')).toEqual([16]);
    expect(sizes(read, 'sections.body.items[2].cell.items[0]')).toEqual([17]);
  });

  it('walks nesting the engine does not draw by the same rule', () => {
    const inTable = {
      type: 'table',
      style: { fontSize: 14 },
      row: { style: { fontSize: 13 } },
      columns: [{ style: { fontSize: 12 }, cell: { style: { fontSize: 9 }, items: [TEXT] } }],
    };
    const inRepeat = { type: 'repeat', cell: { style: { fontSize: 7 }, items: [inTable] } };
    const read = readDoc([
      { type: 'repeat_flow', item: { style: { fontSize: 6 }, items: [inRepeat] } },
    ]);
    expect(
      sizes(read, 'sections.body.items[0].item.items[0].cell.items[0].columns[0].cell.items[0]'),
    ).toEqual([9, 12, 13, 14, 7, 6]);
  });
});

describe('partsBelow', () => {
  it('has one part, with nothing in it, for a key the place does not take', () => {
    const ctx = cascadeAt(
      () => ({ type: 'image', styleNames: ['a'], a: { fontSize: 9 } }),
      'sections.body.items[0]',
    );
    expect(partsBelow(ctx, 'fontSize')).toEqual([
      { part: 'own', cascade: '', cascadeOrigin: 'unset', cascadeStyleName: '' },
    ]);
  });
});

describe('a value by side', () => {
  const TOP = { top: 3 };
  const at = (node: object, part?: 'alternateRow') =>
    cascadeAt(
      readOf({ [P]: node, styles: { sides: { borderWidth: TOP }, thick: { borderWidth: 5 } } }),
      P,
      {},
      part,
    );
  const width = (node: object, part?: 'alternateRow') =>
    effectiveValueIn(at(node, part), 'borderWidth');

  it('is no text, and says so, from a named style', () => {
    expect(width({ type: 'ellipse', styleNames: ['sides'] })).toEqual({
      value: '',
      cascade: '',
      own: '',
      origin: 'style',
      styleName: 'sides',
      bySide: true,
      cascadeOrigin: 'style',
      cascadeStyleName: 'sides',
      cascadeBySide: true,
    });
  });

  it('is one from a layer too', () => {
    const table = { type: 'table', row: { style: { borderWidth: { bottom: 1 } } } };
    expect(width(table, 'alternateRow')).toMatchObject({ value: '', origin: 'row', bySide: true });
  });

  it('is the place’s own over one value of a style', () => {
    const own = width({ type: 'ellipse', style: { borderWidth: TOP }, styleNames: ['thick'] });
    expect(own).toMatchObject({ value: '', own: '', origin: 'own', styleName: '', bySide: true });
    expect([own.cascade, own.cascadeBySide]).toEqual(['5', undefined]);
  });

  it('is hidden by one value of the place’s own', () => {
    const over = width({ type: 'ellipse', style: { borderWidth: 2 }, styleNames: ['sides'] });
    expect(over).toMatchObject({ value: '2', origin: 'own', cascade: '', cascadeBySide: true });
    expect(over.bySide).toBeUndefined();
  });

  it('is not one on a key that takes no side, nor in a list', () => {
    const node = { type: 'text', style: { fontSize: TOP }, styleNames: ['s'] };
    const ctx = cascadeAt(
      readOf({ [P]: node, styles: { s: { lineHeight: TOP, borderWidth: [3] } } }),
      P,
    );
    for (const key of ['fontSize', 'lineHeight', 'borderWidth']) {
      const { bySide, cascadeBySide } = effectiveValueIn(ctx, key);
      expect([key, bySide, cascadeBySide]).toEqual([key, undefined, undefined]);
    }
  });
});
