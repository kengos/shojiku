// What the key catalog says about one key of an item type's own object (`box`,
// `link`, `styleNames`), as opposed to a key inside its `style:`.

import { type CatalogNode, isRequired, itemBranch, ownEntry } from './defs';

export interface ItemKeyFacts {
  /** Whether the item is invalid without the key. */
  readonly required: boolean;
  /** The capabilities an engine must have to take the key there. */
  readonly needs: readonly string[];
}

/** The engine's facts for `key` on an item of `type`; `undefined` when the type
 * does not take the key, and for a type the catalog does not know. */
export function itemKeyFacts(type: string, key: string): ItemKeyFacts | undefined {
  const branch = itemBranch(type);
  const node = ownEntry<CatalogNode>(branch?.properties, key);
  if (branch === undefined || node === undefined) {
    return undefined;
  }
  const capability = node['x-shojiku-capability'];
  return {
    required: isRequired(branch, key),
    needs: capability === undefined ? [] : [capability],
  };
}
