// What one band of a table is drawn with, for the pictures of it: its text and
// its fill, as the page has them.

import type { CascadeContext } from '../toolbar/cascade';
import { type EffectiveValue, effectiveValueIn } from '../toolbar/effective';
import { BOLD_VALUE } from '../toolbar/model';
import { surfaceDefault } from './engineDefaults';
import { withInitial } from './valueInEffect';

/** The fill of the place `ctx` is about: what its styles give it, else what the
 * engine starts it at (a header row's gray; nothing for a body row or a column).
 * A header tinted by a named style alone paints that colour. */
export function bandFill(ctx: CascadeContext): EffectiveValue {
  const key = 'backgroundColor';
  return withInitial(effectiveValueIn(ctx, key), surfaceDefault(ctx.surface, key));
}

/** What the MINIATURE draws for one band: the effective ink, not the authored
 * one. The miniature is a figure of the PAGE, so a colour the band inherits has
 * to reach it — a fixed ink is how a dark header once rendered dark-on-dark. */
export function bandInk(ctx: CascadeContext): {
  readonly color: string;
  readonly bold: boolean;
  readonly fill: string;
} {
  return {
    color: effectiveValueIn(ctx, 'color').value,
    bold: effectiveValueIn(ctx, 'fontWeight').value === BOLD_VALUE,
    fill: effectiveValueIn(ctx, 'backgroundColor').value,
  };
}
