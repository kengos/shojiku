// The border pen's width (`BorderPen.tsx`), typed or stepped. The pen is the
// editor's own state: an edge click or a preset writes it (`borderOps`).

import { borderWidthBounds, capped } from './engineBounds';
import { stepNumeral } from './model';
import { stepOf } from './schema/steps';

/** The thinnest pen: at 0 an edge click would draw nothing. */
const MIN_PEN_PT = 0.5;

function penWidth(width: number): number {
  return capped(Math.max(MIN_PEN_PT, width), borderWidthBounds());
}

/** The width a typed entry sets; `null` where it is not a number. */
export function typedPenWidth(raw: string): number | null {
  const width = Number(raw);
  return Number.isFinite(width) ? penWidth(width) : null;
}

/** The width one ▲▼ click sets; `null` where the step cannot move it. */
export function steppedPenWidth(current: number, dir: 1 | -1): number | null {
  const next = stepNumeral(String(current), dir * stepOf('Style', 'borderWidth'));
  return next === null ? null : penWidth(Number(next));
}
