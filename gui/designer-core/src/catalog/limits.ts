// The ranges and counts the key catalog holds a value to, for any shape of the
// catalog.

import type { CatalogNode } from './defs';
import type { FieldBounds } from './fieldKinds';
import { keyNode, shapeNode, statedAt } from './keyNode';

/** The range a number at `key` of `shape` is held to (on the resolved pt for a
 * length): the engine refuses a value outside it, or draws another in its
 * place. An end the catalog does not state is `undefined`. */
export function keyBounds(shape: string, key: string): FieldBounds {
  return boundsOf(keyNode(shape, key));
}

/** The range of a value of `shape` itself, for a shape that is one value: an entry of
 * a list (`GridTrack`). */
export function shapeBounds(shape: string): FieldBounds {
  return boundsOf(shapeNode(shape));
}

function boundsOf(node: CatalogNode | undefined): FieldBounds {
  return {
    minimum: statedAt(node, 'minimum'),
    exclusiveMinimum: statedAt(node, 'exclusiveMinimum'),
    maximum: statedAt(node, 'maximum'),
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
    maxItems: statedAt(node, 'maxItems'),
    maxLength: statedAt(node, 'maxLength'),
    maxProperties: statedAt(node, 'maxProperties'),
  };
}

/** The two counts of a grid that are held together, by key, and the most their
 * product may be; `undefined` for a shape with no such pair. */
export function maxCells(
  shape: string,
): { readonly keys: readonly string[]; readonly max: number } | undefined {
  return shapeNode(shape)?.['x-shojiku-max-cells'];
}
