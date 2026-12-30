// The layers a style's context holds, against the names the key catalog gives
// them, and what each part of a place reads from them.

import {
  type Below,
  Editor,
  type ReadFn,
  styleKeyBelow,
  surfaceKeys,
} from '@shojiku/designer-core';
import { describe, expect, it } from 'vitest';
import type { StylePart } from '../panel/schema/styleTarget';
import { cascadeAt, EMPTY_CASCADE } from '../testkit/cascade';
import { belowOwn, type CascadeContext } from './cascade';

const T = 'sections.body.items[0]';

function readOf(table: object, root: object = {}): ReadFn {
  const body = { type: 'flow', items: [{ type: 'table', ...table }] };
  const editor = Editor.create(JSON.stringify({ ...root, sections: { body } }));
  return (path) => editor.read(path);
}

const COLUMNS = [
  {},
  { type: 'qr_code' },
  { type: 'image' },
  { cell: { items: [{ type: 'text' }] } },
];

/** One place of each surface that has a control. */
const PLACES: readonly (readonly [string, StylePart | undefined])[] = [
  [T, undefined],
  [T, 'header'],
  [T, 'row'],
  [T, 'alternateRow'],
  [`${T}.row.conditionalStyles[0]`, undefined],
  [`${T}.headerGroups[0]`, undefined],
  ...COLUMNS.map((_, at) => [`${T}.columns[${at}]`, undefined] as const),
  [`${T}.columns[3].cell`, undefined],
  [`${T}.columns[3].cell.items[0]`, undefined],
];

describe('cascadeFor', () => {
  it.each(PLACES)('knows where every layer the engine names is, at %s %s', (path, part) => {
    const read = readOf({
      columns: COLUMNS,
      headerGroups: [{}],
      row: { conditionalStyles: [{}] },
    });
    const { surface, layers } = cascadeAt(read, path, {}, part);
    const named = surfaceKeys(surface).flatMap((key) =>
      styleKeyBelow(surface, key).flatMap((below) => below.layers),
    );
    expect(named.length).toBeGreaterThan(0);
    expect(Object.keys(layers)).toEqual(expect.arrayContaining([...new Set(named)]));
  });

  it('reads each layer’s own and named styles, and nothing of a map that is none', () => {
    const read = readOf(
      {
        style: { fontSize: 1 },
        styleNames: ['a'],
        header: 'x',
        row: { styleNames: ['b'] },
        columns: [7],
      },
      { defaults: { style: { fontSize: 2 } }, styles: ['no'] },
    );
    expect(cascadeAt(read, `${T}.columns[0]`, { capabilities: ['x'], floor: { a: 1 } })).toEqual({
      surface: { kind: 'columnStyle', content: 'text' },
      own: { style: undefined, styleNames: undefined },
      layers: {
        table: [{ style: { fontSize: 1 }, styleNames: ['a'] }],
        header: [{ style: undefined, styleNames: undefined }],
        row: [{ style: undefined, styleNames: ['b'] }],
        outer: [],
        defaults: [{ style: { fontSize: 2 }, styleNames: undefined }],
      },
      registry: {},
      floor: { a: 1 },
      capabilities: ['x'],
    });
  });

  it('has no part of a table around a place that is in none', () => {
    const { layers } = cascadeAt(readOf({}), 'sections.body');
    const item = cascadeAt(() => ({ type: 'text' }), T).layers;
    expect([layers, item].map((names) => Object.keys(names).sort())).toEqual([
      ['defaults', 'outer'],
      ['defaults', 'outer'],
    ]);
  });

  it('gives a line no named styles, even one that writes some', () => {
    const read: ReadFn = (path) =>
      path === T ? { type: 'line', style: { width: 2 }, styleNames: ['a'] } : undefined;
    expect(cascadeAt(read, T).own).toEqual({ style: { width: 2 }, styleNames: undefined });
  });
});

describe('belowOwn', () => {
  const node = (fontSize?: unknown, styleNames?: string[]) => ({ style: { fontSize }, styleNames });
  const ctx = (over: Partial<CascadeContext>): CascadeContext => ({ ...EMPTY_CASCADE, ...over });
  const at = (context: CascadeContext, ...below: Below[]) =>
    belowOwn(context, { key: 'fontSize', below });

  it('takes the nearest value of the layers in the order given', () => {
    const context = ctx({ layers: { near: [node(), node(3), node(4)], far: [node(5)] } });
    const from = (...layers: string[]) => at(context, { part: 'p', layers });
    expect(from('near', 'far')).toEqual([{ part: 'p', raw: 3, styleName: '', from: 'near' }]);
    expect(from('far', 'near')).toEqual([{ part: 'p', raw: 5, styleName: '', from: 'far' }]);
  });

  it('reads the named styles of a layer without saying which one it was', () => {
    const context = ctx({
      layers: { near: [node(undefined, ['a'])] },
      registry: { a: { fontSize: 6 } },
    });
    expect(at(context, { part: 'p', layers: ['near'] })).toEqual([
      { part: 'p', raw: 6, styleName: '', from: 'near' },
    ]);
  });

  it('answers for each part, and for one where the engine names none', () => {
    const context = ctx({ layers: { a: [node(1)], b: [node()] } });
    expect(at(context, { part: 'x', layers: ['a'] }, { part: 'y', layers: ['b'] })).toEqual([
      { part: 'x', raw: 1, styleName: '', from: 'a' },
      { part: 'y', raw: undefined, styleName: '', from: null },
    ]);
    expect(at(context)).toEqual([{ part: 'own', raw: undefined, styleName: '', from: null }]);
  });

  it('puts the named styles of the place itself before every part’s layers', () => {
    const context = ctx({
      own: node(9, ['a']),
      layers: { a: [node(1)] },
      registry: { a: { fontSize: 6 } },
    });
    const named = { raw: 6, styleName: 'a', from: 'style' };
    expect(at(context, { part: 'x', layers: ['a'] }, { part: 'y', layers: ['zone'] })).toEqual([
      { part: 'x', ...named },
      { part: 'y', ...named },
    ]);
    expect(at(context)).toEqual([{ part: 'own', ...named }]);
  });

  it('stops at a layer it does not know, and tells no value from under it', () => {
    const layers = { row: [node()], table: [node(2)] };
    const from = (...names: string[]) => at(ctx({ layers }), { part: 'p', layers: names })[0];
    expect(from('row', 'zone', 'table')).toEqual({
      part: 'p',
      raw: undefined,
      styleName: '',
      from: 'unknown',
    });
    expect(from('constructor', 'table')).toMatchObject({ raw: undefined, from: 'unknown' });
    expect(from('table', 'zone')).toMatchObject({ raw: 2, from: 'table' });
  });

  it('passes a layer the engine at hand does not look at', () => {
    const layers = { row: [node(1)], table: [node(2)] };
    const below = { part: 'p', layers: ['row', 'table'], needs: { row: ['a', 'b'] } };
    const from = (capabilities?: string[], over: Partial<Below> = {}) =>
      at(ctx({ layers, capabilities }), { ...below, ...over })[0].from;
    expect(from(undefined)).toBe('row');
    expect(from(['a', 'b'])).toBe('row');
    expect(from(['a'])).toBe('table');
    // One it does not know is passed as well, for the same reason.
    expect(from([], { layers: ['zone', 'table'], needs: { zone: ['z'] } })).toBe('table');
  });
});
