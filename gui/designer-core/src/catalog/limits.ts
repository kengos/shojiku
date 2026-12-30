// The ranges and counts the key catalog holds a value to, for any shape of the
// catalog.

import { type CatalogNode, defNode } from './defs';
import type { FieldBounds } from './fieldKinds';
import { keyNode, shapeNode } from './keyNode';

/** The keywords that hold a value to a number. */
type LimitWord =
  'minimum' | 'exclusiveMinimum' | 'maximum' | 'maxItems' | 'maxLength' | 'maxProperties';

/** The number `word` gives a value of `node`: the node's own, else that of the
 * shape it refers to or of the first of its forms that has one. A list's
 * elements and a map's entries are other values, with limits of their own. */
function limitOf(node: CatalogNode | undefined, word: LimitWord): number | undefined {
  if (node === undefined || node[word] !== undefined) {
    return node?.[word];
  }
  const target = node.$ref === undefined ? undefined : defNode(node.$ref);
  return [target, ...(node.anyOf ?? []), ...(node.oneOf ?? [])]
    .map((form) => limitOf(form, word))
    .find((limit) => limit !== undefined);
}

/** The range a number at `key` of `shape` is held to (on the resolved pt for a
 * length): the engine refuses a value outside it, or draws another in its
 * place. An end the catalog does not state is `undefined`. */
export function keyBounds(shape: string, key: string): FieldBounds {
  const node = keyNode(shape, key);
  return {
    minimum: limitOf(node, 'minimum'),
    exclusiveMinimum: limitOf(node, 'exclusiveMinimum'),
    maximum: limitOf(node, 'maximum'),
  };
}

/** The most entries of the list or the map at `key` of `shape`, and the most
 * characters of its string. For a key that also takes a number (a grid's
 * `columns`), they are those of its list. One the catalog does not state is
 * `undefined`. */
export function keyLimit(
  shape: string,
  key: string,
): { readonly maxItems?: number; readonly maxLength?: number; readonly maxProperties?: number } {
  const node = keyNode(shape, key);
  return {
    maxItems: limitOf(node, 'maxItems'),
    maxLength: limitOf(node, 'maxLength'),
    maxProperties: limitOf(node, 'maxProperties'),
  };
}

/** The two counts of a grid that are held together, by key, and the most their
 * product may be; `undefined` for a shape with no such pair. */
export function maxCells(
  shape: string,
): { readonly keys: readonly string[]; readonly max: number } | undefined {
  return shapeNode(shape)?.['x-shojiku-max-cells'];
}
