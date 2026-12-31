// The `textCombineUpright` of a style as one token a select can work in: the two
// keywords as themselves and the map `{ digits: N }` as `digitsN`. Framework-free.

import { type SnippetValue, valueNeeds } from '@shojiku/designer-core';
import { record } from '../wire/record';
import { supports } from './engineSupport';

/** Every token of a value the wire takes, in the engine's declaration order (N in
 * 2..=4, the range the engine parses — `engine/core/src/style/writing.rs`). */
const TOKENS = ['none', 'digits2', 'digits3', 'digits4', 'all'] as const;

/** The tokens of the values this engine takes. */
export function combineOptions(capabilities: readonly string[] | undefined): readonly string[] {
  return TOKENS.filter((token) => supports(capabilities, valueNeeds('TextCombineUpright', token)));
}

/** The token for a `textCombineUpright` the item carries in a shape the engine
 * cannot parse. */
export const UNREADABLE_COMBINE = 'invalid';

/** A `textCombineUpright` wire value as the select's token: a keyword as
 * itself, `{ digits: N }` as `digitsN` (an integer outside 2..=4 keeps its
 * token, so the select shows it as itself). Absent (`undefined`/`null`) reads
 * as `''`, unset. Any OTHER present shape the engine cannot parse — extra keys,
 * a non-integer, a list, a bare number — reads as `UNREADABLE_COMBINE`, never
 * as unset: the item does carry a value, and the document is broken until it
 * goes, so what draws the key must not take it for unset. */
export function combineToken(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  const map = record(value);
  const keys = map === undefined ? [] : Object.keys(map);
  const digits = map?.digits;
  return keys.length === 1 && keys[0] === 'digits' && Number.isInteger(digits)
    ? `digits${digits as number}`
    : UNREADABLE_COMBINE;
}

/** What a `textCombineUpright` token spells on the wire, or `null` for nothing to
 * write. A token is turned back into the value it was READ from, never into a new
 * one: `digitsN` → `{ digits: N }` for ANY integer N (out of the engine's 2..=4
 * too — that map is what the author wrote, and the engine already reports it), a
 * keyword → itself. Unset writes nothing, and so does the UNREADABLE token, whose
 * authored shape no token keeps. */
export function combineWire(token: string): SnippetValue | null {
  if (token === '' || token === UNREADABLE_COMBINE) {
    return null;
  }
  const digits = /^digits(-?\d+)$/.exec(token);
  return digits === null ? token : { digits: Number(digits[1]) };
}
