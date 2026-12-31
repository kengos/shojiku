// What a `char_grid`'s text rows read beside the cascade: whether its lines run
// vertically. Framework-free; the text section renders over it.

import type { ReadFn } from '@shojiku/designer-core';
import { readRecord } from '../wire/record';
import { shapeDefault } from './engineDefaults';

/** Whether the char_grid at `path` writes its lines vertically — its own
 * `writingMode` field, not a style key. */
export function charGridVertical(read: ReadFn, path: string): boolean {
  const mode = readRecord(read, path)?.writingMode ?? shapeDefault('Item.char_grid', 'writingMode');
  return mode === 'vertical_rl';
}
