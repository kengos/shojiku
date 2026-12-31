// When a style key acts: the direction a text runs in, and whether it meets the
// condition the key catalog puts on a key. Framework-free.

import type { StyleKeyCondition } from '@shojiku/designer-core';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';

/** The wire's vertical writing mode (`WritingMode::VerticalRl`). */
const VERTICAL_RL = 'vertical_rl';

/** Whether the text of the place is vertical; `undefined` where a layer this
 * Designer does not know may say so. */
export function verticalIn(cascade: CascadeContext): boolean | undefined {
  const { value, origin } = effectiveValueIn(cascade, 'writingMode');
  return origin === 'unknown' ? undefined : value === VERTICAL_RL;
}

/** Whether text in the direction `vertical` meets a key's `condition`. A
 * direction that is not known (`undefined`) meets every condition. */
export function conditionHolds(
  condition: StyleKeyCondition | undefined,
  vertical: boolean | undefined,
): boolean {
  return (
    condition === undefined ||
    vertical === undefined ||
    (condition.writingMode === VERTICAL_RL) === vertical
  );
}
