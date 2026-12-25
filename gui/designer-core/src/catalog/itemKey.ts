// What the key catalog says about one key of an item type's own object (`box`,
// `link`, `styleNames`), as opposed to a key inside its `style:`.

import { itemBranch } from './defs';

export interface ItemKeyFacts {
  /** Whether the item is invalid without the key. */
  readonly required: boolean;
}

/** The engine's facts for `key` on an item of `type`; `undefined` when the type
 * does not take the key, and for a type the catalog does not know. */
export function itemKeyFacts(type: string, key: string): ItemKeyFacts | undefined {
  const branch = itemBranch(type);
  return branch !== undefined && Object.hasOwn(branch.properties, key)
    ? { required: branch.required?.includes(key) === true }
    : undefined;
}
