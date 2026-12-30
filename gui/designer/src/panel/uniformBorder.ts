// How the engine reads the border of a `char_grid`, whose ruling is one line
// drawn many times and not the four sides of a box
// (`engine/layout/src/engine/char_grid.rs`): the width is the one value, or the
// TOP side of a value by side, and `styleNames` and the item's own style are all
// that is searched.
//
// Both facts are load-bearing for what a control may author:
//
//   * a per-side MAP silently collapses to its TOP side. Reading through the
//     generic cascade instead would flatten a map to unset and report a set
//     ruling as blank.
//   * the resolution is by key PRESENCE, not by whether a value happens to
//     display as something: an item authoring `borderWidth: { bottom: 1 }` over
//     a style's `borderWidth: 2` strokes at ZERO (the top side is unset), while
//     a display-based fallthrough would show `2` and name the style — the panel
//     contradicting the canvas beside it. A key with nothing after it is not
//     present.
//
// What an absent key means is not decided here: the caller states it. Nor is the
// `MAX_STYLE_NAMES` (16) window: `resolveUniform` applies none, so "later name
// wins" is really "later of however many the engine reads".

import { namedValue, ownValue, styledNode } from '../toolbar/styledNode';
import { record } from '../wire/record';
import { display } from './itemView';

/** Where a uniform border value came from. */
export interface UniformBorderValue {
  /** The value as the engine reads it (`''` = unset). */
  readonly value: string;
  /** The named style that supplied it, so a control can say it is not the
   * item's own. `null` when the item authors it, or when nothing does. */
  readonly styleName: string | null;
}

/** A `borderWidth`/`borderColor` value as the engine reads it: a scalar outright,
 * or a per-side map's TOP side. Anything else is unset.
 *
 * A map with no `top` therefore reads as `''` — which is the truth about what is
 * drawn (`sides()` gives an unset side `0.0`) but is NOT the same thing as the key
 * being absent. Which layer wins is decided before this runs. */
export function topSide(raw: unknown): string {
  const asMap = record(raw);
  return asMap === undefined ? display(raw) : display(asMap.top);
}

/** Resolves one uniform-border key against an item and the style registry, the
 * way the engine's `authored()` does: the item's own value of ANY shape wins, and
 * only if the key is absent are the named styles consulted. */
export function resolveUniform(
  item: Record<string, unknown>,
  registry: Record<string, unknown>,
  key: string,
): UniformBorderValue {
  const node = styledNode(item);
  const own = ownValue(node, key);
  if (own !== undefined) {
    return { value: topSide(own), styleName: null };
  }
  const found = namedValue(node, registry, key);
  return found === null
    ? { value: '', styleName: null }
    : { value: topSide(found.raw), styleName: found.styleName };
}
