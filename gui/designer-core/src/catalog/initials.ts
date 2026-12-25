// The value a key takes when nothing authors it, where the key catalog states it
// outside `Style`'s own keys (`styleKeyFacts` in `style.ts` reads those): what an
// item type starts a style key at, and the two shapes that stroke on their own.

import { defs, itemBranch } from './defs';

/** Where an item of `type` starts a style key somewhere other than its root
 * initial value (a form mark's 1 pt outline, a table's middle-aligned cells).
 * A `null` value means the item derives it (a char_grid sizes its glyphs from
 * the cell). */
export function itemInitialOverrides(type: string): Readonly<Record<string, unknown>> {
  return itemBranch(type)?.['x-shojiku-initial-overrides'] ?? {};
}

/** The value a key of a `line`'s own `style:` shape takes when nothing authors
 * it; `undefined` for a key the shape does not have. */
export function lineStyleInitial(key: string): unknown {
  const { properties } = defs().LineStyle;
  return Object.hasOwn(properties, key) ? properties[key]['x-shojiku-initial'] : undefined;
}

/** Where a text item's circled `mark:` starts a style key somewhere other than
 * its root initial value (its 1 pt outline). */
export function textMarkInitialOverrides(): Readonly<Record<string, unknown>> {
  return defs().TextMark['x-shojiku-initial-overrides'];
}
