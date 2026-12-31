// The key catalog as another engine release would write it: a suite changes what
// a keyword says, or adds a key to a shape, and every read of the catalog
// follows, so a control that keeps a number of its own shows. Only a value the
// catalog already states can be changed, and only a keyword or a key it does not
// have can be added, which keeps a misspelled place from testing nothing.
//
// Suite substrate, not product code (coverage-excluded like the rest of
// `testkit/`).

import document from '../../../../engine/authoring/reference/catalog.schema.json';

type Node = Record<string, unknown>;
type Branches = readonly {
  readonly properties: { readonly type: { readonly const: string } };
}[];

const undo: (() => void)[] = [];

/** One step down: a key of a map, or the branch of a list at that index or with that
 * `type:`. */
function child(node: unknown, step: string): unknown {
  return Array.isArray(node)
    ? ((node as Branches)[Number(step)] ??
        (node as Branches).find((branch) => branch.properties.type.const === step))
    : (node as Node | undefined)?.[step];
}

/** The node of an item type's own key: `itemKey('text', 'spans')`. */
export function itemKey(type: string, key: string): readonly string[] {
  return ['Item', 'oneOf', type, 'properties', key];
}

/** The node of a key of a shape: `shapeKey('RowSpec', 'height')`. */
export function shapeKey(shape: string, key: string): readonly string[] {
  return [shape, 'properties', key];
}

/** Makes the keyword `word` of the node at `place` say `value`, until
 * `restoreCatalog`. */
export function releaseCatalog(place: readonly string[], word: string, value: unknown): void {
  const node = place.reduce<unknown>(child, document.$defs) as Node | undefined;
  if (node === undefined || !Object.hasOwn(node, word)) {
    throw new Error(`the catalog states no ${word} at ${place.join('.')}`);
  }
  const before = node[word];
  undo.push(() => {
    node[word] = before;
  });
  node[word] = value;
}

/** Gives the node at `place` the keyword `word`, which it does not have, until
 * `restoreCatalog`: a key that a release puts behind a capability, say. */
export function stateInCatalog(place: readonly string[], word: string, value: unknown): void {
  const node = place.reduce<unknown>(child, document.$defs) as Node | undefined;
  if (node === undefined || Object.hasOwn(node, word)) {
    throw new Error(`the catalog has no node without ${word} at ${place.join('.')}`);
  }
  undo.push(() => {
    delete node[word];
  });
  node[word] = value;
}

/** The place of an item type: `itemShape('text')`. */
export function itemShape(type: string): readonly string[] {
  return ['Item', 'oneOf', type];
}

/** Gives the shape at `place` (`itemShape('text')`, `['RowSpec']`) the key `key`
 * with the node `node`, until `restoreCatalog`. */
export function addCatalogKey(place: readonly string[], key: string, node: Node): void {
  const shape = place.reduce<unknown>(child, document.$defs) as Node | undefined;
  const keys = shape?.properties as Node | undefined;
  if (keys === undefined || Object.hasOwn(keys, key)) {
    throw new Error(`the catalog has no shape without ${key} at ${place.join('.')}`);
  }
  undo.push(() => {
    delete keys[key];
  });
  keys[key] = node;
}

/** Puts the catalog back; for `afterEach`. */
export function restoreCatalog(): void {
  for (const back of undo.splice(0).reverse()) {
    back();
  }
}
