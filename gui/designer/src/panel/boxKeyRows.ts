// The rows of the keys of an item's `box` (`schema/keyRowList.ts`): which of them
// stand in its size limits, and which of those do nothing where the item is.

import type { KeyRowChoice, KeyTarget } from './schema/keyRowList';

/** The `box` of the item at `path`; the first edit makes the map. */
export function boxTarget(path: string): KeyTarget {
  return { surface: { kind: 'shape', shape: 'OptBox' }, path, base: ['box'] };
}

/** The least and the greatest size of the item at `path`. `horizontalOnly`
 * (`edgeRules.ts`): a table there goes on over the pages, so no height holds it. */
export function sizeLimitRows(
  path: string,
  horizontalOnly: boolean,
): KeyRowChoice & { readonly section: string } {
  return {
    target: boxTarget(path),
    section: 'limits',
    notOffered: horizontalOnly ? ['minHeight', 'maxHeight'] : [],
  };
}
