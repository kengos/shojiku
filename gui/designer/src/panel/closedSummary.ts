// What a section with rows of the key catalog says while it is closed. It is made
// from the rows: the words the section has for some of its keys (`SummaryPart`), and
// then, in its row's own words, each key that is set and that those say nothing of.
// So no value with a row is left out, whatever the parts say. A value its row cannot show
// is one of them, named by its label and why: the sentence is the row's alone.

import type { Placed } from './schema/FieldRow';
import { fieldLabel } from './schema/fieldLabel';
import type { KeyRowList } from './schema/keyRowList';
import { setRows } from './schema/SchemaFields';
import { unshownOf, unshownSetting } from './schema/unshown';
import { settingWord } from './schema/valueWords';
import type { KeyPart, SummaryPart } from './summaryPart';
import { joinParts, type SummaryI18n } from './tableContentSummaries';

/** What `row` says of its value, in short. */
function rowPart({ t }: SummaryI18n, { context }: KeyRowList, row: Placed): KeyPart {
  const { field, value } = row;
  const { key } = field;
  const why = unshownOf(row);
  return why === null
    ? { key, words: settingWord(t, context, field, value) }
    : { key, words: unshownSetting(t, why, fieldLabel(t, context.shape, key)), unshown: true };
}

/** What is said of `rows`: the `parts` that have words, then each row with a value
 * that none of them names, in the row's own words. Words made for a key are of a value
 * that can be shown, so the row speaks for one that cannot. */
export function saidParts<Part extends SummaryPart>(
  i18n: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  parts: readonly Part[],
): readonly (Part | KeyPart)[] {
  const ofRows = rows.flatMap((list) =>
    list === undefined
      ? []
      : setRows(list.fields, list.values, list.context).map((row) => rowPart(i18n, list, row)),
  );
  const unshown = new Set<string | undefined>(
    ofRows.filter((part) => part.unshown).map(({ key }) => key),
  );
  const worded = parts.filter(({ key, words }) => words !== '' && !unshown.has(key));
  const said = new Set<string | undefined>(worded.map(({ key }) => key));
  return [...worded, ...ofRows.filter(({ key }) => !said.has(key))];
}

/** `rows`: what the section draws, `undefined` for an object that has no rows. It
 * says what is said of the rows (`saidParts`); `empty` where that is nothing. */
export function closedSummary(
  i18n: SummaryI18n,
  rows: readonly (KeyRowList | undefined)[],
  parts: readonly SummaryPart[] = [],
  empty = i18n.t('panel.tableSection.band.unset'),
): string {
  const said = saidParts(i18n, rows, parts).map(({ words }) => words);
  return joinParts(i18n, said) || empty;
}
