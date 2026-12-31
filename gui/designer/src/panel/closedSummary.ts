// What a section with rows of the key catalog says while it is closed: its summary,
// or, where one of its rows cannot show its value, that it cannot, in the row's own
// words. The summary would leave such a value out, or say something else of it.

import type { KeyRowList } from './schema/keyRowList';
import { hasUnshown } from './schema/SchemaFields';
import type { SummaryI18n } from './tableContentSummaries';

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
