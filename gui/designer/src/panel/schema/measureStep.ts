// What one ▲▼ click makes of a catalog-driven length or number
// (`numericControls.tsx`): where it starts, and the value it reaches.

import type { CatalogField, FieldBounds } from '@shojiku/designer-core';
import { readLength, stepLength } from '../../canvas/lengths';
import { inBounds } from './entries';
import { scalarText } from './fieldEdit';
import type { SpecOf } from './scalarControls';

/** One ▲▼ click moves a length or a number by one (pt for a length). */
const STEP = 1;

/** Where the ▲▼ start: the value the field shows, its placeholder included, else
 * the catalog's initial value, else 0. A start below the lower bound moves up to
 * the bound: to 0 in the start's own unit where the bound is 0, else to the bound
 * as a bare number, since a bound is in pt. One the ▲▼ cannot read, such as
 * `2em`, stays as it is. */
function stepStart(shownText: string | undefined, { initial }: CatalogField, bounds: FieldBounds) {
  const start = shownText ?? scalarText(initial) ?? '0';
  const lowest = bounds.minimum ?? bounds.exclusiveMinimum;
  const length = readLength(start);
  if (length === null || lowest === undefined || length.pt >= lowest) {
    return start;
  }
  return lowest === 0 && length.unit !== null ? `0${length.unit}` : String(lowest);
}

/** The value one ▲▼ click in `dir` authors over the shown length or number,
 * keeping its unit; `null` when the shown text cannot be stepped (empty, a
 * relative unit) or the step would leave the bounds. */
export function steppedMeasure(
  shown: string,
  dir: 1 | -1,
  bounds: FieldBounds,
): number | string | null {
  const length = readLength(shown);
  if (length === null || !inBounds(length.pt + dir * STEP, bounds)) {
    return null;
  }
  return stepLength(shown, dir, STEP);
}

/** The display one ▲▼ click leaves in the field, or `null` where it cannot step.
 * `text` is the field's own value (`''` = unset) and `placeholder` the one it
 * shows while unset. */
export function measureStep(
  field: CatalogField,
  text: string,
  placeholder: string | undefined,
  dir: 1 | -1,
): string | null {
  const { bounds } = field.spec as SpecOf<'length' | 'number'>;
  const start = stepStart(text === '' ? placeholder : text, field, bounds);
  const next = steppedMeasure(start, dir, bounds);
  return next === null ? null : String(next);
}
