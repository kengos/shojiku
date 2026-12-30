// Where a style key an item type takes has no effect, or a smaller one: the
// catalog's narrowing keywords, answered as they are written. Whether a
// condition holds for one item is the caller's to decide, since that depends on
// the document.

import { ownEntry, type StyleKeyCondition } from './defs';
import { type StyleSurface, styleShape, surfaceNodes } from './styleSurface';

/** What must hold for `key` in the `style:` of `surface` to do anything;
 * `undefined` where it always does something. The writing mode named is the one
 * the text ends up with. For a `char_grid` that is its own `writingMode` key,
 * and for a span its text's. On a surface that also reaches what it holds (a
 * container, a table), the text inside may run another way, so the surface's
 * own mode does not settle it. It does not say whether the surface takes the key
 * at all (`itemTakesStyle`). */
export function styleKeyCondition(
  surface: StyleSurface,
  key: string,
): StyleKeyCondition | undefined {
  const here = surfaceNodes(surface).flatMap(
    (node) => ownEntry(node['x-shojiku-style-effective-when'], key) ?? [],
  );
  return here[0] ?? ownEntry(styleShape(surface).properties, key)?.['x-shojiku-effective-when'];
}

/** The values of `key` that `surface` draws like the key's initial value. One
 * still replaces an inherited value. */
export function inertValues(surface: StyleSurface, key: string): readonly string[] {
  return surfaceNodes(surface).flatMap(
    (node) => ownEntry(node['x-shojiku-inert-values'], key) ?? [],
  );
}

/** The style keys that reach only the fill and border of `surface`, not what it
 * holds. */
export function decorationOnly(surface: StyleSurface): readonly string[] {
  return surfaceNodes(surface).flatMap((node) => node['x-shojiku-decoration-only'] ?? []);
}

/** The inherited style keys that `surface` reads from its own `styleNames` and
 * `style` alone. */
export function notInherited(surface: StyleSurface): readonly string[] {
  return surfaceNodes(surface).flatMap((node) => node['x-shojiku-not-inherited'] ?? []);
}

/** Whether `box.padding` moves nothing on `surface`. `false` also for an item
 * type that has no `box` (`itemKeyFacts`) or that the catalog does not know. */
export function ignoresPadding(surface: StyleSurface): boolean {
  return surfaceNodes(surface).some((node) => node['x-shojiku-ignores-padding'] === true);
}
