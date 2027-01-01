// A value of a key in the panel's words, where it is said without its control: in the
// row of a key without effect, and in a closed section. The words are the widget's own
// (`Widget.words`), so that no kind of key is listed here a second time.

import type { CatalogField } from '@shojiku/designer-core';
import type { Translate } from '../styleLabels';
import { scalarText } from './fieldEdit';
import { fieldLabel } from './fieldLabel';
import { labelled, switchWord } from './keyWords';
import { editedField, shows, widgetFor } from './widgets';
import type { SchemaContext, Shown } from './widgetTypes';

type WordsContext = Pick<SchemaContext, 'shape' | 'wording' | 'refs'>;

/** A value in the panel's words: what its control shows, in that control's words; a
 * value no control here shows, as it is written (a switch as on or off, and nothing
 * for a map or a list). */
export function valueWords(
  t: Translate,
  context: WordsContext,
  field: CatalogField,
  value: unknown,
): string {
  const edited = editedField(field);
  const widget = widgetFor(field.spec, context.refs);
  if (widget !== undefined && shows(widget, edited, value)) {
    return widget.words(widget.decode(value) as Shown, edited, t, context);
  }
  return typeof value === 'boolean' ? switchWord(t, value) : (scalarText(value) ?? '');
}

/** What a summary says of a key that is set: a choice in its word alone, any other
 * value after the key's label (`valueWords`), and the label alone for a value that has
 * no words. */
export function settingWord(
  t: Translate,
  context: WordsContext,
  field: CatalogField,
  value: unknown,
): string {
  const words = valueWords(t, context, field, value);
  const label = fieldLabel(t, context.shape, field.key);
  // Spaces alone are no word to read.
  if (words.trim() === '') {
    return label;
  }
  return field.spec.kind === 'enum' && typeof value === 'string' ? words : labelled(label, words);
}
