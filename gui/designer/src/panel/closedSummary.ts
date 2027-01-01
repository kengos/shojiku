// What a section with rows of the key catalog says while it is closed. It is made
// from the rows: the words the section has for some of its keys (`SummaryPart`), and
// then, in its row's own words, each key that is set and that those say nothing of.
// So no value with a row is left out, whatever the parts say.

import type { Placed } from './schema/FieldRow';
import type { KeyRowList } from './schema/keyRowList';
import { setRows } from './schema/SchemaFields';
import { unshownOf, unshownSentence } from './schema/unshown';
import { settingWord } from './schema/valueWords';
import type { SummaryPart } from './summaryPart';
import { joinParts, type SummaryI18n } from './tableContentSummaries';

/** What the rows say of the values they cannot show: the sentence they share, or the
 * general one; `undefined` where each shows its value. */
function unshownText({ t }: SummaryI18n, rows: readonly Placed[]): string | undefined {
  const [first, ...others] = new Set(rows.flatMap((row) => unshownOf(row) ?? []));
  return first === undefined
    ? undefined
    : unshownSentence(t, others.length === 0 ? first : 'value');
}

const setRowsOf = (rows: readonly (KeyRowList | undefined)[]) =>
  rows.flatMap((list) =>
    list === undefined
      ? []
      : setRows(list.fields, list.values, list.context).map((row) => ({ row, list })),
  );

/** What is said of `rows`: the `parts` that have words, then each row with a value
 * that none of them names, in the row's own words. */
export function saidParts(
  i18n: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  parts: readonly SummaryPart[],
): readonly SummaryPart[] {
  const worded = parts.filter(({ words }) => words !== '');
  const said = new Set(worded.map(({ key }) => key));
  const rest = setRowsOf(rows).filter(({ row }) => !said.has(row.field.key));
  return [
    ...worded,
    ...rest.map(({ row, list }) => ({
      key: row.field.key,
      words: settingWord(i18n.t, list.context, row.field, row.value),
    })),
  ];
}

/** `rows`: what the section draws, `undefined` for an object that has no rows. It
 * says that a value cannot be shown where a row does; else what is said of the rows
 * (`saidParts`); `empty` where that is nothing. */
export function closedSummary(
  i18n: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  parts: readonly SummaryPart[] = [],
  empty = i18n.t('panel.tableSection.band.unset'),
): string {
  const unshown = unshownText(
    i18n,
    setRowsOf(rows).map(({ row }) => row),
  );
  const said = saidParts(i18n, rows, parts).map(({ words }) => words);
  return unshown ?? (joinParts(i18n, said) || empty);
}
