// Whether the engine behind this session has what a control needs. What a style
// key or a value needs comes from the engine's key catalog (`styleKeyNeeds`,
// `surfaceNeeds` and `valueNeeds` in designer-core).

import { hasCapability } from './itemPanelProps';

/** Whether the engine declares every capability in `needs`; an absent
 * `capabilities` list means it does (see `hasCapability`). */
export function supports(
  capabilities: readonly string[] | undefined,
  needs: readonly string[],
): boolean {
  return needs.every((need) => hasCapability(capabilities, need));
}
