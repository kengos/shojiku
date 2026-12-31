// The units the key catalog lets a length be written in, for any shape of the
// catalog.

import { keyNode, shapeNode, statedAt } from './keyNode';

/** The units a length at `key` of `shape` can be written in, in the catalog's
 * order. A bare number is points and needs none. Empty for a key that takes no
 * unit, and for one the catalog lacks. */
export function keyUnits(shape: string, key: string): readonly string[] {
  return statedAt(keyNode(shape, key), 'x-shojiku-units') ?? [];
}

/** The units of a value of `shape` itself, as `shapeBounds` its range. */
export function shapeUnits(shape: string): readonly string[] {
  return statedAt(shapeNode(shape), 'x-shojiku-units') ?? [];
}
