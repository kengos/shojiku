// What a section with rows of the key catalog says while it is closed: its summary,
// or, where one of its rows cannot show its value, that it cannot, in the row's own
// words. The summary would leave such a value out, or say something else of it.

import type { KeyRowList } from './schema/keyRowList';
import { settingWords } from './schema/keyWords';
import { hasUnshown } from './schema/SchemaFields';
import { joinParts, type SummaryI18n } from './tableContentSummaries';

/** `rows`: what the section draws, `undefined` for an object that has no rows. */
export function unlessUnshown(
  { t }: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  summary: string,
): string {
  const unshown = rows.some(
    (list) => list !== undefined && hasUnshown(list.fields, list.values, list.context),
  );
  return unshown ? t('panel.schema.readOnly.value') : summary;
}

/** The summary of a section that holds rows and nothing else: each setting of them
 * in words, one that does nothing there included. */
export function settingsSummary(i18n: SummaryI18n, rows: KeyRowList): string {
  const { fields, values, context } = rows;
  const words = joinParts(i18n, settingWords(i18n.t, context.shape, fields, values));
  return unlessUnshown(i18n, [rows], words === '' ? i18n.t('panel.tableSection.none') : words);
}
