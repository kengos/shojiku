// A flowing body's region (`sections.body.box`) as the 本文 form edits it. Unlike
// an item's box, the region is all-or-nothing on the wire: the engine reads it
// as a full `BoxSpec` (x, y, w and h all required — `missing field` otherwise),
// and an absent region means the whole margin box. So a one-axis edit is
// completed into the full region with the other axes at the values that mean
// "the whole margin box" (0, 0, 100%, 100%), and an edit that puts every axis
// back at those values removes the region instead — the fields go empty again,
// which is what the hint under them promises.
//
// The space between the items that flow in it (`gap`) is here too: a share of the
// region's height, or an absolute length up to a ceiling of the Designer.
//
// The switch back from fixed positions builds a region too (`topRegion`): the
// topmost item's `y` as its top, so that item stays where it was.

import type { Op, ReadFn } from '@shojiku/designer-core';
import {
  formatLength,
  isNegativeLength,
  isRelativeLength,
  readLength,
  stepLength,
} from '../canvas/lengths';
import { documentContentHeightPt } from '../insert/bandGeometry';
import { isRecord, readRecord, record } from '../wire/record';
import { MAX_GAP_PT } from './layoutOps';
import { lengthOp } from './model';

type Axis = 'x' | 'y' | 'w' | 'h';
const AXES: readonly Axis[] = ['x', 'y', 'w', 'h'];

/** Each axis's value when the region is the whole margin box. */
export const REGION_DEFAULTS: Readonly<Record<Axis, number | string>> = {
  x: 0,
  y: 0,
  w: '100%',
  h: '100%',
};

/** The batch that applies one axis edit (`op`: a `setScalar` or `removeKey` on
 * `['box', axis]`, as the box fields build it) to the body at `path` as a whole
 * region, or `null` when there is nothing to do. */
export function regionOps(read: ReadFn, path: string, op: Op | null): Op[] | null {
  if (op === null || !('keys' in op) || op.keys[0] !== 'box') {
    return null;
  }
  const axis = op.keys[1] as Axis;
  const raw = readRecord(read, path)?.box;
  const current = isRecord(raw);
  const next: Record<string, unknown> = {
    ...REGION_DEFAULTS,
    ...(current ? raw : {}),
  };
  next[axis] = op.op === 'setScalar' ? op.value : REGION_DEFAULTS[axis];
  if (AXES.every((key) => next[key] === REGION_DEFAULTS[key])) {
    return current ? [{ op: 'removeKey', path, keys: ['box'] }] : null;
  }
  const region = Object.fromEntries(AXES.map((key) => [key, next[key]]));
  return [
    { op: 'putValue', path, keys: ['box'], value: region as Record<string, number | string> },
  ];
}

/** The region that keeps the topmost child where it was (`ys`: where each
 * placed child sits, 0 for one with no `y`): the margin box from that `y`
 * down to the footer band (the engine does not keep a flow out of the bands
 * by itself). `null` when a child sits at the margin's top, the document does
 * not state its page height exactly, or the height is not writable. */
export function topRegion(
  read: ReadFn,
  ys: readonly number[],
): Record<string, number | string> | null {
  const top = Math.min(...ys);
  const footer = record(read('sections.footer'))?.height;
  const bottom = typeof footer === 'number' && footer > 0 ? footer : 0;
  const height = (documentContentHeightPt(read) ?? Number.NaN) - bottom - top;
  const h = formatLength(height, null);
  if (!(top > 0 && height > 0) || h === null) {
    return null;
  }
  return { x: 0, y: top, w: '100%', h };
}

/** One ▲▼ step of a field of the body, in pt. */
export const BODY_STEP_PT = 1;

/** The edit that writes the gap at `keys`: a negative one as 0, an absolute one up
 * to the container gap's ceiling (`layoutOps.gapOp`), and a relative one as typed.
 * Empty removes the key; anything else writes nothing. */
export function relativeGapOp(path: string, keys: readonly string[], raw: string): Op | null {
  if (isNegativeLength(raw)) {
    return { op: 'setScalar', path, keys, value: 0 };
  }
  const length = readLength(raw);
  const taken =
    length === null ? raw.trim() === '' || isRelativeLength(raw) : length.pt <= MAX_GAP_PT;
  return taken ? lengthOp(path, keys, raw) : null;
}

/** A ▲▼ step of the gap at `keys` from its current value, or from `unset` when it
 * is empty; `null` when the value cannot be stepped (a relative or garbage one). */
export function relativeGapStepOp(
  path: string,
  keys: readonly string[],
  current: string,
  unset: string,
  dir: 1 | -1,
): Op | null {
  const next = stepLength(current.trim() === '' ? unset : current, dir, BODY_STEP_PT);
  return next === null ? null : relativeGapOp(path, keys, String(next));
}
