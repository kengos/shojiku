// The range the engine's key catalog holds a number of points to, and the most
// entries or characters it takes. Outside them the engine warns and draws its
// own default or drops the rest, so a control clamps to the limit or refuses the
// entry rather than write a value the page would not show.

import { type FieldBounds, keyBounds, keyLimit, maxCells } from '@shojiku/designer-core';

/** The range of a `borderWidth`: a box's border and a char_grid's ruling. */
export function borderWidthBounds(): FieldBounds {
  return keyBounds('Style', 'borderWidth');
}

/** The range of `letterSpacing`. */
export function letterSpacingBounds(): FieldBounds {
  return keyBounds('Style', 'letterSpacing');
}

/** The most entries of the list at `key` of `shape`; no end where the catalog
 * states none, here and below. */
export function mostItems(shape: string, key: string): number {
  return keyLimit(shape, key).maxItems ?? Number.POSITIVE_INFINITY;
}

/** The most entries of the map at `key` of `shape`. */
export function mostEntries(shape: string, key: string): number {
  return keyLimit(shape, key).maxProperties ?? Number.POSITIVE_INFINITY;
}

/** The most characters of the string at `key` of `shape`, counted in code
 * points, as the engine counts them. */
export function mostCharacters(shape: string, key: string): number {
  return keyLimit(shape, key).maxLength ?? Number.POSITIVE_INFINITY;
}

/** The most cells the two counts of a grid may make together. */
export function mostCells(shape: string): number {
  return maxCells(shape)?.max ?? Number.POSITIVE_INFINITY;
}

/** `value`, or the largest one the range allows when it is past it. */
export function capped(value: number, { maximum = Number.POSITIVE_INFINITY }: FieldBounds): number {
  return Math.min(value, maximum);
}
