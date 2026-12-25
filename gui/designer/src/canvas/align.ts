// Pure align/distribute model for a multi-selection of absolutely placed
// items. Given the selected paths, resolve each to its authored x/y base
// (via `manipulationFor`) and its page rect (via `sourceRect`), keep only the
// movable ones found on the given page, and author a changed-keys-only op
// batch (`setScalar box.x`/`box.y`) that aligns their edges/centers to the
// selection's bounding box, or distributes the middle items at equal gaps. One
// `applyAll` upstream = one undo step (AI parity — the SAME wire a hand-move
// authors). Movable-subset only: a non-movable / relative-unit / ambiguous
// (duplicate path) / hostile item is skipped, never crashes the batch. Like
// the rest of the canvas models, DOM-free and never throws — classification
// reads the DOCUMENT, geometry comes from the engine's inspect rects.

import type { Op, ReadFn } from '@shojiku/designer-core';
import type { BoxRect, PlacedBox } from '../engine/types';
import { type Axis, axisSpan, isFiniteRect, rectEnd, rectSize } from './geometry';
import type { AuthoredLength } from './lengths';
import { manipulationFor } from './manipulate';
import { axisOp, sourceRect } from './plan';

/** The six edge/center alignments (three per axis). */
export type AlignKind = 'left' | 'centerX' | 'right' | 'top' | 'middle' | 'bottom';
/** The two equal-gap distributions. */
export type DistributeKind = 'horizontal' | 'vertical';

/** A resolved target: the movable item's path, its page rect (pt), and the
 * authored x/y bases the changed-keys ops commit against. */
interface Target {
  readonly path: string;
  readonly rect: BoxRect;
  readonly x: AuthoredLength;
  readonly y: AuthoredLength;
}

/** Minimum items an align acts on; distribute needs one more (a fixed pair of
 * ends plus at least one item to move between them). */
export const MIN_ALIGN = 2;
export const MIN_DISTRIBUTE = 3;

/** Resolve `paths` to their movable targets on `pageBoxes`, in order, deduped
 * by path (a caller may pass the primary alongside the multi-set). A path that
 * is not movable, uses a relative unit (`manipulationFor` → not `move`), or
 * has ambiguous/absent geometry (`sourceRect` → null) is skipped. */
export function alignTargets(
  read: ReadFn,
  pageBoxes: readonly PlacedBox[],
  paths: readonly string[],
): readonly Target[] {
  const out: Target[] = [];
  const seen = new Set<string>();
  for (const path of paths) {
    if (seen.has(path)) {
      continue;
    }
    seen.add(path);
    const ability = manipulationFor(read, path);
    if (ability.kind !== 'move') {
      continue;
    }
    const rect = sourceRect(pageBoxes, path);
    // A rect with a non-finite number is skipped, so one bad inspect rect
    // never makes the group's span NaN or infinite.
    if (rect === null || !isFiniteRect(rect)) {
      continue;
    }
    out.push({ path, rect, x: ability.x, y: ability.y });
  }
  return out;
}

/** How many of `paths` are movable on the page — the toolbar's enable gate
 * (`>= MIN_ALIGN` aligns, `>= MIN_DISTRIBUTE` distributes). */
export function movableCount(
  read: ReadFn,
  pageBoxes: readonly PlacedBox[],
  paths: readonly string[],
): number {
  return alignTargets(read, pageBoxes, paths).length;
}

const HORIZONTAL_ALIGN = new Set<AlignKind>(['left', 'centerX', 'right']);

/** The op moving one target's leading edge to `newLead` (page pt), or null
 * when the value is unchanged / cannot be written back in the authored form. */
function moveOp(
  t: Target,
  key: Axis,
  base: AuthoredLength,
  currentLead: number,
  newLead: number,
): Op | null {
  const op = axisOp(t.path, key, base, base.pt + (newLead - currentLead));
  return op ?? null;
}

/** Author the op batch aligning every movable target's edge/center to the
 * selection's bounding box on the relevant axis. Fewer than {@link MIN_ALIGN}
 * movable targets → no ops. An already-aligned item emits nothing (changed
 * keys only), so re-applying is idempotent. */
export function alignOps(
  read: ReadFn,
  pageBoxes: readonly PlacedBox[],
  paths: readonly string[],
  kind: AlignKind,
): readonly Op[] {
  const targets = alignTargets(read, pageBoxes, paths);
  if (targets.length < MIN_ALIGN) {
    return [];
  }
  const axis: Axis = HORIZONTAL_ALIGN.has(kind) ? 'x' : 'y';
  const { start: lo, end: hi } = axisSpan(
    targets.map((t) => t.rect),
    axis,
  );
  const ops: Op[] = [];
  for (const t of targets) {
    const s = rectSize(t.rect, axis);
    const newLead =
      kind === 'left' || kind === 'top'
        ? lo
        : kind === 'right' || kind === 'bottom'
          ? hi - s
          : (lo + hi) / 2 - s / 2; // centerX / middle
    const op = moveOp(t, axis, t[axis], t.rect[axis], newLead);
    if (op !== null) {
      ops.push(op);
    }
  }
  return ops;
}

/** Author the op batch distributing the MIDDLE targets at equal edge-to-edge
 * gaps; the two extreme items stay put. Fewer than {@link MIN_DISTRIBUTE}
 * movable targets → no ops. */
export function distributeOps(
  read: ReadFn,
  pageBoxes: readonly PlacedBox[],
  paths: readonly string[],
  kind: DistributeKind,
): readonly Op[] {
  const targets = alignTargets(read, pageBoxes, paths);
  if (targets.length < MIN_DISTRIBUTE) {
    return [];
  }
  const axis: Axis = kind === 'horizontal' ? 'x' : 'y';
  const sorted = [...targets].sort((p, q) => p.rect[axis] - q.rect[axis]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = rectEnd(last.rect, axis) - first.rect[axis];
  const totalSize = sorted.reduce((sum, t) => sum + rectSize(t.rect, axis), 0);
  const gap = (span - totalSize) / (sorted.length - 1);
  const ops: Op[] = [];
  let cursor = rectEnd(first.rect, axis) + gap;
  for (let i = 1; i < sorted.length - 1; i += 1) {
    const t = sorted[i];
    const op = moveOp(t, axis, t[axis], t.rect[axis], cursor);
    if (op !== null) {
      ops.push(op);
    }
    cursor += rectSize(t.rect, axis) + gap;
  }
  return ops;
}
