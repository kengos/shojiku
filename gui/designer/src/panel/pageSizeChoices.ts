// Which paper sizes the page setup offers, and in which order. The names, and
// what each needs of the engine, come from the key catalog; the table of
// `pageSizes.ts` only knows how large a named one is.

import { offeredValues } from './engineSupport';

/** The named sizes of the `size` select, each in one place only. */
export interface PageSizeChoices {
  /** The size of the document where the engine does not have it, such as one of a
   * newer engine or a misspelled one: shown so that the select says what is
   * written. `null` where it is one of the sizes offered. */
  readonly unoffered: string | null;
  /** The usual sizes of the locale, in its order. */
  readonly preferred: readonly string[];
  readonly others: readonly string[];
}

/** The sizes for an engine with `capabilities`, where the locale prefers
 * `localeSizes`. `named` is the named size of the document, or the one a page
 * without a size gets; `null` for a custom one. */
export function pageSizeChoices(
  capabilities: readonly string[] | undefined,
  localeSizes: readonly string[],
  named: string | null,
): PageSizeChoices {
  const offered = offeredValues(capabilities, 'PageSize');
  return {
    unoffered: named === null || offered.includes(named) ? null : named,
    preferred: localeSizes.filter((name) => offered.includes(name)),
    others: offered.filter((name) => !localeSizes.includes(name)),
  };
}
