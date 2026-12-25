// The line styles a picker offers — the border pen's and the line item's.

import { enumValues } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';

/** The styles gated behind the `style.borderStyle.dashed_dotted` capability —
 * an older engine parse-REJECTS these keywords, so the picker must not offer
 * them against one. `solid`/`double` ride the older `style.borderStyle` key. */
const PATTERNED: ReadonlySet<string> = new Set(['dashed', 'dotted']);

/** The engine's line styles (`BorderStyleKind`), without the patterned ones
 * against an engine that does not declare them. */
export function borderStyleChoices(capabilities: readonly string[] | undefined): readonly string[] {
  const patterned = hasCapability(capabilities, 'style.borderStyle.dashed_dotted');
  return enumValues('BorderStyleKind').filter((value) => patterned || !PATTERNED.has(value));
}
