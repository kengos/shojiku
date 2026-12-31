// What a section with rows of the key catalog says while it is closed. It is made
// from the rows: the words the section has for some of its keys (`SummaryPart`), and
// then, in its row's own words, each key that is set and that those say nothing of.
// So no value with a row is left out, whatever the parts say.

import { type Placed, unshownKey } from './schema/FieldRow';
import type { KeyRowList } from './schema/keyRowList';
import { settingWord } from './schema/keyWords';
import { hasUnshown, setRows } from './schema/SchemaFields';
import type { SummaryPart } from './summaryPart';
import { joinParts, type SummaryI18n } from './tableContentSummaries';

/** What the rows say of the values they cannot show: the sentence they share, or the
 * general one; `undefined` where each shows its value. */
function unshownText({ t }: SummaryI18n, rows: readonly Placed[]): string | undefined {
  const said = new Set(rows.flatMap((row) => unshownKey(row) ?? []));
  const [first] = said;
  return first === undefined
    ? undefined
    : t(said.size === 1 ? first : 'panel.schema.readOnly.value');
}

/** `rows`: what the section draws, `undefined` for an object that has no rows. It
 * says that a value cannot be shown where a row does; else `parts`, then each row with
 * a value that no part with words names; `empty` where that is nothing. */
export function closedSummary(
  i18n: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  parts: readonly SummaryPart[] = [],
  empty = i18n.t('panel.tableSection.band.unset'),
): string {
  const set = rows.flatMap((list) =>
    list === undefined
      ? []
      : setRows(list.fields, list.values, list.context).map((row) => ({ row, list })),
  );
  const unshown = unshownText(
    i18n,
    set.map(({ row }) => row),
  );
  if (unshown !== undefined) {
    return unshown;
  }
  const said = new Set(parts.filter(({ words }) => words !== '').map(({ key }) => key));
  const rest = set
    .filter(({ row }) => !said.has(row.field.key))
    .map(({ row, list }) => settingWord(i18n.t, list.context, row.field, row.value));
  return joinParts(i18n, [...parts.map(({ words }) => words), ...rest]) || empty;
}

/** `summary`, or, where a row cannot show its value, that it cannot. */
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
