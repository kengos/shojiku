// What one ▲▼ click makes of a catalog-driven length or number
// (`numericControls.tsx`): where it starts, and the value it reaches.

import type { CatalogField, FieldBounds } from '@shojiku/designer-core';
import { readLength, stepLength } from '../../canvas/lengths';
import { stepNumeral } from '../model';
import { boundedStart } from './boundedStep';
import { inBounds } from './entries';
import { scalarText } from './fieldEdit';
import type { SpecOf } from './scalarControls';
import { stepOf, stepsFromEmpty } from './steps';
import type { SchemaContext } from './widgetTypes';

/** Where the ▲▼ start: the value the field shows, its placeholder included, else
 * the catalog's initial value, else 0; moved into the bounds (`boundedStart`). */
function stepStart(shownText: string | undefined, { initial }: CatalogField, bounds: FieldBounds) {
  return boundedStart(shownText ?? scalarText(initial) ?? '0', bounds);
}

/** A bare number or a `pt` length moved by `by` points, with every decimal it was
 * typed with; `null` where the step cannot move it. */
function steppedPoints(shown: string, by: number): number | string | null {
  const text = shown.trim();
  const numeral = text.replace(/pt$/, '');
  const next = stepNumeral(numeral, by);
  if (next === null) {
    return null;
  }
  return numeral === text ? Number(next) : `${next}pt`;
}

/** The value one ▲▼ click in `dir` authors over the shown length or number, moved
 * by `step` (points for a length) and keeping its unit; `null` when the shown
 * text cannot be stepped (empty, a relative unit) or the value to be written
 * is outside the bounds. A unit other than `pt` has the decimals `stepLength`
 * gives it, since the step is not a round number of it. */
export function steppedMeasure(
  shown: string,
  dir: 1 | -1,
  bounds: FieldBounds,
  step: number,
): number | string | null {
  const length = readLength(shown);
  if (length === null) {
    return null;
  }
  const next =
    length.unit === null || length.unit === 'pt'
      ? steppedPoints(shown, dir * step)
      : stepLength(shown, dir, step);
  const reached = readLength(next);
  return reached !== null && inBounds(reached.pt, bounds) ? next : null;
}

/** The display one ▲▼ click leaves in the field, or `null` where it cannot step.
 * `context.shape` is the one `field` is a key of, `text` the field's own value (`''` =
 * unset) and `placeholder` the one it shows while unset. A key with no value to
 * start from while it is unset (`stepsFromEmpty`) does not step then. */
export function measureStep(
  { shape, gridStep }: Pick<SchemaContext, 'shape' | 'gridStep'>,
  field: CatalogField,
  text: string,
  placeholder: string | undefined,
  dir: 1 | -1,
): string | null {
  if (text === '' && !stepsFromEmpty(shape, field.key)) {
    return null;
  }
  // The place works the value out itself, as manuscript paper does the size of its
  // text, so there is none to start from.
  const shown = text === '' ? placeholder : text;
  if (shown === undefined && field.initial === null) {
    return null;
  }
  const { bounds } = field.spec as SpecOf<'length' | 'number'>;
  const start = stepStart(shown, field, bounds);
  const next = steppedMeasure(start, dir, bounds, stepOf(shape, field.key, gridStep));
  return next === null ? null : String(next);
}
