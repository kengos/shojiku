// What the panel's type fields write: an item's size and line height
// (`TypographyFields`), a table band's size (`BandTypeFields`) and a text
// fragment's size or family (`SpanInspector`).

import { keyBounds, type Op } from '@shojiku/designer-core';
import { lengthOp, numberOp, plainTextOp, stepValueOp } from './model';
import type { StyleFieldSpec } from './styleFieldSpecs';

/** Stepper increments. A font SIZE steps by 1pt (a grid jump is far too coarse
 * for type); a plain-number ratio (lineHeight) steps by 0.1. */
const FONT_SIZE_STEP_PT = 1;
const NUMBER_STEP = 0.1;

/** A style key the ▲▼ rows edit: a length or a plain number. */
export interface MeasureSpec {
  readonly key: string;
  readonly kind: 'length' | 'number';
}

/** A typed size or line height of the item at `path`. */
export function typographyOp(path: string, { key, kind }: MeasureSpec, raw: string): Op | null {
  const keys = ['style', key];
  return kind === 'number' ? numberOp(path, keys, raw) : lengthOp(path, keys, raw);
}

/** One ▲▼ click on a size or line height, from the value the row shows. */
export function typographyStepOp(
  path: string,
  { key, kind }: MeasureSpec,
  shown: string,
  dir: number,
): Op | null {
  const step = kind === 'number' ? NUMBER_STEP : FONT_SIZE_STEP_PT;
  return stepValueOp(path, ['style', key], shown, dir, step, kind, keyBounds('Style', key));
}

/** One ▲▼ click on the font size at `keys`, a band's own style. */
export function bandSizeStepOp(
  path: string,
  keys: readonly string[],
  shown: string,
  dir: number,
): Op | null {
  const bounds = keyBounds('Style', 'fontSize');
  return stepValueOp(path, keys, shown, dir, FONT_SIZE_STEP_PT, 'length', bounds);
}

/** A typed size or family of one text fragment; `null` where it is the value the
 * field already shows. */
export function spanMetricOp(
  path: string,
  { key, kind }: Pick<StyleFieldSpec, 'key' | 'kind'>,
  current: string,
  raw: string,
): Op | null {
  if (raw === current) {
    return null;
  }
  return kind === 'length'
    ? lengthOp(path, ['style', key], raw)
    : plainTextOp(path, ['style', key], raw);
}
