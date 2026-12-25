// The rubber-band gesture's model — the overlay's OTHER drag, on its own
// `useDrag` machine (see `useOverlayDrag`), so a box drag's bubbling pointer
// events never double-fire it. Kept apart from `overlayDragModel` for the same
// reason: it selects, it never edits the document, and it shares nothing with
// the box drag but the context bundle and the pointer conversion.

import type { BoxRect } from '../engine/types';
import { marqueeRect, marqueeSelection } from './marquee';
import { type OverlayDragContext, type OverlayView, pagePoint } from './overlayDragModel';
import type { DragPoint } from './useDrag';

/** The rubber-band gesture, captured at press: the press point plus whether
 * Shift added to the current selection. */
export interface MarqueeTask {
  readonly startX: number;
  readonly startY: number;
  readonly additive: boolean;
}

/** The rect, in page pt, a rubber band covers between two pointer positions.
 * The live band is painted from it and the release selects with it, so a
 * release selects what the band covered. */
export function sweptRect(view: OverlayView, start: DragPoint, point: DragPoint): BoxRect {
  return marqueeRect(pagePoint(view, start), pagePoint(view, point));
}

/** Commit a released rubber band: map the swept rect (page pt) to the movable
 * items it intersects. */
export function commitMarquee(
  ctx: OverlayDragContext,
  task: MarqueeTask,
  point: DragPoint,
  onMarquee: (paths: readonly string[], additive: boolean) => void,
): void {
  const rect = sweptRect(ctx, { x: task.startX, y: task.startY }, point);
  onMarquee(marqueeSelection(ctx.manipulate.read, ctx.boxes, rect), task.additive);
}
