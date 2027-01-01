// Which style keys get a row at one place a style is written: those the place
// takes, and any other the document holds there (`offeredFields`).

import {
  type CatalogField,
  type StyleSurface,
  surfaceFields,
  surfaceShape,
} from '@shojiku/designer-core';
import { conditionHolds } from '../styleCondition';
import { COMPOSITES } from './composites';
import { type FieldValues, isSet } from './fieldEdit';
import { type OfferedField, offeredFields } from './fieldOffer';

export interface StyleFieldsInput {
  readonly surface: StyleSurface;
  /** The style map as written there. */
  readonly own: FieldValues;
  readonly capabilities: readonly string[] | undefined;
  /** Whether the text there is vertical; `undefined` where that is not known,
   * and then every key that depends on it is listed. */
  readonly vertical: boolean | undefined;
  /** The keys a part of the panel made for them edits; none without it. */
  readonly special?: readonly string[];
  /** The capabilities an engine must have to take a style there at all. */
  readonly needs?: readonly string[];
}

/** The keys the place takes in its own order, then the ones it does not. */
export function styleFields(input: StyleFieldsInput): readonly OfferedField[] {
  const { surface, own, capabilities, vertical, special, needs = [] } = input;
  const taken = surfaceFields(surface, COMPOSITES);
  const keys = taken.map((field) => field.key);
  // A place with a shape of its own can hold no key of a `Style`: the engine does
  // not read a document where it does.
  const others = surfaceFields({ kind: 'style' }, COMPOSITES).filter(
    (field) => surfaceShape(surface) === 'Style' && !keys.includes(field.key),
  );
  // A key that waits for the other direction is still a field where it is set.
  const applies = (field: CatalogField) =>
    isSet(own, field.key) || conditionHolds(field.condition, vertical);
  return offeredFields({
    fields: [...taken, ...others]
      .filter(applies)
      .map((field) => ({ ...field, needs: [...needs, ...field.needs] })),
    own,
    capabilities,
    special,
    notOffered: others.map((field) => field.key),
  });
}
