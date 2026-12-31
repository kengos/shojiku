// The two numeric look keys whose wire grammar the shared length builders do
// not guard: `letterSpacing` (a signed length that refuses `%`, held to the
// engine's range) and `opacity` (a 0..1 alpha the panel shows as a percentage).
// Both refuse — return `null`, dispatch nothing — rather than author a value
// the engine answers with an `invalid_*` diagnostic and ignores.

import { composeDecoration, type Decoration, hasLineThrough, hasUnderline } from '../text/spanRuns';
import { engineDefault } from './engineDefaults';

const SIGNED_NUMERAL = /^-?\d+(?:\.\d+)?$/;
/** A value longer than this is refused rather than written (a hostile paste). */
const MAX_CHARS = 16;

/** An `opacity` wire value as the percentage the field shows (`0.5` → `50`), or
 * the raw text when it is not a number the field can express. At most one
 * decimal: the engine's alpha has no finer meaning on paper. */
export function opacityPercent(value: string): string {
  if (value === '' || !SIGNED_NUMERAL.test(value)) {
    return value;
  }
  return String(Number((Number(value) * 100).toFixed(1)));
}

/** A typed percentage (with or without a trailing `%`) as the 0..1 fraction
 * it stands for, clamped to 0..100 first; `undefined` for an empty entry and
 * `null` for one that is not a number. */
export function fractionFromPercent(entry: string): number | null | undefined {
  const text = entry.trim().replace(/%$/, '').trim();
  if (text === '') {
    return undefined;
  }
  if (text.length > MAX_CHARS || !SIGNED_NUMERAL.test(text)) {
    return null;
  }
  const percent = Math.min(100, Math.max(0, Number(text)));
  return Number((percent / 100).toFixed(3));
}

/** ▲▼ step for the opacity field, in percentage points. */
export const OPACITY_STEP = 10;

/** The percentage `opacity` draws at where nothing in the document sets it. */
function unsetOpacity(): string {
  return opacityPercent(engineDefault('opacity'));
}

/** The percentage one ▲▼ click produces, clamped to 0..100; `null` at the
 * bound or over a value that is not a number. `shown` is what the field shows;
 * an empty one steps from `unset`. */
export function steppedOpacity(shown: string, dir: number, unset = unsetOpacity()): string | null {
  const base = shown === '' ? unset : shown;
  if (!SIGNED_NUMERAL.test(base)) {
    return null;
  }
  const next = Number((Number(base) + dir * OPACITY_STEP).toFixed(1));
  const clamped = String(Math.min(100, Math.max(0, next)));
  return clamped === base ? null : clamped;
}

/** `current` with `line` flipped, keeping the other line — or, against an
 * engine that takes one line at a time (`combined` false), dropping it when
 * `line` turns on. */
export function toggledDecoration(
  current: Decoration,
  line: 'underline' | 'line_through',
  combined: boolean,
): Decoration {
  const underline = line === 'underline' ? !hasUnderline(current) : hasUnderline(current);
  const lineThrough = line === 'line_through' ? !hasLineThrough(current) : hasLineThrough(current);
  const turnedOn = line === 'underline' ? underline : lineThrough;
  return combined || !turnedOn
    ? composeDecoration(underline, lineThrough)
    : composeDecoration(line === 'underline', line === 'line_through');
}
