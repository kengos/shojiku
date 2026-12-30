// Where the engine looks a style key up next, for each place a `style:` is
// written (`x-shojiku-style-below`). The answer names layers; which part of a
// document a name stands for is the caller's to know.

import { type Below, ownEntry } from './defs';
import { type StyleSurface, surfaceNodes } from './styleSurface';

/** Where `key` in the `style:` of `surface` is looked up after the place's own
 * `styleNames`, a row for each part that reads it. Empty where the initial value
 * comes next, and for a key the surface does not take. */
export function styleKeyBelow(surface: StyleSurface, key: string): readonly Below[] {
  return surfaceNodes(surface).flatMap(
    (node) => ownEntry(node['x-shojiku-style-below'], key) ?? [],
  );
}
