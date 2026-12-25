// The range the engine holds a number of points to. Outside it the engine warns
// and draws its own default, so a control clamps to the range or refuses the
// entry rather than write a value the page would not show.

import type { FieldBounds } from '@shojiku/designer-core';

/** The range of a `borderWidth`: a box's border, a form mark's outline and a
 * char_grid's ruling. */
export function borderWidthBounds(): FieldBounds {
  return { minimum: 0, maximum: 1000 };
}

/** The range of a `line`'s own `style.width`. */
export function lineWidthBounds(): FieldBounds {
  return { minimum: 0, maximum: 1000 };
}

/** The range of `letterSpacing`. */
export function letterSpacingBounds(): FieldBounds {
  return { minimum: -1000, maximum: 1000 };
}

/** `value`, or the largest one the range allows when it is past it. */
export function capped(value: number, { maximum = Number.POSITIVE_INFINITY }: FieldBounds): number {
  return Math.min(value, maximum);
}
