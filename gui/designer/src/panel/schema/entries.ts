// What a typed entry authors on a numeric field, held to the bounds the catalog
// states for the key. An entry the field refuses returns `null` and writes
// nothing (the input then reseeds to the document's value); an empty one
// returns `undefined`, which removes the key.

import type { FieldBounds } from '@shojiku/designer-core';
import { readLength, readRelativeLength } from '../../canvas/lengths';

/** Whether `pt` lies inside the bounds. */
export function inBounds(pt: number, bounds: FieldBounds): boolean {
  const { minimum, exclusiveMinimum, maximum } = bounds;
  return (
    (minimum === undefined || pt >= minimum) &&
    (exclusiveMinimum === undefined || pt > exclusiveMinimum) &&
    (maximum === undefined || pt <= maximum)
  );
}

/** `0` for `-0`, which would be written as `-0` and shown as `0`. */
function unsigned(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

/** Whether a relative length lies inside the lower bound as far as its sign
 * tells. How many points it comes to is known at layout only, so a negative one
 * is refused where every negative length is, and its size is not checked. */
function signInBounds(value: number, { minimum, exclusiveMinimum }: FieldBounds): boolean {
  // The number nearest 0 with the sign of `value`.
  const nearest = Math.sign(value) * Number.MIN_VALUE;
  return value > 0 || inBounds(nearest, { minimum, exclusiveMinimum });
}

/** A typed length: a bare numeral authors a number, a length in one of `units`
 * its text; either is refused outside the bounds, and so is any other text.
 * `units` are the key's own: a `%` the engine does not take on a key
 * (`letterSpacing`) fails the whole template at parse. */
export function lengthEntry(
  raw: string,
  bounds: FieldBounds,
  units: readonly string[],
): number | string | null | undefined {
  const text = raw.trim();
  if (text === '') {
    return undefined;
  }
  const absolute = readLength(text);
  if (absolute !== null) {
    if (!inBounds(absolute.pt, bounds)) {
      return null;
    }
    if (absolute.unit === null) {
      return unsigned(absolute.pt);
    }
    return units.includes(absolute.unit) ? text : null;
  }
  const relative = readRelativeLength(text);
  if (relative === null || !units.includes(relative.unit)) {
    return null;
  }
  return signInBounds(relative.value, bounds) ? text : null;
}

/** A typed number: refused unless finite and inside the bounds. */
export function numberEntry(raw: string, bounds: FieldBounds): number | null | undefined {
  const text = raw.trim();
  if (text === '') {
    return undefined;
  }
  const value = Number(text);
  return Number.isFinite(value) && inBounds(value, bounds) ? unsigned(value) : null;
}

/** A typed count: a whole number inside the bounds, `null` for anything else.
 * An empty text is no count either; what it means is the field's own. */
export function countEntry(raw: string, bounds: FieldBounds): number | null {
  const value = numberEntry(raw, bounds) ?? null;
  return Number.isInteger(value) ? value : null;
}

/** A typed text: empty removes the key, anything else is written as typed. */
export function textEntry(raw: string): string | undefined {
  return raw.trim() === '' ? undefined : raw;
}
