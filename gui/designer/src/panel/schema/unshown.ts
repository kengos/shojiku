// Why a row cannot show the value of its key, and what is said of that. The row and the
// summaries ask here, so that one reason is never told two ways.

import type { CatalogField } from '@shojiku/designer-core';
import { isBySide } from '../../toolbar/styledNode';
import type { Translate } from '../styleLabels';
import type { Placed } from './FieldRow';

/** `sides`: a value for each side of a box, where the row has a field for one value.
 * `value`: any other value no field here holds. */
export type Unshown = 'sides' | 'value';

const SENTENCES: Readonly<Record<Unshown, string>> = {
  sides: 'panel.schema.readOnly.sides',
  value: 'panel.schema.readOnly.value',
};

const unread = (field: CatalogField, value: unknown): Unshown =>
  isBySide(value, () => field.spec) ? 'sides' : 'value';

/** Why the row `placed` cannot show its value; `null` where it shows it, or has none.
 * A key without effect has no field for one value either, so a value for each side of it
 * is one like any other. */
export function unshownOf({ field, widget, value, noEffect }: Placed): Unshown | null {
  if (noEffect !== undefined) {
    return noEffect.said ? null : 'value';
  }
  return widget === undefined ? unread(field, value) : null;
}

/** What the row says in place of the value. */
export function unshownSentence(t: Translate, why: Unshown): string {
  return t(SENTENCES[why]);
}
