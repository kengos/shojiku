// Which of the keys one object can hold get a row. A key in the document that no
// other part of the panel edits always has one, so the panel never hides a
// setting it could then not remove: where the engine has the key and it is
// offered there, a field; anywhere else, its value and the button that removes
// it.

import type { CatalogField } from '@shojiku/designer-core';
import { supports } from '../engineSupport';
import { type FieldValues, isSet } from './fieldEdit';

export interface OfferInput {
  readonly fields: readonly CatalogField[];
  /** The object as written. */
  readonly own: FieldValues;
  readonly capabilities: readonly string[] | undefined;
  /** The keys a part of the panel made for them edits; none without it. */
  readonly special?: readonly string[];
  /** The keys that are not offered at this place. */
  readonly notOffered: readonly string[];
}

/** A key of the row list. `editable: false`: it is listed only for its value to
 * be seen and removed. */
export type OfferedField = CatalogField & { readonly editable: boolean };

/** The fields that get a row, in the order they came. */
export function offeredFields(input: OfferInput): readonly OfferedField[] {
  const { fields, own, capabilities, special, notOffered } = input;
  return fields
    .filter((field) => !special?.includes(field.key))
    .map((field) => ({
      ...field,
      editable: !notOffered.includes(field.key) && supports(capabilities, field.needs),
    }))
    .filter((field) => field.editable || isSet(own, field.key));
}
