// Which object of the document the rows and the fields of its keys edit. A file with no
// component behind it: what a move on the canvas writes names a box this way too, and
// what the canvas draws has to stay apart from the panel's components.

import type { CatalogSurface, StyleSurface } from '@shojiku/designer-core';

/** The object: `base` are the keys from the node at `path` down to
 * it (`['row']` under a table), none for that node itself. An object of the
 * document itself (`['page']`) has no `path`, since no path names the root: its
 * keys start there, and an edit makes the maps on the way. */
export type KeyTarget = {
  readonly surface: Exclude<CatalogSurface, StyleSurface>;
  /** The capabilities an engine must have to take the object there; each of its keys
   * needs them too. */
  readonly needs?: readonly string[];
} & (
  | {
      readonly path: string;
      readonly base: readonly string[];
      /** The document does not parse without the object. */
      readonly required?: boolean;
    }
  | {
      readonly path?: undefined;
      readonly base: readonly [string, ...string[]];
      readonly required?: undefined;
    }
);
