// Pure canvas geometry over rects and line segments: an axis's size, end and
// center of a rect, the span of several rects, point containment, the finite
// check, a rect moved by an offset, the line drawn across several rects, and
// pt→device-px scaling. The overlay must scale by the SAME `scale` the engine
// rasterized at, so the SVG shapes line up with the painted pixels.

import type { BoxRect } from '../engine/types';

/** A page axis. As a drag axis it is `y` for a column/flow stack and `x` for a
 * `direction: row`. */
export type Axis = 'x' | 'y';

/** A rect's extent along `axis`: `w` for `x`, `h` for `y`. */
export function rectSize(rect: BoxRect, axis: Axis): number {
  return axis === 'x' ? rect.w : rect.h;
}

/** A rect's trailing edge on `axis`: the right edge for `x`, the bottom edge
 * for `y`. */
export function rectEnd(rect: BoxRect, axis: Axis): number {
  return rect[axis] + rectSize(rect, axis);
}

/** The coordinate on `axis` halfway between a rect's two edges. */
export function rectCenter(rect: BoxRect, axis: Axis): number {
  return rect[axis] + rectSize(rect, axis) / 2;
}

/** The smallest leading edge and the largest trailing edge of `rects` on
 * `axis`. No rects gives `{ start: Infinity, end: -Infinity }`, and a NaN
 * coordinate makes the edge it takes part in NaN. */
export function axisSpan(
  rects: readonly BoxRect[],
  axis: Axis,
): { readonly start: number; readonly end: number } {
  let start = Number.POSITIVE_INFINITY;
  let end = Number.NEGATIVE_INFINITY;
  // A loop rather than `Math.min(...)`: a page may hold more boxes than a call
  // can take as arguments.
  for (const rect of rects) {
    start = Math.min(start, rect[axis]);
    end = Math.max(end, rectEnd(rect, axis));
  }
  return { start, end };
}

/** Whether `point` is inside `rect`, all four edges included. This differs from
 * `rectsOverlap` in `marquee.ts`, which treats two rects that only touch as
 * separate. */
export function rectContains(
  rect: BoxRect,
  point: { readonly x: number; readonly y: number },
): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rectEnd(rect, 'x') &&
    point.y >= rect.y &&
    point.y <= rectEnd(rect, 'y')
  );
}

/** Whether all four numbers of a rect are finite (neither NaN nor infinite). */
export function isFiniteRect(rect: BoxRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.w) &&
    Number.isFinite(rect.h)
  );
}

/** `rect` moved by `by`, its size unchanged. */
export function translateRect(
  rect: BoxRect,
  by: { readonly x: number; readonly y: number },
): BoxRect {
  return { x: rect.x + by.x, y: rect.y + by.y, w: rect.w, h: rect.h };
}

/** A straight line between two points. The unit is the caller's: page pt in the
 * models, device px after `scaleSegment`. */
export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** Scale a pt-space segment to device pixels. */
export function scaleSegment(segment: Segment, scale: number): Segment {
  return {
    x1: segment.x1 * scale,
    y1: segment.y1 * scale,
    x2: segment.x2 * scale,
    y2: segment.y2 * scale,
  };
}

/** The line at position `at` on `axis`, perpendicular to `axis`, spanning
 * `rects` along the other axis. */
export function lineAcross(axis: Axis, at: number, rects: readonly BoxRect[]): Segment {
  const { start, end } = axisSpan(rects, axis === 'x' ? 'y' : 'x');
  return axis === 'x'
    ? { x1: at, y1: start, x2: at, y2: end }
    : { x1: start, y1: at, x2: end, y2: at };
}

/** Scale a pt-space rect to device pixels. */
export function scaleRect(rect: BoxRect, scale: number): BoxRect {
  return { x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale };
}

/** The on-screen extent, in device px, a collapsed overlay side is grown to. */
export const MIN_HIT_PX = 6;

/** An overlay rect with any side that is EXACTLY zero grown to `MIN_HIT_PX`
 * about its own centre, so the band straddles what it represents.
 *
 * An axis-aligned `line` has a zero-thickness placement box by design: the box
 * index reports the endpoint bounding box and explicitly hands the hit
 * tolerance to the overlay (`docs/engine/line.md`). An SVG `rect` with a zero
 * side is neither rendered nor pointer-targetable, so without this a rule has
 * no selection outline and can never be clicked on the canvas.
 *
 * Deliberately narrow: only an EXACTLY zero side grows, which is the shape the
 * engine documents. A merely TINY box (a hairline rect at a low zoom) is still
 * hard to hit and is not addressed here — widening the predicate would move
 * every small item's outline, which is a separate decision. */
export function hitRect(rect: BoxRect): BoxRect {
  const grow = (lo: number, size: number): [number, number] =>
    size === 0 ? [lo - MIN_HIT_PX / 2, MIN_HIT_PX] : [lo, size];
  const [x, w] = grow(rect.x, rect.w);
  const [y, h] = grow(rect.y, rect.h);
  return { x, y, w, h };
}
