// The rows of the keys of an item's `box` (`schema/keyRowList.ts`): which of them
// stand in its size limits, and which of those do nothing where the item is.

import type { KeyRowChoice } from './schema/keyRowList';
import type { KeyTarget } from './schema/keyTarget';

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
