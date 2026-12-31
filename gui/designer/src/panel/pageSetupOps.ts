// What a page-setup EDIT WRITES: the named `designer-core` op (or batch) each
// control dispatches. The read half — the view these builders take as their
// starting state — is `pageSetupModel.ts`.
//
// Every builder is root-addressed and composes its wire lengths from the number
// inputs, never parsing one back; keys are literal path segments, so nothing a
// document (or a user) supplies ever becomes a key. A builder may DECLINE: a
// null op, or a dimension dropped from a batch, means "nothing is dispatched"
// rather than an op the document model would refuse.

import { keyBounds, type Op } from '@shojiku/designer-core';
import { stepNumeral } from './model';
import {
  type CustomDims,
  defaultOrientation,
  type Orientation,
  type PageView,
} from './pageSetupModel';
import {
  CUSTOM,
  composeDimension,
  convertDimension,
  formatDimension,
  type NamedSize,
  namedSize,
  type SizeUnit,
  unitToPt,
} from './pageSizes';
import { boundedStart } from './schema/boundedStep';
import { inBounds } from './schema/entries';

/** The batch that switches a named size to a custom `{ w, h }`: clear the
 * orientation and size keys that exist (so no `orientation_ignored` warning is
 * left behind and the map is rebuilt clean), then write the current effective
 * dimensions as the seed, in the named size's conventional unit. One undo step. */
function startCustomOps(view: PageView): Op[] {
  const base = view.mode === 'named' ? namedSize(view.sizeName) : undefined;
  const unit: SizeUnit = base?.unit ?? 'mm';
  // A size whose dimensions are unknown starts from A4, which the table has.
  const dims = view.dims ?? (namedSize('A4') as NamedSize);
  const ops: Op[] = [];
  if (view.hasOrientation) {
    ops.push({ op: 'removeKey', keys: ['page', 'orientation'] });
  }
  if (view.hasSizeKey) {
    ops.push({ op: 'removeKey', keys: ['page', 'size'] });
  }
  ops.push({
    op: 'setScalar',
    keys: ['page', 'size', 'w'],
    value: `${formatDimension(dims.w, unit)}${unit}`,
  });
  ops.push({
    op: 'setScalar',
    keys: ['page', 'size', 'h'],
    value: `${formatDimension(dims.h, unit)}${unit}`,
  });
  return ops;
}

/** The ops for a size-select change (dispatched as one transactional batch — a
 * single op is still one undo step): the custom sentinel switches to a custom
 * `{ w, h }`, any engine name overwrites `page.size` with that scalar (the
 * final-key set replaces a scalar or a `{ w, h }` map alike; an existing
 * orientation key stays valid on a named size). */
export function selectSizeOp(view: PageView, chosen: string): Op[] {
  if (chosen === CUSTOM) {
    return startCustomOps(view);
  }
  return [{ op: 'setScalar', keys: ['page', 'size'], value: chosen }];
}

/** The op that turns a named size, for a host with an orientation control of its own
 * (the page setup's is a row of the key catalog, which writes either one): the
 * engine's default clears the key, the other one writes it — or does nothing when
 * it is already absent, so no `key_not_found` op is dispatched. */
export function orientationOp(view: PageView, next: Orientation): Op | null {
  if (next !== defaultOrientation()) {
    return { op: 'setScalar', keys: ['page', 'orientation'], value: next };
  }
  return view.hasOrientation ? { op: 'removeKey', keys: ['page', 'orientation'] } : null;
}

/** Whether the engine takes `value` of `unit` for a side of the paper: it refuses
 * a template with one outside the range the key catalog states. */
function fits(field: 'w' | 'h', value: string, unit: SizeUnit): boolean {
  return inBounds(unitToPt(Number(value), unit), keyBounds('PageSize', field));
}

/** The op for one custom dimension input commit: compose its wire length, or
 * null (nothing dispatched) when the value is not a positive numeral or the
 * engine does not take a paper of that size. */
export function customDimOp(field: 'w' | 'h', value: string, unit: SizeUnit): Op | null {
  const wire = composeDimension(value, unit);
  return wire === null || !fits(field, value, unit)
    ? null
    : { op: 'setScalar', keys: ['page', 'size', field], value: wire };
}

/** The op for one ▲▼ click on a custom dimension: step the DISPLAYED numeral by
 * one of its own unit (the inputs and the unit select share that unit, so a
 * point-sized step would be invisible under `mm` and enormous under `in`), then
 * re-author through `customDimOp`. One past the largest paper starts from that.
 *
 * Going back through that builder is the point: the buttons then cannot reach a
 * value typing the same thing would be refused for. Stepping the last unit off
 * a `1` yields `0`, which `composeDimension` refuses. A dimension is a strictly
 * positive length, so the floor DECLINES rather than clamping — unlike the
 * all-sides margin, whose `0` is legal. `stepNumeral` declines separately when
 * the numeral is too large for the step to move it, which takes an engine without
 * a largest paper. */
export function stepCustomDimOp(field: 'w' | 'h', custom: CustomDims, dir: number): Op | null {
  const { [field]: current, unit } = custom;
  const wire = composeDimension(current, unit);
  if (wire === null) {
    return null;
  }
  const start = boundedStart(wire, keyBounds('PageSize', field));
  // A bound comes back as a bare number of points.
  const next = stepNumeral(start === wire ? current : formatDimension(Number(start), unit), dir);
  return next === null ? null : customDimOp(field, next, unit);
}

/** The batch for a unit-select change: reinterpret both dimensions into the new
 * unit, preserving their physical size. A dimension that fails to convert is
 * dropped from the batch (its wire value is left as-is). None is written where the
 * rounding to the new unit makes a side one the engine does not take. */
export function customUnitOps(custom: CustomDims, next: SizeUnit): Op[] {
  const ops: Op[] = [];
  for (const field of ['w', 'h'] as const) {
    const value = convertDimension(custom[field], custom.unit, next);
    if (value === null) {
      continue;
    }
    const op = customDimOp(field, value, next);
    if (op === null) {
      return [];
    }
    ops.push(op);
  }
  return ops;
}
