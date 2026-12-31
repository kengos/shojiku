// The typesetting keys a text-drawing item takes — vertical writing
// (`writingMode`, `textOrientation`, `textCombineUpright`) and the line-breaking
// family (`lineBreak`, `textSpacingTrim`, `hangingPunctuation`) — as data: which
// types read which key, which options an engine declares, and what a pick
// authors. Framework-free; the section component renders over it.
//
// Which type takes which key, which capabilities a key and an option need, in
// which writing mode a key does something and which options do nothing are all
// read from the engine's key catalog.

import {
  enumValues,
  inertValues,
  itemTakesStyle,
  type Op,
  type SnippetValue,
  styleKeyCondition,
  styleKeyNeeds,
  valueNeeds,
} from '@shojiku/designer-core';
import { record } from '../wire/record';
import { supports } from './engineSupport';
import { conditionHolds } from './styleCondition';

export const TYPESETTING_KEYS = [
  'writingMode',
  'textOrientation',
  'textCombineUpright',
  'lineBreak',
  'textSpacingTrim',
  'hangingPunctuation',
] as const;
export type TypesettingKey = (typeof TYPESETTING_KEYS)[number];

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
  /** The writing mode its text ends up with is vertical: the cascade's answer,
   * or a char_grid's own `writingMode` field. */
  readonly vertical: boolean;
}

function surfaceOf({ type, hasSpans }: TypesettingSubject) {
  return { kind: 'itemStyle', type, spans: hasSpans } as const;
}

/** Whether the direction of the subject's own text meets the key's condition.
 * A container or a table can still pass the key on to text inside it that runs
 * the other way; that is not looked at here. */
export function keyActs(subject: TypesettingSubject, key: TypesettingKey): boolean {
  return conditionHolds(styleKeyCondition(surfaceOf(subject), key), subject.vertical);
}

/** Whether spans alone keep the key from doing anything: the text would take it
 * in this direction without them. */
function stoppedBySpans(subject: TypesettingSubject, key: TypesettingKey): boolean {
  return keyActs({ ...subject, hasSpans: false }, key) && !keyActs(subject, key);
}

function keyOffered(
  subject: TypesettingSubject,
  key: TypesettingKey,
  capabilities: readonly string[] | undefined,
): boolean {
  return (
    !stoppedBySpans(subject, key) && supports(capabilities, styleKeyNeeds(surfaceOf(subject), key))
  );
}

/** The keys the type's engine reads AND this engine declares, in order, without
 * the ones that do nothing because the text holds spans. A key that does nothing
 * in this direction with or without spans is still listed here; the section
 * decides whether to show it from `keyActs` and the item's own value. */
export function typesettingKeys(
  subject: TypesettingSubject,
  capabilities: readonly string[] | undefined,
): readonly TypesettingKey[] {
  return TYPESETTING_KEYS.filter(
    (key) => itemTakesStyle(subject.type, key) && keyOffered(subject, key, capabilities),
  );
}

/** The key's options this engine can take, without the ones that do nothing on
 * an item of `type` when one is given (`all` in a char_grid, which combines runs
 * of digits only). */
export function typesettingOptions(
  key: TypesettingKey,
  capabilities: readonly string[] | undefined,
  type = '',
): readonly string[] {
  const inert = inertValues({ kind: 'itemStyle', type }, key);
  return allOptions(key).filter(
    (option) => !inert.includes(option) && supports(capabilities, valueNeeds(CHOICE[key], option)),
  );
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
 * `null` for an unchanged pick, and for a token that stands for no value. */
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
  const value = key === 'textCombineUpright' ? combineWire(next) : next;
  if (value === null) {
    return null;
  }
  // `putValue` replaces whatever node is there, so switching between the map
  // and a keyword is one op on the one key.
  return { op: 'putValue', path, keys, value };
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
