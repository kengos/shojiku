// The spelling of an item list's path: the `.items` list an owner (a section, a
// container, a cell, a card) holds its children in, and the owner's path
// derived from a list's path or a child's path. These functions read a path's
// SPELLING only, never the document — whether the owner exists, or may receive
// an item, is the caller's question (`canvas/dnd`).

import { seqPosition } from './reorder';

const ITEMS_SUFFIX = '.items';

/** The path of the item list `owner` holds its children in. */
export function itemsOf(owner: string): string {
  return `${owner}${ITEMS_SUFFIX}`;
}

/** The owner of the item list at `seqPath` (`sections.body.items` →
 * `sections.body`), or `null` when `seqPath` is not an `.items` list (a table's
 * `columns`). The inverse of `itemsOf`. */
export function itemsOwner(seqPath: string): string | null {
  return seqPath.endsWith(ITEMS_SUFFIX) ? seqPath.slice(0, -ITEMS_SUFFIX.length) : null;
}

/** Where an item sits: the owner, the owner's item list, and the item's index
 * in that list. */
export interface ItemPosition {
  readonly owner: string;
  readonly parent: string;
  readonly index: number;
}

/** The position of the item at `path`, or `null` when the path is not an entry
 * of an `.items` list (a section root, a `columns[n]`). */
export function itemPosition(path: string): ItemPosition | null {
  const position = seqPosition(path);
  if (position === null) {
    return null;
  }
  const owner = itemsOwner(position.parent);
  return owner === null ? null : { owner, parent: position.parent, index: position.index };
}

/** The owner of the item at `path` (`…items[0].items[2]` → `…items[0]`;
 * `sections.body.items[3]` → `sections.body`), or `null` where `itemPosition`
 * answers `null`. */
export function ownerPathOf(path: string): string | null {
  return itemPosition(path)?.owner ?? null;
}
