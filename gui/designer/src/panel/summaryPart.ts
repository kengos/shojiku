// What the summary of a closed section is made of: parts, each the words of one key
// that has a row in the section, or of something no row says (the picture of a border,
// a named style's value). A part with no words says nothing of its key.

/** One thing a closed section says. */
export interface SummaryPart {
  /** The key of the row these words are of; none for words of no row. */
  readonly key?: string;
  /** '' for nothing to say. */
  readonly words: string;
  /** The words say that the row cannot show its value, not what it is. */
  readonly unshown?: true;
}

/** The words of a key that has a row. */
export type KeyPart = SummaryPart & { readonly key: string };

/** The words of `key`, made from its own value alone; nothing for no value. */
export function ownPart(key: string, own: string, words: (own: string) => string): KeyPart {
  return { key, words: own === '' ? '' : words(own) };
}
