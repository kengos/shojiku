// The range the key catalog holds a number to, for any shape of the catalog.

import { boundsOf, type FieldBounds } from './fieldKinds';
import { keyNode } from './keyNode';

/** The range a number at `key` of `shape` is held to (on the resolved pt for a
 * length): the engine replaces a value outside it, with a warning. An end the
 * catalog does not state is `undefined`. */
export function keyBounds(shape: string, key: string): FieldBounds {
  return boundsOf(keyNode(shape, key) ?? {});
}
