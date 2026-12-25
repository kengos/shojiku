// Page-geometry helpers for the insert and image wiring: the content box
// recovered from the last-good render. Pure, so their guard branches are
// unit-testable. (Which band an insert target is lives in
// `insert/flowPlacement`'s `insertTargetBand`, beside the owner it reads.)

import { marginBox } from '../canvas/marginGuide';
import type { PlacedBox } from '../engine/types';
import type { LastGoodPreview } from '../preview/reducer';

/** Which page a client point lands on, converted into that page's pt space
 * with its laid-out boxes — the shared result of the canvas hit-test that
 * the palette drag and the image file drop both plan over. */
export interface PageHit {
  readonly page: number;
  readonly boxes: readonly PlacedBox[];
  readonly point: { readonly x: number; readonly y: number };
}

/** The first rendered page's content box size in pt: the page (px ÷ render
 * scale) minus its margins, or the whole page when the inspect carries no
 * margin. `null` when no page is rendered. */
function contentSize(
  snapshot: LastGoodPreview | null,
): { readonly w: number; readonly h: number } | null {
  const page = snapshot?.pages[0];
  if (snapshot === null || page === undefined) {
    return null;
  }
  const size = { width: page.width / snapshot.scale, height: page.height / snapshot.scale };
  const margin = snapshot.inspect?.margin;
  return margin === undefined ? { w: size.width, h: size.height } : marginBox(size, margin);
}

/** The page content width (pt) an inserted image's default box is clamped to:
 * the first rendered page's width minus the L/R margins, at least 1. A missing
 * render or an empty page falls back to a common A4 content width. */
export function contentWidthPt(snapshot: LastGoodPreview | null): number {
  return Math.max(1, contentSize(snapshot)?.w ?? 480);
}

/** The page content HEIGHT (pt): the twin of `contentWidthPt`, used to place a
 * newly inserted band item near the band it belongs to. Pixel-derived geometry
 * is ceil-inflated, so callers floor it before authoring a coordinate. */
export function contentHeightPt(snapshot: LastGoodPreview | null): number {
  return Math.max(1, contentSize(snapshot)?.h ?? 792);
}
