// The WRITE side of the property-panel model: the named `designer-core` ops a
// field edit dispatches, plus the shared dispatch guard. Keeping this
// framework-free makes op construction exhaustively unit-testable; the panel
// components stay thin over it. Every edit is an op (AI parity) — the panel
// never mutates the document directly.
//
// The read side (display values out of a materialized node) is `itemView.ts`,
// the format-picker vocabulary `formatModel.ts`, and the style-key table
// `styleFieldSpecs.ts`.

import { type FieldBounds, keyBounds, keyUnits, type Op } from '@shojiku/designer-core';
import { plainNumeral, readLength, stepLength } from '../canvas/lengths';
import { readRecord, record } from '../wire/record';
import { boundedStart } from './schema/boundedStep';
import { inBounds, lengthEntry } from './schema/entries';
import { keyEditOp } from './schema/keyEdit';

/** A number-or-unit-string value: a bare number is authored as a number (so the
 * round-trip form is preserved), anything else (`"50%"`, `"8mm"`) as a string. */
function lengthValue(raw: string): number | string {
  return /^-?\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw.trim()) : raw;
}

// `path` is OPTIONAL on these leaf builders (mirroring the op wire): a string is
// an item-scoped edit, `undefined` is a root-addressed edit (`defaults.*`,
// `styles.<name>.*`) the document-settings surfaces dispatch. The builders only
// pass `path` through — no branch on it — so the two forms share one policy.

/** A length/text field edit: an empty value clears the key (removeKey), a bare
 * number authors a number, otherwise a string (units preserved). */
export function lengthOp(path: string | undefined, keys: readonly string[], raw: string): Op {
  return raw.trim() === ''
    ? { op: 'removeKey', path, keys }
    : { op: 'setScalar', path, keys, value: lengthValue(raw) };
}

/** A key by its shape's name in the key catalog: `CharGridSpec`, or
 * `Item.<type>`. */
export interface CatalogKey {
  readonly shape: string;
  readonly key: string;
}

/** A typed length held to the range and the units the key catalog states for
 * the key; `null` for one it refuses. An empty value clears the key. `base` is
 * where the map with the key sits under `path`; a `required` one stays when its last
 * key goes (`keyEditOp`). */
export function keyLengthOp(
  path: string,
  base: readonly string[],
  { shape, key }: CatalogKey,
  raw: string,
  required?: boolean,
): Op | null {
  const value = lengthEntry(raw, keyBounds(shape, key), keyUnits(shape, key));
  return value === null ? null : keyEditOp({ path, base, required }, { keys: [key], value });
}

/** A strict-number field edit (e.g. lineHeight): empty clears; a non-finite
 * value returns `null` so the caller dispatches nothing. */
export function numberOp(
  path: string | undefined,
  keys: readonly string[],
  raw: string,
): Op | null {
  if (raw.trim() === '') {
    return { op: 'removeKey', path, keys };
  }
  const value = Number(raw);
  return Number.isFinite(value) ? { op: 'setScalar', path, keys, value } : null;
}

/** A stepper (▲▼) edit: step the CURRENT authored value by `dir * step` (pt),
 * preserving its unit, then author it through the same builder the typed field
 * uses (`number` kind = lineHeight → `numberOp`, else `lengthOp`). A value
 * outside `bounds` steps from the bound (`boundedStart`). Returns `null`
 * (dispatch nothing) when the value is not a steppable length/number — the
 * caller also disables the buttons in that case, but the guard keeps a mid-render
 * race from authoring a hostile delta — and when the value to be written is
 * outside `bounds`. The range is the key's, which only the caller
 * knows; without one any value is written. */
export function stepValueOp(
  path: string | undefined,
  keys: readonly string[],
  current: string,
  dir: number,
  step: number,
  kind: 'length' | 'number',
  bounds: FieldBounds = {},
): Op | null {
  const next = stepLength(boundedStart(current, bounds), dir, step);
  const stepped = readLength(next);
  if (stepped === null || !inBounds(stepped.pt, bounds)) {
    return null;
  }
  return kind === 'number'
    ? numberOp(path, keys, String(next))
    : lengthOp(path, keys, String(next));
}

/** Step a bare decimal numeral by the signed `by`, keeping the precision the
 * author typed, or `null` when the step cannot MOVE the value.
 *
 * Rounding is only there to kill binary-float noise (`2.2 - 1` is
 * `1.2000000000000002`), so it runs at the larger decimal count of the value
 * and the step. A fixed two places would round the value's precision away as
 * well: a hand-typed `25.375` margin — which the typed path accepts — would
 * step to `26.38` rather than `26.375`, silently discarding a digit the author
 * entered.
 *
 * The null case is the saturation plateau: past 2^53 the `+ by` is absorbed,
 * so the builder would author the value it was given — `applyAll` reports ok,
 * the revision bumps, and the undo stack gains an entry for a change that did
 * not happen. An overflow to a non-finite value lands here too, for the same
 * reason. A rest too small for plain digits is 0, and a result too large for them
 * is refused (`plainNumeral`). */
