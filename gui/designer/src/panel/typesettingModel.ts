// The typesetting keys a text-drawing item takes — vertical writing
// (`writingMode`, `textOrientation`, `textCombineUpright`) and the line-breaking
// family (`lineBreak`, `textSpacingTrim`, `hangingPunctuation`) — as data: which
// types read which key, which options an engine declares, and what a pick
// authors. Framework-free; the section component renders over it.
//
// Which type takes which key, and which capabilities a key and an option need,
// is read from the engine's key catalog. When a key has an effect is written
// here, from the layout code: a char_grid combines digits only while its OWN
// `writingMode` field is vertical (`char_grid.rs` — its direction is not a style
// key), and horizontal `spans` never hang punctuation (`wrap/rich.rs` hard-codes
// none), so a spans-carrying text drops that key while it is horizontal.

import {
  enumValues,
  itemTakesStyle,
  type Op,
  styleKeyNeeds,
  valueNeeds,
} from '@shojiku/designer-core';
import { record } from '../wire/record';
import { supports } from './engineSupport';

export const TYPESETTING_KEYS = [
  'writingMode',
  'textOrientation',
  'textCombineUpright',
  'lineBreak',
  'textSpacingTrim',
  'hangingPunctuation',
] as const;
export type TypesettingKey = (typeof TYPESETTING_KEYS)[number];

/** The keys consulted only in a VERTICAL line. Shown while the effective
 * writing mode is vertical, or while the item authors one itself (so a value
 * left behind by a switch back to horizontal can still be cleared). */
export const VERTICAL_ONLY_KEYS: ReadonlySet<TypesettingKey> = new Set([
  'textOrientation',
  'textCombineUpright',
]);

/** The wire's vertical writing mode (`WritingMode::VerticalRl`). */
export const VERTICAL_RL = 'vertical_rl';

/** The `textCombineUpright` tokens the select works in: the two keywords as
 * themselves and the map `{ digits: N }` as `digitsN` (N in 2..=4, the range
 * the engine parses — `engine/core/src/style/writing.rs`). */
const COMBINE_DIGITS = ['digits2', 'digits3', 'digits4'] as const;

/** The engine's named choice behind each key. */
const CHOICE: Readonly<Record<TypesettingKey, string>> = {
  writingMode: 'WritingMode',
  textOrientation: 'TextOrientation',
  textCombineUpright: 'TextCombineUpright',
  lineBreak: 'LineBreak',
  textSpacingTrim: 'TextSpacingTrim',
  hangingPunctuation: 'HangingPunctuation',
};

/** Every option the wire takes for a key, in the engine's declaration order.
 * `textCombineUpright` also takes a map, so its options are the select's own
 * tokens. */
function allOptions(key: TypesettingKey): readonly string[] {
  return key === 'textCombineUpright'
    ? ['none', ...COMBINE_DIGITS, 'all']
    : enumValues(CHOICE[key]);
}

/** Where the item's text comes from, as far as the key table cares. */
export interface TypesettingSubject {
  readonly type: string;
  readonly hasSpans: boolean;
  /** The cascade-effective writing mode is vertical. */
  readonly vertical: boolean;
}

function keyOffered(
  subject: TypesettingSubject,
  key: TypesettingKey,
  capabilities: readonly string[] | undefined,
): boolean {
  if (key === 'hangingPunctuation' && subject.hasSpans && !subject.vertical) {
    return false;
  }
  const surface = { kind: 'item', type: subject.type, spans: subject.hasSpans } as const;
  return supports(capabilities, styleKeyNeeds(surface, key));
}

/** The keys the type's engine reads AND this engine declares, in order. A
 * vertical-only key is still listed here; the section decides its visibility
 * (`VERTICAL_ONLY_KEYS`) from the effective mode and the item's own value. */
export function typesettingKeys(
  subject: TypesettingSubject,
  capabilities: readonly string[] | undefined,
): readonly TypesettingKey[] {
  return TYPESETTING_KEYS.filter(
    (key) => itemTakesStyle(subject.type, key) && keyOffered(subject, key, capabilities),
  );
}

/** The key's options this engine can take. */
export function typesettingOptions(
  key: TypesettingKey,
  capabilities: readonly string[] | undefined,
  type?: string,
): readonly string[] {
  return allOptions(key).filter((option) => {
    // A char_grid combines digit runs only: its cells take `{ digits: N }`,
    // and `all` combines nothing there (`TextCombineUpright::digits`).
    if (type === 'char_grid' && key === 'textCombineUpright' && option === 'all') {
      return false;
    }
    return supports(capabilities, valueNeeds(CHOICE[key], option));
  });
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
 * goes, so the select must show it (it stays visible) and its 「not set」 row
 * must be able to remove it. Read as unset, it would be hidden while horizontal
 * and, once shown, impossible to clear — a native select fires no change for
 * the option it already shows. */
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

/** What a pick authors on the item at `path`. `''` removes the key (the
 * select always lists its 「not set」 row, but picking it while nothing is set
 * fires no change, and an unchanged pick is `null` — so a removal only ever
 * targets a key the item carries); a `digitsN` token becomes the
 * `{ digits: N }` map; everything else is the wire keyword verbatim. Returns
 * `null` for an unchanged pick. */
export function typesettingOp(
  path: string,
  key: TypesettingKey,
  own: string,
  next: string,
): Op | null {
  if (next === own) {
    return null;
  }
  const keys = ['style', key];
  if (next === '') {
    return { op: 'removeKey', path, keys };
  }
  const value = key === 'textCombineUpright' ? combineValue(next) : next;
  // `putValue` replaces whatever node is there, so switching between the map
  // and a keyword is one op on the one key.
  return { op: 'putValue', path, keys, value };
}

/** A non-empty `textCombineUpright` token as the wire value it stands for —
 * the inverse of `combineToken` except for `UNREADABLE_COMBINE`, which is the
 * shown row of an unparseable value and is never picked anew: `digitsN` is the
 * `{ digits: N }` map, any other token the keyword verbatim. */
export function combineValue(token: string): string | { readonly digits: number } {
  const digits = /^digits([0-9])$/.exec(token);
  return digits === null ? token : { digits: Number(digits[1]) };
}
