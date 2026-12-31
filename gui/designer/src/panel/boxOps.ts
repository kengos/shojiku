// What the box fields write (`boxFields.tsx`): one axis of the box of an item, a
// frame or the body, typed or stepped, inside the range the key catalog states for
// it there.

import { keyBounds, type Op, surfaceShape } from '@shojiku/designer-core';
import { readLength } from '../canvas/lengths';
import type { BoxTarget } from './boxTarget';
import type { BoxAxis } from './itemView';
import { keyLengthOp, stepValueOp } from './model';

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

/** A typed box axis; empty removes the key, and one the engine cannot read or would
 * ignore is `null`. */
export function boxAxisOp(box: BoxTarget, axis: BoxAxis, raw: string): Op | null {
  const key = { shape: surfaceShape(box.surface), key: axis };
  return keyLengthOp(box.path, box.base, key, raw, box.required);
}

/** One ▲▼ click on a box axis, from the value the field shows: the authored one,
 * or the engine's resolved one while the key is unset. */
export function boxAxisStepOp(
  box: BoxTarget,
  axis: BoxAxis,
  shown: string,
  dir: number,
  step: number,
): Op | null {
  const bounds = keyBounds(surfaceShape(box.surface), axis);
  return stepValueOp(box.path, [...box.base, axis], shown, dir, step, 'length', bounds);
}
