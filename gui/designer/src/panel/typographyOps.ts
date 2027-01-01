// What the hand-made size and family fields of a text fragment write (`SpanInspector`).

import type { Op } from '@shojiku/designer-core';
import { keyLengthOp, plainTextOp } from './model';
import type { StyleFieldSpec } from './styleFieldSpecs';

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
