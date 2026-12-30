// What the key catalog says a key means when nothing authors it, for any shape
// of the catalog. Beside the shapes, the places that start a style key somewhere
// other than its value in `Style`: an item type and a text's circled `mark:`.

import { defs, itemBranch } from './defs';
import { keyNode } from './keyNode';
import { styleKeyFacts } from './style';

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

/** The value an item of `type` starts the style key `key` at: the type's own
 * where it has one (`undefined` where the item works it out itself), else the
 * key's initial value in `Style`. `undefined` also for a key `Style` does not
 * have. An empty or unknown `type` answers with `Style`'s. */
export function itemStyleInitial(type: string, key: string): unknown {
  const own = itemInitialOverrides(type);
  return Object.hasOwn(own, key) ? (own[key] ?? undefined) : styleKeyFacts(key)?.initial;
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
