// What a `char_grid`'s text rows read beside the cascade: whether its lines run
// vertically. Framework-free; the text section renders over it.

import { inertValues, type ReadFn } from '@shojiku/designer-core';
import type { EffectiveValue } from '../toolbar/effective';
import { readCharGrid } from './charGrid';

const CHAR_GRID = { kind: 'itemStyle', type: 'char_grid' } as const;

/** What a char_grid's tate-chu-yoko row says it inherits. The grid reads the
 * key through the cascade but combines digit runs only, so an inherited `all`
 * does nothing there (`inertValues`) and is shown as no value.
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
