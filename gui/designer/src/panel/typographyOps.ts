// What the hand-made type fields write: a table band's size (`BandTypeFields`) and a
// text fragment's size or family (`SpanInspector`).

import { keyBounds, type Op } from '@shojiku/designer-core';
import { keyLengthOp, plainTextOp, stepValueOp } from './model';
import { stepOf } from './schema/steps';
import type { StyleFieldSpec } from './styleFieldSpecs';

/** One ▲▼ click on the font size at `keys`, from the value the row shows. */
export function sizeStepOp(
  path: string,
  keys: readonly string[],
  shown: string,
  dir: number,
): Op | null {
  const bounds = keyBounds('Style', 'fontSize');
  return stepValueOp(path, keys, shown, dir, stepOf('Style', 'fontSize'), 'length', bounds);
}

/** A typed size or family of one text fragment; `null` where it is the value the
 * field already shows, or a size the engine would not draw. */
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
    ? keyLengthOp(path, ['style'], { shape: 'Style', key }, raw)
    : plainTextOp(path, ['style', key], raw);
}
