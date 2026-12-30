// What the key catalog says a key means when nothing authors it, for any shape
// of the catalog. Beside the shapes, the places that start a style key somewhere
// other than its value in `Style`: an item type and a text's circled `mark:`.

import { defs, itemBranch, ownEntry } from './defs';
import { keyNode } from './keyNode';
import { type StyleSurface, styleShape, surfaceNodes } from './styleSurface';

/** The value `key` of `shape` takes when nothing authors it, in its wire form;
 * `undefined` where the engine works it out from something else, and for a
 * shape or a key the catalog does not have. */
export function keyInitial(shape: string, key: string): unknown {
  return keyNode(shape, key)?.['x-shojiku-initial'];
}

/** Where an item of `type` starts a style key somewhere other than its root
 * initial value (a form mark's 1 pt outline, a table's middle-aligned cells).
 * A `null` value means the item derives it (a char_grid sizes its glyphs from
 * the cell). */
export function itemInitialOverrides(type: string): Readonly<Record<string, unknown>> {
  return itemBranch(type)?.['x-shojiku-initial-overrides'] ?? {};
}

/** The value the style key `key` starts at on `surface`: the surface's own where
 * it has one (`undefined` where it works the value out itself), else the one the
 * key's shape gives. `undefined` also for a key the shape does not have. */
export function surfaceInitial(surface: StyleSurface, key: string): unknown {
  const own = surfaceNodes(surface)
    .map((node) => ownEntry(node['x-shojiku-initial-overrides'], key))
    .find((value) => value !== undefined);
  return own === undefined
    ? ownEntry(styleShape(surface).properties, key)?.['x-shojiku-initial']
    : (own ?? undefined);
}

/** `surfaceInitial` of an item of `type`. An empty or unknown `type` answers with
 * `Style`'s. */
export function itemStyleInitial(type: string, key: string): unknown {
  return surfaceInitial({ kind: 'itemStyle', type }, key);
}

/** The value a key of a `line`'s own `style:` shape takes when nothing authors
 * it; `undefined` for a key the shape does not have. */
export function lineStyleInitial(key: string): unknown {
  return keyInitial('LineStyle', key);
}

/** Where a text item's circled `mark:` starts a style key somewhere other than
 * its root initial value (its 1 pt outline). */
export function textMarkInitialOverrides(): Readonly<Record<string, unknown>> {
  return defs().TextMark['x-shojiku-initial-overrides'];
}
