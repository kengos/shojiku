// What a typed entry authors on a numeric field, held to the bounds the catalog
// states for the key. An entry the field refuses returns `null` and writes
// nothing (the input then reseeds to the document's value); an empty one
// returns `undefined`, which removes the key.

import type { FieldBounds } from '@shojiku/designer-core';
import { isFontRelativeLength, readLength } from '../../canvas/lengths';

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

/** A typed length: a bare numeral authors a number, an absolute length its
 * text; either is refused outside the bounds. An `em` / `rem` length is
 * written as typed; any other text is refused — `%` included: the catalog
 * cannot say which keys take it, and one that does not (`letterSpacing`)
 * fails the whole template at parse. */
export function lengthEntry(raw: string, bounds: FieldBounds): number | string | null | undefined {
  const text = raw.trim();
  if (text === '') {
    return undefined;
  }
  const length = readLength(text);
  if (length === null) {
    return isFontRelativeLength(text) ? text : null;
  }
  if (!inBounds(length.pt, bounds)) {
    return null;
  }
  return length.unit === null ? unsigned(length.pt) : text;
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

/** A typed text: empty removes the key, anything else is written as typed. */
export function textEntry(raw: string): string | undefined {
  return raw.trim() === '' ? undefined : raw;
}