export function stepNumeral(current: string, by: number): string | null {
  const trimmed = current.trim();
  const value = Number(trimmed);
  // `toFixed` throws past 100 digits and the callers' numerals are far
  // shorter, so the count is capped rather than trusted: the margin's own
  // regex admits an unbounded run of decimals.
  const places = (numeral: string) => (numeral.split('.')[1] ?? '').length;
  const decimals = Math.min(Math.max(places(trimmed), places(String(by))), 20);
  const next = Number((value + by).toFixed(decimals));
  return next === value ? null : plainNumeral(next);
}

/** Apply a built op through the controller; `null` (a non-edit: an invalid
 * number, a no-op combo commit) dispatches nothing. Panels and the toolbar
 * share this guard instead of re-inlining it. */
export function applyPanelOp(controller: { apply(op: Op): unknown }, op: Op | null): void {
  if (op !== null) {
    controller.apply(op);
  }
}

/** Applies a multi-key edit as ONE batch (one undo step); a refused (`null`) or
 * empty batch authors nothing. */
export function applyPanelBatch(
  controller: { applyAll(ops: readonly Op[]): unknown },
  ops: readonly Op[] | null,
): void {
  if (ops !== null && ops.length > 0) {
    controller.applyAll(ops);
  }
}

/** A string-valued field edit (static text, an enum select, a color): empty
 * clears the key, otherwise the value is authored verbatim as a string (never
 * coerced to a number — `"12"` static text stays a string). */
export function plainTextOp(path: string | undefined, keys: readonly string[], raw: string): Op {
  return raw === '' ? { op: 'removeKey', path, keys } : { op: 'setScalar', path, keys, value: raw };
}

/** A free-text field edit that keeps an empty string as a value rather than
 * clearing the key (the data-binding key stays present but empty, surfacing a
 * validation warning instead of silently exiting data mode). */
export function bindingKeyOp(path: string, raw: string): Op {
  return { op: 'setScalar', path, keys: ['data', 'key'], value: raw };
}

/** The wire spelling of the binding scope that escapes a row — the ONLY value
 * the GUI authors or recognizes. The engine's other variant (`element`) is the
 * default and never written: an unset key already means it. */
export const DOCUMENT_SCOPE = 'document';

/** The ops a PICKED binding target dispatches: the key, plus the `data.scope`
 * that makes the key resolve where the picked row promised.
 *
 * A document-scope pick authors `scope: document`; a row-scope pick clears it
 * — but ONLY when the key is actually present, because `removeKey` on an
 * absent key fails `key_not_found` and would roll the whole batch back. The
 * caller applies the result through `applyAll`, so key and scope move as ONE
 * undo step. Free-typed entry does NOT come through here (`bindingKeyOp`
 * alone): typing a key never re-scopes the binding the file already carries. */
export function bindingPickOps(
  read: (path: string) => unknown,
  path: string,
  key: string,
  documentScoped: boolean,
): Op[] {
  const ops: Op[] = [bindingKeyOp(path, key)];
  if (documentScoped) {
    ops.push({ op: 'setScalar', path, keys: ['data', 'scope'], value: DOCUMENT_SCOPE });
    return ops;
  }
  if (hasAuthoredScope(read, path)) {
    ops.push({ op: 'removeKey', path, keys: ['data', 'scope'] });
  }
  return ops;
}

/** Whether the item at `path` carries a `data.scope` key at all (any value —
 * `removeKey` succeeds on a hostile one and fails only on an absent one). An
 * unreadable/hostile node reads as "no key", so the batch stays legal. */
function hasAuthoredScope(read: (path: string) => unknown, path: string): boolean {
  const data = record(readRecord(read, path)?.data);
  return data !== undefined && Object.hasOwn(data, 'scope');
}

/** A format edit: empty clears (default format), otherwise sets the name. */
export function formatOp(path: string, raw: string): Op {
  return raw === ''
    ? { op: 'removeKey', path, keys: ['data', 'format'] }
    : { op: 'setScalar', path, keys: ['data', 'format'], value: raw };
}

/** A blank-form placeholder edit: empty clears the key (only-touched-keys
 * write policy — no `placeholder: ""` left behind), otherwise sets the
 * verbatim text drawn when the bound value is blank. */
export function placeholderOp(path: string, raw: string): Op {
  return raw === ''
    ? { op: 'removeKey', path, keys: ['data', 'placeholder'] }
    : { op: 'setScalar', path, keys: ['data', 'placeholder'], value: raw };
}
