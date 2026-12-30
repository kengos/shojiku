// How a ▲▼ click treats a value outside the range of its key: one rule for the
// catalog-driven fields and the hand-made ones.

import type { FieldBounds } from '@shojiku/designer-core';
import { readLength } from '../../canvas/lengths';

/** Where a click on the length or number `start` begins. A start below the lower
 * bound moves up to the bound: to 0 in the start's own unit where the bound is 0,
 * else to the bound as a bare number, since a bound is in pt. One that cannot be
 * read, such as `2em`, stays as it is. */
export function boundedStart(start: string, bounds: FieldBounds): string {
  const lowest = bounds.minimum ?? bounds.exclusiveMinimum;
  const length = readLength(start);
  if (length === null || lowest === undefined || length.pt >= lowest) {
    return start;
  }
  return lowest === 0 && length.unit !== null ? `0${length.unit}` : String(lowest);
}
