// Whether the engine behind this session has what a control needs. What a style
// key or a value needs comes from the engine's key catalog (`styleKeyNeeds`,
// `surfaceNeeds`, `keyNeeds` and `valueNeeds` in designer-core).

import { enumValues, keyNeeds, surfaceShape, valueNeeds } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';
import type { KeyTarget } from './schema/keyTarget';

/** Whether the engine declares every capability in `needs`; an absent
 * `capabilities` list means it does (see `hasCapability`). */
export function supports(
  capabilities: readonly string[] | undefined,
  needs: readonly string[],
): boolean {
  return needs.every((need) => hasCapability(capabilities, need));
}

/** An object of the document as far as the capabilities go, wherever it is. */
type AskedObject = Pick<KeyTarget, 'surface' | 'needs'>;

/** Whether the engine takes the object where it is at all, such as a `box` on a
 * table: that came later than the `box` of the other items. */
export function takesObject(
  target: AskedObject,
  capabilities: readonly string[] | undefined,
): boolean {
  return supports(capabilities, target.needs ?? []);
}

/** Whether the engine takes `key` in the object. */
export function takesKey(
  target: AskedObject,
  key: string,
  capabilities: readonly string[] | undefined,
): boolean {
  return (
    takesObject(target, capabilities) &&
    supports(capabilities, keyNeeds(surfaceShape(target.surface), key))
  );
}

/** The values of the named choice `choice` that the engine takes, in the
 * catalog's order. */
export function offeredValues(
  capabilities: readonly string[] | undefined,
  choice: string,
): readonly string[] {
  return enumValues(choice).filter((value) => supports(capabilities, valueNeeds(choice, value)));
}
