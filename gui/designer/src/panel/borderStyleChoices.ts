// The line styles a picker offers — the border pen's and the line item's.

import { enumValues, valueNeeds } from '@shojiku/designer-core';
import { supports } from './engineSupport';

/** The engine's line styles (`BorderStyleKind`), without the ones it does not
 * declare: an engine older than a style refuses a document that uses it. */
export function borderStyleChoices(capabilities: readonly string[] | undefined): readonly string[] {
  return enumValues('BorderStyleKind').filter((value) =>
    supports(capabilities, valueNeeds('BorderStyleKind', value)),
  );
}
