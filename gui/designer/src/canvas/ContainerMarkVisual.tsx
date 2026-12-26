// The container mark: the dashed outline the canvas draws on a selected (or
// hover-highlighted) container, its direct children's slot guides, and a kind
// chip naming what the container is. Purely decorative — never hit-testable,
// and nothing for a screen reader beyond the property panel's own labels.

import type { PlacedBox } from '../engine/types';
import { ownerPathOf } from '../tree/itemsPath';
import { chipBaseline, chipWidth } from './chipText';
import { scaleRect } from './geometry';

/** Container-chip geometry in overlay px (decorative, like the handles). */
const CHIP_HEIGHT_PX = 16;
const CHIP_FONT_PX = 10;
const CHIP_PAD_PX = 6;

/** A container mark the Designer computes: the selected container and/or the
 * parent-card hover target — dashed outline + slot guides + a kind chip. */
export interface ContainerMark {
  readonly path: string;
  /** The localized chip text, e.g. the localized container-row chip. */
  readonly label: string;
}

/** One container mark's visuals: the dashed outline on every box carrying the
 * mark's path (repeat fragments share paths), dashed slot guides on its direct
 * children, and the kind chip at the first box's top-left (clamped inside the
 * page when the container sits at the top edge). Decorative only — never
 * hit-testable, nothing for a screen reader beyond the panel's own labels. */
export function ContainerMarkVisual({
  mark,
  boxes,
  scale,
}: {
  readonly mark: ContainerMark;
  readonly boxes: readonly PlacedBox[];
  readonly scale: number;
}) {
  const hits = boxes.filter((box) => box.path === mark.path);
  if (hits.length === 0) {
    return null;
  }
  const slots = boxes.filter((box) => ownerPathOf(box.path) === mark.path);
  const first = scaleRect(hits[0].border, scale);
  const chipY = first.y >= CHIP_HEIGHT_PX + 2 ? first.y - CHIP_HEIGHT_PX - 2 : first.y;
  return (
    <g className="sj-container-mark" style={{ pointerEvents: 'none' }}>
      {hits.map((box, index) => {
        const r = scaleRect(box.border, scale);
        return (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: repeat fragments share one path; the list is regenerated wholesale per snapshot.
            key={`${index}:${box.path}`}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill="none"
            stroke="#c2402a"
            strokeWidth={1.5}
            strokeDasharray="5 3"
          />
        );
      })}
      {slots.map((box, index) => {
        const r = scaleRect(box.border, scale);
        return (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: repeat fragments share one path; the list is regenerated wholesale per snapshot.
            key={`${index}:${box.path}`}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill="none"
            stroke="#c2402a"
            strokeOpacity={0.45}
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        );
      })}
      <rect
        className="sj-container-chip"
        x={first.x}
        y={chipY}
        width={chipWidth(mark.label, CHIP_FONT_PX, CHIP_PAD_PX)}
        height={CHIP_HEIGHT_PX}
        rx={3}
        fill="#c2402a"
      />
      <text
        x={first.x + CHIP_PAD_PX}
        y={chipBaseline(chipY, CHIP_HEIGHT_PX, CHIP_FONT_PX)}
        fontSize={CHIP_FONT_PX}
        fill="#ffffff"
      >
        {mark.label}
      </text>
    </g>
  );
}
