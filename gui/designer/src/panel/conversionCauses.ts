// The question the reader is owed BEFORE a plain `text:` item becomes a `spans:`
// one (`spanConversion.ts`): which of the item's settings the engine treats
// differently once it holds spans.

import {
  inertValues,
  type ReadFn,
  type StyleSurface,
  styleKeyCondition,
} from '@shojiku/designer-core';
import { cascadeFor } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { styleTarget } from './schema/styleTarget';
import { conditionHolds, verticalIn } from './styleCondition';

/** What changes in the engine's hands once this item holds spans:
 *  - `shrink` / `ellipsis` — the item's `textOverflow` (one value, so at most
 *    one of the two) is one the key catalog says a text with spans draws like
 *    the initial value (`span_overflow_unsupported`);
 *  - `hanging` — the key catalog says hanging punctuation does nothing on a
 *    text with spans in the direction this one runs. */
export type ConversionCause = 'shrink' | 'ellipsis' | 'hanging';

const SPANS_TEXT: StyleSurface = { kind: 'itemStyle', type: 'text', spans: true };

/** The causes that apply to the plain item at `path`, in a fixed order. */
export function conversionCauses(read: ReadFn, path: string): readonly ConversionCause[] {
  const ctx = cascadeFor(read, styleTarget(read, path));
  const out: ConversionCause[] = [];
  const overflow = effectiveValueIn(ctx, 'textOverflow').value;
  const inert = inertValues(SPANS_TEXT, 'textOverflow');
  if ((overflow === 'shrink' || overflow === 'ellipsis') && inert.includes(overflow)) {
    out.push(overflow);
  }
  const hanging = effectiveValueIn(ctx, 'hangingPunctuation').value;
  const acts = conditionHolds(
    styleKeyCondition(SPANS_TEXT, 'hangingPunctuation'),
    verticalIn(ctx) === true,
  );
  if (hanging !== '' && hanging !== 'none' && !acts) {
    out.push('hanging');
  }
  return out;
}
