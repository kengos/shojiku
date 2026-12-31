// A value of a key in the panel's words, where it is said without its control: in the
// row of a key without effect, and in a closed section.

import type { CatalogField } from '@shojiku/designer-core';
import { decorationOf, hasLineThrough, hasUnderline } from '../../text/spanRuns';
import type { Translate } from '../styleLabels';
import { joinParts, lengthText } from '../tableContentSummaries';
import { percentWords } from '../textLookOps';
import { scalarText } from './fieldEdit';
import { fieldLabel } from './fieldLabel';
import { choiceWordAt, labelled } from './keyWords';
import type { SchemaContext } from './widgetTypes';

/** The lines a decoration draws, or that it draws none; a spelling the engine does not
 * take as it is. */
function decorationWords(t: Translate, value: string): string {
  const decoration = decorationOf(value);
  const lines = joinParts({ t }, [
    hasUnderline(decoration) ? t('flow.underline') : '',
    hasLineThrough(decoration) ? t('flow.lineThrough') : '',
  ]);
  return lines || (value === 'none' ? t('panel.tableSection.none') : value);
}

/** A value in the panel's words: a switch as on or off, a length or a number of
 * points with its unit, a fraction as a percentage, a decoration by its lines, a choice
 * in its word, any other text as it is. The row of a key without effect and a closed
 * section both take their words from here. */
export function valueWords(
  t: Translate,
  context: Pick<SchemaContext, 'shape' | 'wording'>,
  { key, spec }: CatalogField,
  value: string | boolean,
): string {
  if (typeof value === 'boolean') {
    return t(value ? 'panel.schema.on' : 'panel.schema.off');
  }
  const scalar = spec.kind === 'sides' ? spec.scalar : spec;
  if (scalar.kind === 'percent') {
    return percentWords(value);
  }
  if (scalar.kind === 'composite' && scalar.name === 'TextDecoration') {
    return decorationWords(t, value);
  }
  return scalar.kind === 'length' || (scalar.kind === 'number' && scalar.unit === 'pt')
    ? lengthText(value)
    : choiceWordAt(t, context, key, value);
}

/** What a summary says of a key that is set: a choice in its word alone, any other
 * value after the key's label (`valueWords`), and the label alone for a value that is
 * no scalar. */
export function settingWord(
  t: Translate,
  context: Pick<SchemaContext, 'shape' | 'wording'>,
  field: CatalogField,
  value: unknown,
): string {
  const said = typeof value === 'boolean' ? value : scalarText(value);
  const label = fieldLabel(t, context.shape, field.key);
  if (said === null) {
    return label;
  }
  const words = valueWords(t, context, field, said);
  return field.spec.kind === 'enum' && typeof value === 'string' ? words : labelled(label, words);
}
