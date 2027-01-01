// Which maps of the catalog have the author's own names as keys, by walking the whole
// catalog: a map the engine adds to either document shows up here.

import { describe, expect, it } from 'vitest';
import { type CatalogNode, defs } from './defs';
import { isGivenName } from './givenName';

/** Every `shape.key` whose value is a map of entries by name. */
function namedMaps(): readonly string[] {
  const shapes = Object.entries(defs() as unknown as Record<string, CatalogNode>).flatMap(
    ([name, node]): [string, CatalogNode][] => [
      [name, node],
      ...(node.oneOf ?? []).map((form): [string, CatalogNode] => [
        `${name}.${form.properties?.type?.const}`,
        form,
      ]),
    ],
  );
  return shapes.flatMap(([shape, node]) =>
    Object.keys(node.properties ?? {})
      .filter((key) => isGivenName(shape, [key, 'aName']))
      .map((key) => `${shape}.${key}`),
  );
}

/** The objects anywhere in `node` that list keys by name and take entries by name too. */
function mixedObjects(node: unknown): readonly unknown[] {
  if (typeof node !== 'object' || node === null) {
    return [];
  }
  const { properties, additionalProperties } = node as CatalogNode;
  const mixed = properties !== undefined && typeof additionalProperties === 'object';
  return [...(mixed ? [node] : []), ...Object.values(node).flatMap(mixedObjects)];
}

describe('isGivenName', () => {
  it('can tell a name from a key by the object alone: none has both', () => {
    expect(mixedObjects({ a: [{ properties: {}, additionalProperties: {} }] })).toHaveLength(1);
    expect(mixedObjects(defs())).toEqual([]);
  });

  it('is true of the entries of these maps', () => {
    expect([...namedMaps()].sort()).toEqual([
      'Definitions.properties',
      'Item.char_grid.bindings',
      'Item.image.bindings',
      'Item.list.bindings',
      'Item.qr_code.bindings',
      'Item.text.bindings',
      'Schema.properties',
      'Template.formats',
      'Template.styles',
    ]);
  });

  it.each<[string, readonly string[]]>([
    ['Template', []],
    ['Template', ['styles']],
    ['Template', ['styles', 's', 'fontSize']],
    ['Template', ['nope', 's']],
    ['Template', ['constructor', 's']],
    ['Nope', ['styles', 's']],
    ['Item.nope', ['bindings', 'n']],
  ])('is false of %s %j', (shape, keys) => {
    expect(isGivenName(shape, keys)).toBe(false);
  });

  it('takes a name that is also a key of the engine', () => {
    expect(isGivenName('Definitions', ['properties', 'properties'])).toBe(true);
    expect(isGivenName('Definitions', ['properties', 'properties', 'properties'])).toBe(false);
    expect(isGivenName('Template', ['styles', 'constructor'])).toBe(true);
  });
});
