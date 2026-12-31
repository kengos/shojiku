// The rows of the keys of an item's `box` (`schema/keyRowList.ts`): which of them
// stand in its size limits, and which of those do nothing where the item is.

import { requiresBox } from './itemView';
import type { KeyRowChoice, KeyTarget } from './schema/keyRowList';

/** The `box` of the item of `type` at `path`; the first edit makes the map. */
export function boxTarget(path: string, type: string): KeyTarget {
  return {
    surface: { kind: 'shape', shape: 'OptBox' },
    path,
    base: ['box'],
    required: requiresBox(type),
  };
}

/** The least and the greatest size in the box `target`. `horizontalOnly`
 * (`edgeRules.ts`): a table there goes on over the pages, so no height holds it. */
export function sizeLimitRows(
  target: KeyTarget,
  horizontalOnly: boolean,
): KeyRowChoice & { readonly section: string } {
  return {
    target,
    section: 'limits',
    notOffered: horizontalOnly ? ['minHeight', 'maxHeight'] : [],
  };
}
