// Whether the engine behind this session has what a control needs. What a style
// key or a value needs comes from the engine's key catalog (`styleKeyNeeds`,
// `surfaceNeeds`, `keyNeeds` and `valueNeeds` in designer-core).

import { enumValues, valueNeeds } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';

/** Whether the engine declares every capability in `needs`; an absent
 * `capabilities` list means it does (see `hasCapability`). */
export function supports(
  capabilities: readonly string[] | undefined,
  needs: readonly string[],
): boolean {
  return needs.every((need) => hasCapability(capabilities, need));
}

/** The values of the named choice `choice` that the engine takes, in the
 * catalog's order. */
export function offeredValues(
  capabilities: readonly string[] | undefined,
  choice: string,
): readonly string[] {
  return enumValues(choice).filter((value) => supports(capabilities, valueNeeds(choice, value)));
}
