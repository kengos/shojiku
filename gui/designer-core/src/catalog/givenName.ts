// Which keys of a document are names its author gave (a named style, a named format, a
// data item, a declaration of an item's `bindings`) and not keys of the engine's: the
// catalog lists no such key, and says of the map it is in only what each entry holds.

import { ownEntry } from './defs';
import { referred, shapeNode } from './keyNode';

/** Whether the last of `keys`, followed from an object of `shape` (a name `keyBounds`
 * takes), is a name the author gave. Not for a key the catalog does not know. */
export function isGivenName(shape: string, keys: readonly string[]): boolean {
  let node = referred(shapeNode(shape));
  let given = false;
  for (const key of keys) {
    // An object of the catalog has keys of the engine's or entries by name, never both.
    const entry = node?.additionalProperties;
    const named = typeof entry === 'object';
    given = named;
    node = referred(named ? entry : ownEntry(node?.properties, key));
  }
  return given;
}
