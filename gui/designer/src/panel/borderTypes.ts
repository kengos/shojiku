// What a border IS, as the panel and the toolbar speak of it: which item types
// get a border box at all, which style keys the border editor edits, the
// editor-local "pen", and the resolved views the read side produces. It reads
// and writes nothing — every border module plus the decoration tab, the item
// panel, the line-style editor and the format toolbar import their vocabulary
// from here.

import { itemTakesStyle } from '@shojiku/designer-core';
import type { SideMap } from './borderSides';
import { hasCapability } from './itemPanelProps';

/** Whether the editor decorates the item's own border box and fill: true for
 * every type the engine draws a border box for. The decoration tab's
 * fill-and-border section and the toolbar's border and fill controls ask this.
 *
 * `borderStyle` is the key that tells a border box apart. The two form marks
 * (`MARK_TYPES`) and a `char_grid` take `borderWidth` as well, but stroke one
 * closed path or the grid's ruling with it, and take no `borderStyle`; each has
 * its own editor. A `line` strokes with its own shape (`LineStyleEditor`), and a
 * `repeat` or `repeat_flow` takes no `style:` (its look is its frame's). */
export function hasBorderBox(type: string): boolean {
  return itemTakesStyle(type, 'borderStyle');
}

/** The style keys the border editor edits on this engine, its corners aside;
 * none where the engine has no border. An engine without line types has no
 * control for them in the editor. */
export function borderEditorKeys(capabilities: readonly string[] | undefined): readonly string[] {
  if (!hasCapability(capabilities, 'style.border')) {
    return [];
  }
  const line = ['borderWidth', 'borderColor'];
  return hasCapability(capabilities, 'style.borderStyle') ? [...line, 'borderStyle'] : line;
}

/** Where an effective border property resolves from (a subset of the general
 * cascade — borders are non-inherited, so never `inherited`/`default`). */
export type BorderOrigin = 'own' | 'style' | 'unset';

/** The "pen": what an edge click / preset applies. `color: ''` = the engine
 * default (black); `style: 'solid'` authors nothing (the default). Editor-local
 * state, never persisted. */
export interface Pen {
  readonly width: number;
  readonly color: string;
  readonly style: string;
}

/** The pen a border editor starts with. */
export const FIRST_PEN: Pen = { width: 1, color: '', style: 'solid' };

/** One resolved border property: the effective per-side values (for the
 * diagram), its origin, and the raw own form + below-own cascade (for writes). */
export interface BorderProp<T> {
  readonly effective: SideMap<T>;
  readonly origin: BorderOrigin;
  /** The winning named style when `origin` is `'style'`, else `''`. */
  readonly styleName: string;
  /** The item's own raw wire value (`undefined` = absent). */
  readonly ownRaw: unknown;
  readonly ownPresent: boolean;
  /** The below-own (named-style) per-side value — the override baseline. */
  readonly cascade: SideMap<T>;
}

export interface BorderView {
  readonly width: BorderProp<number>;
  readonly color: BorderProp<string>;
  readonly style: BorderProp<string>;
}

/** `borderRadius` resolved through the same cascade as the per-side keys, but
 * kept as ONE authored string. The AUTHORED FORM is what the field shows and
 * writes back: `50%` must round-trip as `50%`, never be re-expressed in pt
 * (a unit rewrite on a mere tab-through is a silent 25× change of geometry). */
export interface RadiusView {
  /** The cascade-effective authored value (`''` = square corners). */
  readonly effective: string;
  readonly origin: BorderOrigin;
  /** The winning named style when `origin` is `'style'`, else `''`. */
  readonly styleName: string;
  readonly ownPresent: boolean;
}
