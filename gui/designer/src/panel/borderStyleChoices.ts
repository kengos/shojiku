// The line styles the border pen offers.

import { offeredValues } from './engineSupport';

/** The engine's line styles (`BorderStyleKind`), without the ones it does not
 * declare: an engine older than a style refuses a document that uses it. */
export function borderStyleChoices(capabilities: readonly string[] | undefined): readonly string[] {
  return offeredValues(capabilities, 'BorderStyleKind');
}
