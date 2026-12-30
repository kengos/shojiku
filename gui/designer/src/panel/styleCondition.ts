// When a style key acts: whether the direction of a text meets the condition the
// key catalog puts on a key. Framework-free.

import type { StyleKeyCondition } from '@shojiku/designer-core';

/** The wire's vertical writing mode (`WritingMode::VerticalRl`). */
export const VERTICAL_RL = 'vertical_rl';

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
