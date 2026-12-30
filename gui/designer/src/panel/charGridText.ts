// What a `char_grid`'s text rows read beside the cascade: whether its lines run
// vertically. Framework-free; the text section renders over it.

import type { ReadFn } from '@shojiku/designer-core';
import { readCharGrid } from './charGrid';

/** Whether the char_grid at `path` writes its lines vertically — its own
 * `writingMode` field, not a style key. */
export function charGridVertical(read: ReadFn, path: string): boolean {
  return readCharGrid(read, path).writingMode === 'vertical_rl';
}
