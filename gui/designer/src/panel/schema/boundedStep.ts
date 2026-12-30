// How a ▲▼ click treats a value outside the range of its key: one rule for the
// catalog-driven fields and the hand-made ones, for a length and for a count. The
// click begins at the bound the value is past, so that one click back towards
// the range lands in it where the range has room for a step, and one click away
// from it reaches nothing.

import type { FieldBounds } from '@shojiku/designer-core';
import { readLength } from '../../canvas/lengths';
import { capped } from '../engineBounds';
import { countEntry } from './entries';

/** `value`, or the bound it is past. */
function intoBounds(value: number, bounds: FieldBounds): number {
  const lowest = bounds.minimum ?? bounds.exclusiveMinimum ?? Number.NEGATIVE_INFINITY;
  return capped(Math.max(value, lowest), bounds);
}

/** Where a click on the length or number `start` begins. One past a bound moves
 * to the bound: to 0 in the start's own unit where the bound is 0, else to the
 * bound as a bare number, since a bound is in pt. One that cannot be read, such
 * as `2em`, stays as it is. */
export function boundedStart(start: string, bounds: FieldBounds): string {
  const length = readLength(start);
  if (length === null) {
    return start;
  }
  const bounded = intoBounds(length.pt, bounds);
  if (bounded === length.pt) {
    return start;
  }
  return bounded === 0 && length.unit !== null ? `0${length.unit}` : String(bounded);
}

/** The count one click in `dir` reaches from the text of a count; `null` where
 * the text is no whole number or the click would leave the range. */
export function steppedCount(current: string, dir: 1 | -1, bounds: FieldBounds): number | null {
  const count = countEntry(current, {});
  return count === null ? null : countEntry(String(intoBounds(count, bounds) + dir), bounds);
}
