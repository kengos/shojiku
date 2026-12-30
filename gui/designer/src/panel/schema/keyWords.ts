// What the panel says about one key of one shape, where the key catalog has no
// word of its own for it.

import type { Translate } from '../styleLabels';

/** What an empty field shows, by `shape.key`, for a key the catalog states no
 * initial value for. */
const EMPTY: ReadonlyMap<string, (t: Translate) => string> = new Map([
  // Square corners. The engine does tell 0 from unset: a radius it ignores is
  // reported only where one is written, a 0 included.
  ['Style.borderRadius', () => '0'],
]);

/** What a field shows while it is empty and has no value to show; `undefined`
 * for nothing. A word, not a value: it is never written or named as the value
 * in effect. */
export function emptyWord(t: Translate, shape: string, key: string): string | undefined {
  return EMPTY.get(`${shape}.${key}`)?.(t);
}

/** What is said under the rows about a key whose label alone does not say what it
 * does, by `shape.key`. */
const NOTES: ReadonlyMap<string, string> = new Map([
  ['Item.list.overflowText', 'panel.overflowText.note'],
]);

/** The note on `key` of `shape`, for the end of the block its row is in;
 * `undefined` for a key without one. */
export function noteOf(t: Translate, shape: string, key: string): string | undefined {
  const id = NOTES.get(`${shape}.${key}`);
  return id === undefined ? undefined : t(id);
}
