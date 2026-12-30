// Which style keys get a row at one place a style is written. A key in the
// document that no other part of the panel edits always has one, so the panel
// never hides a setting it could then not remove: where the place takes the key
// and the engine has it, a field; anywhere else, its value and the button that
// removes it.

import { type CatalogField, type StyleSurface, surfaceFields } from '@shojiku/designer-core';
import { supports } from '../engineSupport';
import { conditionHolds } from '../styleCondition';
import { COMPOSITES } from './composites';
import { type FieldValues, isSet } from './fieldEdit';

export interface StyleFieldsInput {
  readonly surface: StyleSurface;
  /** The style map as written there. */
  readonly own: FieldValues;
  readonly capabilities: readonly string[] | undefined;
  /** Whether the text there is vertical; `undefined` where that is not known,
   * and then every key that depends on it is listed. */
  readonly vertical: boolean | undefined;
  /** The keys a part of the panel made for them edits. */
  readonly special: readonly string[];
}

/** A key of the row list. `editable: false`: it does nothing there, and is
 * listed only for its value to be seen and removed. */
export type StyleField = CatalogField & { readonly editable: boolean };

/** The keys the place takes in its own order, then the ones it does not. */
export function styleFields(input: StyleFieldsInput): readonly StyleField[] {
  const { surface, own, capabilities, vertical, special } = input;
  const taken = surfaceFields(surface, COMPOSITES).map((field) => ({
    ...field,
    editable: supports(capabilities, field.needs),
  }));
  const keys = taken.map((field) => field.key);
  const others = surfaceFields({ kind: 'style' }, COMPOSITES)
    .filter((field) => !keys.includes(field.key))
    .map((field) => ({ ...field, editable: false }));
  return [...taken, ...others].filter(
    (field) =>
      !special.includes(field.key) &&
      (isSet(own, field.key) || (field.editable && conditionHolds(field.condition, vertical))),
  );
}
