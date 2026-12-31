import { describe, expect, it } from 'vitest';
import { type CatalogNode, defNode, defs, itemBranch, type ObjectNode } from './defs';
import { enumValues } from './enumValues';
import type { CatalogField, FieldSpec } from './fieldKinds';
import { fieldSpec, MAX_SPEC_DEPTH } from './fieldSpec';

// Over the REAL committed catalog: each kind is read off the node the engine
// generates for a real key, so a change to the engine's shapes reds here. The
// depth-cap and unwritten-shape cases build their nodes inline, since the
// catalog writes no such shapes.
const COMPOSITES: ReadonlySet<string> = new Set(['TextDecoration', 'TextCombineUpright']);
const NONE: ReadonlySet<string> = new Set();

function styleNode(key: string): CatalogNode {
  return defs().Style.properties[key];
}

function def(name: string): ObjectNode {
  return defNode(`#/$defs/${name}`) as ObjectNode;
}

function spec(node: CatalogNode): FieldSpec {
  return fieldSpec(node, COMPOSITES);
}

function entryField(map: FieldSpec, key: string): CatalogField | undefined {
  return map.kind === 'map' ? map.entry.find((field) => field.key === key) : undefined;
}

describe('fieldSpec — one kind per catalog shape', () => {
  it('reads a closed set of strings as enum, from `enum` and from a oneOf of consts', () => {
    expect(spec(styleNode('fontStyle'))).toEqual({
      kind: 'enum',
      choice: 'FontStyle',
      values: expect.arrayContaining(['normal', 'italic']),
    });
    expect(spec(styleNode('lineBreak'))).toEqual({
      kind: 'enum',
      choice: 'LineBreak',
      values: expect.arrayContaining(['normal', 'strict', 'loose', 'anywhere']),
    });
  });

  it('reads a choice written partly as `enum` and partly as consts as enum', () => {
    expect(spec({ $ref: '#/$defs/JustifyContent' })).toEqual({
      kind: 'enum',
      choice: 'JustifyContent',
      values: ['start', 'center', 'end', 'space_between', 'space_around', 'space_evenly'],
    });
    expect(spec({ $ref: '#/$defs/AlignItems' })).toEqual({
      kind: 'enum',
      choice: 'AlignItems',
      values: ['start', 'center', 'end', 'stretch', 'baseline'],
    });
  });

  it('reads a value that is a number or any text as text', () => {
    expect(spec(def('Template').properties.version)).toEqual({ kind: 'text' });
    expect(spec({ $ref: '#/$defs/Version' })).toEqual({ kind: 'text' });
    const either = (...anyOf: readonly CatalogNode[]) => spec({ anyOf });
    expect(either({ type: 'string' }, { type: 'number' })).toEqual({ kind: 'text' });
    // Any other pair has values the text of an input would not write.
    for (const other of [
      { enum: ['auto'] },
      { type: 'boolean' },
      { type: 'string', 'x-shojiku-value-kind': 'color' } as const,
    ]) {
      expect(either({ type: 'number' }, other)).toEqual({ kind: 'opaque' });
    }
    expect(either({ type: 'number' }, { type: 'number' })).toEqual({ kind: 'opaque' });
    expect(either({ type: 'number' }, { type: 'string' }, { type: 'boolean' })).toEqual({
      kind: 'opaque',
    });
  });

  it('reads a union with a number or a map among its arms as opaque', () => {
    expect(spec({ $ref: '#/$defs/PageSize' })).toEqual({ kind: 'opaque' });
    expect(spec({ $ref: '#/$defs/FlexBasis' })).toEqual({ kind: 'opaque' });
  });

  it('offers the same choices as `enumValues` for every shape in the catalog', () => {
    const notEnum: string[] = [];
    for (const name of Object.keys(defs())) {
      const found = fieldSpec({ $ref: `#/$defs/${name}` }, NONE);
      if (found.kind === 'enum') {
        expect(found.values, name).toEqual(enumValues(name));
      } else if (enumValues(name).length > 0) {
        notEnum.push(name);
      }
    }
    // Each of these also takes something a list of strings cannot hold.
    expect(notEnum.sort()).toEqual([
      'EdgeValue',
      'FlexBasis',
      'GridTrack',
      'PageSize',
      'TextCombineUpright',
    ]);
  });

  it('names no choice for values written in place', () => {
    expect(spec({ enum: ['a', 'b'] })).toEqual({ kind: 'enum', values: ['a', 'b'] });
    expect(spec({ oneOf: [{ const: 'a' }] })).toEqual({ kind: 'enum', values: ['a'] });
  });

  it('reads a shape that lists units as length, with them and the referring node bounds', () => {
    expect(spec(styleNode('fontSize'))).toEqual({
      kind: 'length',
      bounds: { minimum: undefined, exclusiveMinimum: 0, maximum: 1000 },
      units: ['pt', 'mm', 'cm', 'in', 'em', 'rem', '%'],
    });
    expect(spec(styleNode('letterSpacing'))).toEqual({
      kind: 'length',
      bounds: { minimum: -1000, exclusiveMinimum: undefined, maximum: 1000 },
      units: ['pt', 'mm', 'cm', 'in', 'em', 'rem'],
    });
    // The two are different shapes: a letter spacing takes no percentage.
    expect(styleNode('letterSpacing').$ref).toBe('#/$defs/SpacingLength');
    expect(styleNode('fontSize').anyOf?.[0].$ref).toBe('#/$defs/Length');
  });

  it('knows a length by its units, not by a name or by its two forms', () => {
    const oneOf = [{ type: 'number' }, { type: 'string', pattern: 'pt$' }];
    expect(spec({ oneOf, minimum: 1, 'x-shojiku-units': ['pt'] })).toEqual({
      kind: 'length',
      bounds: { minimum: 1, exclusiveMinimum: undefined, maximum: undefined },
      units: ['pt'],
    });
    expect(spec({ oneOf })).toEqual({ kind: 'opaque' });
    // A caller that edits lengths itself still gets the name.
    expect(fieldSpec({ $ref: '#/$defs/Length' }, new Set(['Length']))).toEqual({
      kind: 'composite',
      name: 'Length',
    });
  });

  it('reads a number with its bounds, an integer as a number, and a fraction as percent', () => {
    expect(spec(styleNode('lineHeight'))).toEqual({
      kind: 'number',
      bounds: { minimum: undefined, exclusiveMinimum: 0, maximum: 1000 },
    });
    expect(spec(def('Schema').properties.maxItems)).toEqual({
      kind: 'number',
      bounds: { minimum: 0, exclusiveMinimum: undefined, maximum: undefined },
    });
    expect(spec(styleNode('opacity'))).toEqual({ kind: 'percent' });
    expect(spec(def('LineStyle').properties.opacity)).toEqual({ kind: 'percent' });
    // Positive control: a number the marker does not name stays a number.
    expect(spec(def('LineStyle').properties.width).kind).toBe('number');
  });

  it('reads a number of points with its unit, and any other number without one', () => {
    const points = (bounds: object) => ({ kind: 'number', bounds, unit: 'pt' });
    const open = { minimum: undefined, exclusiveMinimum: undefined, maximum: undefined };
    expect(spec(def('Points'))).toEqual(points(open));
    expect(spec(def('Band').properties.height)).toEqual(points(open));
    expect(spec(def('AnchorOffset').properties.x)).toEqual(points(open));
    expect(spec(def('AnchorOffset').properties.y)).toEqual(points(open));
    expect(spec(itemBranch('table')?.properties.cellPadding as CatalogNode)).toEqual(
      points({ ...open, minimum: 0 }),
    );
    expect(spec(def('LineStyle').properties.width)).toEqual(
      points({ minimum: 0, exclusiveMinimum: undefined, maximum: 1000 }),
    );
    expect(spec(styleNode('lineHeight'))).not.toHaveProperty('unit');
    expect(spec(def('OptBox').properties.flexGrow)).not.toHaveProperty('unit');
    expect(spec({ type: 'number', 'x-shojiku-value-kind': 'nope' })).not.toHaveProperty('unit');
  });

  it('reads padding and a page margin as sides of points, and a margin as before', () => {
    const bounds = { minimum: 0, exclusiveMinimum: undefined, maximum: 1_000_000 };
    const inset = { kind: 'sides', scalar: { kind: 'number', bounds, unit: 'pt' } };
    expect(spec(def('OptBox').properties.padding)).toEqual(inset);
    expect(spec(def('PageSpec').properties.margin)).toEqual(inset);
    // A side is a choice of a length and null, and reads as the length.
    const sides = def('InsetSpec').oneOf?.[1].properties;
    expect(sides?.top.anyOf).toEqual([{ $ref: '#/$defs/Length' }, { type: 'null' }]);
    expect(spec(sides?.top as CatalogNode)).toEqual({
      kind: 'length',
      bounds,
      units: ['pt', 'mm', 'cm', 'in', 'em', 'rem', '%'],
    });
    // A margin's map is a shape of its own, which no field edits.
    expect(spec(def('OptBox').properties.margin)).toEqual({ kind: 'opaque' });
  });

  it('reads each side of a custom page size as a length', () => {
    const size = def('PageSize').oneOf?.[1].properties;
    expect(spec(size?.w as CatalogNode)).toEqual({
      kind: 'length',
      bounds: { minimum: undefined, exclusiveMinimum: 0, maximum: 14_400 },
      units: ['pt', 'mm', 'cm', 'in'],
    });
    expect(size?.w.$ref).toBe('#/$defs/PageLength');
  });

  it('reads a boolean', () => {
    expect(spec(itemBranch('table')?.properties.repeatHeader as CatalogNode)).toEqual({
      kind: 'boolean',
    });
  });

  it('reads a colour-marked string as color, and an unmarked string as text', () => {
    expect(spec(styleNode('color'))).toEqual({ kind: 'color' });
    expect(spec(styleNode('backgroundColor'))).toEqual({ kind: 'color' });
    expect(spec(def('LineStyle').properties.color)).toEqual({ kind: 'color' });
    // Positive control: the same `type: [string, null]` with no marker.
    expect(spec(itemBranch('list')?.properties.overflowText as CatalogNode)).toEqual({
      kind: 'text',
    });
  });

  it('reads a ref-marked string as ref, naming what it refers to', () => {
    expect(spec(def('Binding').properties.key)).toEqual({ kind: 'ref', ref: 'dataKey' });
    expect(spec(def('Binding').properties.format)).toEqual({ kind: 'ref', ref: 'format' });
    expect(spec(styleNode('fontFamily'))).toEqual({ kind: 'ref', ref: 'font' });
  });

  it('reads a scalar-or-per-side union as sides, with the scalar arm kind and the key bounds', () => {
    expect(spec(styleNode('borderColor'))).toEqual({ kind: 'sides', scalar: { kind: 'color' } });
    expect(spec(styleNode('borderStyle'))).toEqual({
      kind: 'sides',
      scalar: {
        kind: 'enum',
        choice: 'BorderStyleKind',
        values: expect.arrayContaining(['solid', 'double', 'dashed', 'dotted']),
      },
    });
    expect(spec(styleNode('borderWidth'))).toEqual({
      kind: 'sides',
      scalar: {
        kind: 'number',
        bounds: { minimum: 0, exclusiveMinimum: undefined, maximum: 1000 },
        unit: 'pt',
      },
    });
  });

  it('stops at a $ref the caller names as a composite, and only then', () => {
    expect(spec(styleNode('textDecoration'))).toEqual({
      kind: 'composite',
      name: 'TextDecoration',
    });
    expect(spec(styleNode('textCombineUpright'))).toEqual({
      kind: 'composite',
      name: 'TextCombineUpright',
    });
    // Unnamed, the same nodes read by shape: a five-value enum, and an
    // enum-or-object union no generic control edits.
    expect(fieldSpec(styleNode('textDecoration'), NONE).kind).toBe('enum');
    expect(fieldSpec(styleNode('textCombineUpright'), NONE)).toEqual({ kind: 'opaque' });
    // An editor registry keyed by $defs name serves as the name set.
    const registry = new Map([['TextDecoration', 'editor']]);
    expect(fieldSpec(styleNode('textDecoration'), registry).kind).toBe('composite');
  });

  it('reads a map of named entries as map, with each entry field read in turn', () => {
    const bindings = spec(itemBranch('list')?.properties.bindings as CatalogNode);
    expect(bindings.kind).toBe('map');
    expect(entryField(bindings, 'key')).toEqual({
      key: 'key',
      spec: { kind: 'ref', ref: 'dataKey' },
      needs: [],
      required: true,
      initial: undefined,
      condition: undefined,
      inert: [],
      below: [],
    });
    expect(entryField(bindings, 'placeholder')).toEqual({
      key: 'placeholder',
      spec: { kind: 'text' },
      needs: ['binding.placeholder'],
      required: false,
      initial: undefined,
      condition: undefined,
      inert: [],
      below: [],
    });
    expect(entryField(bindings, 'scope')?.spec).toEqual({
      kind: 'enum',
      choice: 'BindingScope',
      values: expect.arrayContaining(['element', 'document']),
    });
    expect(entryField(bindings, 'format')?.spec).toEqual({ kind: 'ref', ref: 'format' });
    // The named-style registry is a map too, of every Style key.
    const styles = spec(def('Template').properties.styles);
    expect(styles.kind === 'map' && styles.entry.map(({ key }) => key)).toEqual(
      Object.keys(defs().Style.properties),
    );
  });

  it('reads a fixed-key object, an array and an untyped node as opaque', () => {
    expect(spec({ $ref: '#/$defs/PageSpec' })).toEqual({ kind: 'opaque' });
    expect(spec(itemBranch('list')?.properties.styleNames as CatalogNode)).toEqual({
      kind: 'opaque',
    });
    expect(spec(def('Schema').properties.example)).toEqual({ kind: 'opaque' });
    // A union with two non-null arms (a format name or an inline format).
    expect(spec({ $ref: '#/$defs/FormatRef' })).toEqual({ kind: 'opaque' });
  });

  it('ends a recursive map chain as opaque at the depth cap', () => {
    // A data definition's `properties` maps names to definitions, whose own
    // `properties` map does the same, without end.
    let current = spec(def('Definitions').properties.properties);
    let maps = 0;
    while (current.kind === 'map') {
      maps += 1;
      current = (entryField(current, 'properties') as CatalogField).spec;
    }
    expect(maps).toBe(MAX_SPEC_DEPTH + 1);
    expect(current).toEqual({ kind: 'opaque' });
  });

  it('counts every wrapper toward the depth cap', () => {
    const sidesOf = (scalar: CatalogNode): CatalogNode => ({
      oneOf: [scalar, { type: 'object', properties: { top: {}, right: {}, bottom: {}, left: {} } }],
    });
    // `count` nullable wrappers put the node inside them at depth `count`.
    const nullable = (node: CatalogNode, count: number): CatalogNode =>
      count === 0 ? node : nullable({ anyOf: [node, { type: 'null' }] }, count - 1);
    expect(spec(nullable({ type: 'string' }, MAX_SPEC_DEPTH))).toEqual({ kind: 'text' });
    expect(spec(nullable({ type: 'string' }, MAX_SPEC_DEPTH + 1))).toEqual({ kind: 'opaque' });
    // So does the choice of a number and a text.
    const either: CatalogNode = { anyOf: [{ type: 'number' }, { type: 'string' }] };
    expect(spec(nullable(either, MAX_SPEC_DEPTH - 1))).toEqual({ kind: 'text' });
    expect(spec(nullable(either, MAX_SPEC_DEPTH))).toEqual({ kind: 'opaque' });
    // A $ref target sits one deeper than the $ref.
    const kind = { $ref: '#/$defs/BorderStyleKind' };
    expect(spec(nullable(kind, MAX_SPEC_DEPTH - 1)).kind).toBe('enum');
    expect(spec(nullable(kind, MAX_SPEC_DEPTH))).toEqual({ kind: 'opaque' });
    // So does a sides union's scalar arm.
    const sides = sidesOf({ type: 'string' });
    expect(spec(nullable(sides, MAX_SPEC_DEPTH - 1))).toEqual({
      kind: 'sides',
      scalar: { kind: 'text' },
    });
    expect(spec(nullable(sides, MAX_SPEC_DEPTH))).toEqual({
      kind: 'sides',
      scalar: { kind: 'opaque' },
    });
  });

  it('reads the shapes the catalog does not write as opaque', () => {
    const opaque = { kind: 'opaque' };
    // References that leave $defs or name nothing there.
    expect(spec({ $ref: 'other.json#/Style' })).toEqual(opaque);
    expect(spec({ $ref: '#/$defs/Nope' })).toEqual(opaque);
    expect(spec({ $ref: '#/$defs/toString' })).toEqual(opaque);
    // A non-string or empty enum, a one-arm union, a type list with two
    // non-null types.
    expect(spec({ enum: [1, 2] })).toEqual(opaque);
    expect(spec({ enum: [] })).toEqual(opaque);
    expect(spec({ oneOf: [] })).toEqual(opaque);
    expect(spec({ oneOf: [{ type: 'number' }] })).toEqual(opaque);
    expect(spec({ type: ['string', 'number'] })).toEqual(opaque);
    // Maps whose entries are not objects of named keys.
    expect(spec({ type: 'object' })).toEqual(opaque);
    expect(spec({ type: 'object', additionalProperties: { $ref: '#/$defs/Nope' } })).toEqual(
      opaque,
    );
    expect(spec({ type: 'object', additionalProperties: { $ref: '#/$defs/Length' } })).toEqual(
      opaque,
    );
    // An inline entry object reads like a referenced one.
    expect(
      spec({
        type: 'object',
        additionalProperties: { type: 'object', properties: { note: { type: 'string' } } },
      }),
    ).toEqual({
      kind: 'map',
      entry: [
        {
          key: 'note',
          spec: { kind: 'text' },
          needs: [],
          required: false,
          initial: undefined,
          condition: undefined,
          inert: [],
          below: [],
        },
      ],
    });
  });
});
