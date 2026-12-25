// The resize drag's plan: per axis, a leading-edge handle moves position AND
// size while a trailing-edge one moves size only, the moving edge guide-snaps
// to sibling edges (else the moved value grid-snaps), and the size clamps at
// the minimum a drag may leave. Only the keys the handle TOUCHES must be
// writable in their authored form — an untouched relative `w` never blocks a
// vertical drag — and the commit stays changed-keys-only like every other plan.

import type { ReadFn } from '@shojiku/designer-core';
import type { BoxRect, PlacedBox } from '../engine/types';
import { record } from '../wire/record';
import { type Axis, rectEnd } from './geometry';
import { type AxisGuide, axisGuide, type GuideLine, guideLineFor } from './guides';
import { ptLength } from './lengths';
import { baseLength, manipulationFor } from './manipulate';
import {
  axisOps,
  guideTargets,
  type ManipulationPlan,
  MIN_SIZE_PT,
  type SnapOptions,
  snappedTarget,
  sourceRect,
} from './plan';
import { type Handle, handleKeys } from './resizeHandles';

interface AxisResize {
  readonly position: number;
  readonly size: number;
  readonly guide: AxisGuide | null;
}

/** One axis of a resize: leading-edge handles move position + size, trailing-
 * edge handles move size only; the moving edge guide-snaps to sibling edges,
 * else the moved value grid-snaps; the size clamps at {@link MIN_SIZE_PT}. */
function resizeAxis(
  leading: boolean,
  trailing: boolean,
  basePos: number,
  baseSize: number,
  source: BoxRect,
  delta: number,
  axis: Axis,
  siblings: readonly BoxRect[],
  opts: SnapOptions,
): AxisResize {
  if (trailing) {
    const edge = rectEnd(source, axis) + delta;
    const guide = axisGuide([edge], siblings, axis, opts.threshold);
    const size = snappedTarget(baseSize, delta, guide, opts);
    return { position: basePos, size: Math.max(size, MIN_SIZE_PT), guide };
  }
  if (leading) {
    const edge = source[axis] + delta;
    const guide = axisGuide([edge], siblings, axis, opts.threshold);
    const position = snappedTarget(basePos, delta, guide, opts);
    const size = Math.max(baseSize - (position - basePos), MIN_SIZE_PT);
    return { position: basePos + (baseSize - size), size, guide };
  }
  return { position: basePos, size: baseSize, guide: null };
}

/** Plan a resize drag from `handle` at `delta` (page pt). Same validity /
 * changed-keys-only rules as `planMove`; a handle touching a key whose
 * authored form cannot be written back (relative units) yields `null`. */
export function planResize(
  read: ReadFn,
  pageBoxes: readonly PlacedBox[],
  path: string,
  handle: Handle,
  delta: { readonly x: number; readonly y: number },
  opts: SnapOptions,
): ManipulationPlan | null {
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y)) {
    return null;
  }
  const ability = manipulationFor(read, path);
  if (ability.kind !== 'move') {
    return null;
  }
  const source = sourceRect(pageBoxes, path);
  if (source === null) {
    return null;
  }
  let child: Record<string, unknown> | undefined;
  // Not `readRecord`: `manipulationFor` above has already refused a path that
  // holds no map. When this second read of the same path throws, the resize is
  // refused instead of being computed from the laid-out size.
  try {
    child = record(read(path));
  } catch {
    return null;
  }
  const box = record(child?.box) ?? {};
  const keys = handleKeys(handle);
  // Only the touched size keys must be writable in their authored form — an
  // untouched relative `w` (say `"100%"` under an n/s handle) never blocks
  // the drag; its base is a placeholder that emits no op.
  const baseW = keys.includes('w') ? baseLength(box.w, source.w) : ptLength(source.w);
  const baseH = keys.includes('h') ? baseLength(box.h, source.h) : ptLength(source.h);
  if (baseW === null || baseH === null) {
    return null;
  }
  const baseX = ability.x;
  const baseY = ability.y;
  const siblings = guideTargets(pageBoxes, path, opts.bypass);
  const horizontal = resizeAxis(
    handle.includes('w'),
    handle.includes('e'),
    baseX.pt,
    baseW.pt,
    source,
    delta.x,
    'x',
    siblings,
    opts,
  );
  const vertical = resizeAxis(
    handle.includes('n'),
    handle.includes('s'),
    baseY.pt,
    baseH.pt,
    source,
    delta.y,
    'y',
    siblings,
    opts,
  );
  const ghost: BoxRect = {
    x: source.x + (horizontal.position - baseX.pt),
    y: source.y + (vertical.position - baseY.pt),
    w: source.w + (horizontal.size - baseW.pt),
    h: source.h + (vertical.size - baseH.pt),
  };
  const targets = {
    x: { base: baseX, target: horizontal.position },
    y: { base: baseY, target: vertical.position },
    w: { base: baseW, target: horizontal.size },
    h: { base: baseH, target: vertical.size },
  } as const;
  const ops = axisOps(
    path,
    keys.map((key) => ({ key, ...targets[key] })),
  );
  if (ops === null) {
    return null;
  }
  const guides: GuideLine[] = [];
  if (horizontal.guide !== null) {
    guides.push(guideLineFor(horizontal.guide, ghost, 'x'));
  }
  if (vertical.guide !== null) {
    guides.push(guideLineFor(vertical.guide, ghost, 'y'));
  }
  return { ops, ghost, guides };
}
