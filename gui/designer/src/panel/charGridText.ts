// What a `char_grid`'s text rows read: the cascade context its own-layer keys
// resolve over, and whether its lines run vertically. Framework-free; the text
// section renders over it.
//
// The engine reads some of a char_grid's keys (its size and alignment) from the
// item's OWN style layers only (`notInherited`), so the panel resolves those
// without the ancestors and `defaults.style` the rest of the cascade falls to — showing
// an inherited value there would describe a page the engine does not draw.

import { inertValues, notInherited, type ReadFn } from '@shojiku/designer-core';
import type { CascadeContext } from '../toolbar/cascade';
import type { EffectiveValue } from '../toolbar/effective';
import { readCharGrid } from './charGrid';

const CHAR_GRID = { kind: 'item', type: 'char_grid' } as const;

/** `ctx` cut down to the char_grid's own layers, with no floor either: the
 * panel's hint names an engine default as coming from the document defaults,
 * which a grid never reads, so an unset row shows no hint — the select's
 * 「(default)」 row says the rest (the start of the line; the cell's size). */
export function ownLayersContext(ctx: CascadeContext): CascadeContext {
  return { ...ctx, ancestors: [], defaults: {}, floor: {} };
}

/** The cascade context each of a char_grid's text rows resolves over. */
export function charGridContextFor(ctx: CascadeContext): (key: string) => CascadeContext {
  const own = ownLayersContext(ctx);
  const ownKeys = notInherited(CHAR_GRID);
  return (key) => (ownKeys.includes(key) ? own : ctx);
}

/** What a char_grid's tate-chu-yoko row says it inherits. The grid reads the
 * key through the cascade but combines digit runs only, so an inherited `all`
 * does nothing there (`inertValues`) and is shown as no hint rather than as a value.
 * The grid's own value stays; it then hides nothing. */
export function charGridCombineHint(effective: EffectiveValue): EffectiveValue {
  const inert = inertValues(CHAR_GRID, 'textCombineUpright');
  if (!inert.includes(effective.cascade)) {
    return effective;
  }
  const below = { cascade: '', cascadeOrigin: 'unset', cascadeStyleName: '' } as const;
  return effective.own === ''
    ? { ...below, value: '', own: '', origin: 'unset', styleName: '' }
    : { ...effective, ...below };
}

/** Whether the char_grid at `path` writes its lines vertically — its own
 * `writingMode` field, not a style key. */
export function charGridVertical(read: ReadFn, path: string): boolean {
  return readCharGrid(read, path).writingMode === 'vertical_rl';
}
