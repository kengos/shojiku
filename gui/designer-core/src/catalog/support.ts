// Which capabilities an engine must declare before a style key, or one value
// of a choice, has its effect. An engine without one of them refuses the
// document or draws it without the effect. These reads only name the
// capabilities; whether an engine has them is the caller's to check.

import { defNode, ownEntry } from './defs';
import { keyNode } from './keyNode';
import { type StyleSurface, styleShape, surfaceNodes } from './styleSurface';

/** The capabilities `surface` needs for `key` beyond the key's own, where it
 * came to take the key later than other surfaces did. All of them are needed.
 * Empty where the key's own capability is enough. */
export function surfaceNeeds(surface: StyleSurface, key: string): readonly string[] {
  return surfaceNodes(surface).flatMap(
    (node) => ownEntry(node['x-shojiku-style-capabilities'], key) ?? [],
  );
}

/** Every capability needed for `key` in the `style:` of `surface`: the key's
 * own, then `surfaceNeeds`. It does not say whether the surface takes the key
 * at all (`itemTakesStyle`). */
export function styleKeyNeeds(surface: StyleSurface, key: string): readonly string[] {
  const own = ownEntry(styleShape(surface).properties, key)?.['x-shojiku-capability'];
  return [...(own === undefined ? [] : [own]), ...surfaceNeeds(surface, key)];
}

/** The capabilities needed for `key` of `shape`, a name `keyBounds` takes. Empty for
 * a key as old as the shape, and for one the catalog lacks. */
export function keyNeeds(shape: string, key: string): readonly string[] {
  const need = keyNode(shape, key)?.['x-shojiku-capability'];
  return need === undefined ? [] : [need];
}

/** The capabilities needed for one `value` of the choice `choice` (a `$defs`
 * name in the catalog, as for `enumValues`), beyond those of the key that takes
 * it. Empty for a value as old as the choice, and for a name the catalog
 * lacks. */
export function valueNeeds(choice: string, value: string): readonly string[] {
  const need = ownEntry(defNode(`#/$defs/${choice}`)?.['x-shojiku-value-capabilities'], value);
  return need === undefined ? [] : [need];
}
