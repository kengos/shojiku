// What the summary of a closed section is made of: parts, each the words of one key
// that has a row in the section, or of something no row says (the picture of a border,
// a named style's value). A part with no words says nothing of its key.

import { joinParts, type SummaryI18n } from './tableContentSummaries';

/** One thing a closed section says. */
export interface SummaryPart {
  /** The key of the row these words are of; none for words of no row. */
  readonly key?: string;
  /** '' for nothing to say. */
  readonly words: string;
}

/** The words of `key`, made from its own value alone; nothing for no value. */
export function ownPart(
  key: string,
  own: string,
  words: (own: string) => string,
): Required<SummaryPart> {
  return { key, words: own === '' ? '' : words(own) };
}

/** `parts` as one line, the word for nothing set where they say nothing. */
export function partsText(i18n: SummaryI18n, parts: readonly SummaryPart[]): string {
  const text = joinParts(
    i18n,
    parts.map(({ words }) => words),
  );
  return text === '' ? i18n.t('panel.tableSection.band.unset') : text;
}
