// The values of a box that the panel has no field for where the item stands: the
// engine refuses the key there, or the key does nothing. Each is to be seen and
// removed (`NoEffectValues.tsx`).

import type { Op, ReadFn } from '@shojiku/designer-core';
import { isRecord, readRecord } from '../wire/record';
import { type BoxTarget, removeBoxKeyOp } from './boxTarget';
import type { EdgeKey, EdgeSide } from './edgeModel';
import { type FieldValues, isSet, partValues, scalarText, valueAt } from './schema/fieldEdit';
import type { Translate } from './styleLabels';

export interface NoEffectValue {
  readonly label: string;
  /** The value as text; `null` for one with nothing to show. */
  readonly said: string | null;
  /** What removes it. */
  readonly clear: Op;
}

const LABELS = {
  x: 'panel.box.x',
  y: 'panel.box.y',
  w: 'panel.box.w',
  h: 'panel.box.h',
  padding: 'panel.edge.padding',
  margin: 'panel.edge.margin',
  columnSpan: 'panel.layout.span.columns',
  rowSpan: 'panel.layout.span.rows',
  gap: 'panel.layout.gap',
  justifyContent: 'panel.layout.justify',
  alignItems: 'panel.layout.align',
  flexGrow: 'panel.layout.ratio',
} as const;

export type NamedBoxKey = keyof typeof LABELS;

function boxValues(read: ReadFn, box: BoxTarget): FieldValues {
  return partValues(readRecord(read, box.path) ?? {}, box.base) ?? {};
}

function said(value: unknown): string | null {
  const text = scalarText(value) ?? '';
  return text.trim() === '' ? null : text;
}

/** The ones of `keys` that the box holds. */
export function noEffectKeys(
  t: Translate,
  read: ReadFn,
  box: BoxTarget,
  keys: readonly NamedBoxKey[],
): readonly NoEffectValue[] {
  const values = boxValues(read, box);
  return keys
    .filter((key) => isSet(values, key))
    .map((key) => ({
      label: t(LABELS[key]),
      said: said(valueAt(values, key)),
      clear: removeBoxKeyOp(box, key),
    }));
}

/** The ones of `sides` that the padding or the margin names one by one. One number
 * for every side is not theirs alone, so it is none of them. */
export function noEffectSides(
  t: Translate,
  read: ReadFn,
  box: BoxTarget,
  key: EdgeKey,
  sides: readonly EdgeSide[],
): readonly NoEffectValue[] {
  const edge = valueAt(boxValues(read, box), key);
  const values = isRecord(edge) ? edge : {};
  return sides
    .filter((side) => isSet(values, side))
    .map((side) => ({
      label: t('panel.edge.side', { side: t(`panel.edge.${side}`), edge: t(LABELS[key]) }),
      said: said(values[side]),
      clear: removeBoxKeyOp(box, key, side),
    }));
}
