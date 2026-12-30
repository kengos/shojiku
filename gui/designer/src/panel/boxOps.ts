// What the box fields write (`boxFields.tsx`): one axis of `box`, typed or
// stepped.

import type { Op } from '@shojiku/designer-core';
import { readLength } from '../canvas/lengths';
import type { BoxAxis } from './itemView';
import { lengthOp, stepValueOp } from './model';

/** What a box axis field shows: the authored value, or the one the engine
 * resolved (`seed`) while the key is unset. */
export function shownBoxAxis(authored: string, seed: number | null | undefined): string {
  if (authored !== '') {
    return authored;
  }
  return seed !== null && seed !== undefined ? String(seed) : '';
}

/** Whether ▲▼ can move the value shown: an absolute length only. */
export function boxAxisSteppable(shown: string): boolean {
  return readLength(shown) !== null;
}

/** A typed box axis; empty removes the key. */
export function boxAxisOp(path: string, axis: BoxAxis, raw: string): Op {
  return lengthOp(path, ['box', axis], raw);
}

/** One ▲▼ click on a box axis, from the value the field shows: the authored one,
 * or the engine's resolved one while the key is unset. */
export function boxAxisStepOp(
  path: string,
  axis: BoxAxis,
  shown: string,
  dir: number,
  step: number,
): Op | null {
  return stepValueOp(path, ['box', axis], shown, dir, step, 'length');
}
