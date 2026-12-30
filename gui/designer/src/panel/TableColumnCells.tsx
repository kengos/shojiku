// The column sheet's cell parts: the row-heading cell, the placeholder cell a
// `cell:`/unbound column shows, the two raw-input cells (label, width), and the
// per-column alignment ROW — the SHARED `AlignSegment` over each column's
// cascade-effective value, one control wherever a `textAlign` is picked. The row
// lives here rather than in the sheet because the sheet is the grid layout and
// nothing else, and because resolving a cascade per column would not fit its
// budget.
// Each editable cell is value-keyed by its OWN value at the call site, so a
// commit in one cell never discards an in-progress edit in another.

import type { Op } from '@shojiku/designer-core';
import type { EffectiveValue } from '../toolbar/effective';
import { alignWire, shownAlign } from '../toolbar/wire';
import { IconGrip } from '../ui/icons';
import { AlignSegment } from './bandFieldParts';
import type { ColumnRow } from './columnsModel';
import type { ColumnHeaderDrag } from './useColumnHeaderDrag';

/** A column's own alignment key path, under the column itself. */
const ALIGN_KEYS = ['style', 'textAlign'] as const;

export interface ColumnAlignRowProps {
  readonly columns: readonly ColumnRow[];
  /** `<table>.columns` — each cell's own path is this plus its index. */
  readonly columnsPath: string;
  readonly alignFor: (index: number) => EffectiveValue;
  readonly onOp: (op: Op | null) => void;
}

/** The per-column alignment row: bare cells (a fragment adds no DOM node), so
 * they stay direct children of the sheet's grid. Each segment shows what the
 * column RENDERS with and authors the minimal wire over it — picking the value
 * the row band already supplies authors nothing. */
export function ColumnAlignRow({ columns, columnsPath, alignFor, onOp }: ColumnAlignRowProps) {
  return (
    <>
      {columns.map((_column, index) => {
        const eff = alignFor(index);
        return (
          <AlignSegment
            // biome-ignore lint/suspicious/noArrayIndexKey: positional cell — the control is controlled by its own value, so it re-renders in place when a reorder swaps the data at this position
            key={`a${index}`}
            value={shownAlign(eff)}
            onChange={(next) => onOp(alignWire(`${columnsPath}[${index}]`, ALIGN_KEYS, eff, next))}
          />
        );
      })}
    </>
  );
}

export interface ColumnHeaderRowProps {
  readonly columns: readonly ColumnRow[];
  readonly drag: ColumnHeaderDrag;
  readonly reorderLabel: string;
}

/** The strip's header row: a corner cell, then one drag handle per column,
 * plus the drop line a header drag paints down the whole column strip.
 * Returns bare cells (a fragment adds no DOM node), so they stay direct
 * children of the sheet's grid; the line is absolutely positioned in that grid,
 * so it takes no grid cell. */
export function ColumnHeaderRow({ columns, drag, reorderLabel }: ColumnHeaderRowProps) {
  return (
    <>
      <span />
      {columns.map((column, index) => (
        <button
          // biome-ignore lint/suspicious/noArrayIndexKey: positional cell — read-only, so it re-renders in place when a reorder swaps the data at this position
          key={`h${index}`}
          type="button"
          ref={(el) => drag.setRef(index, el)}
          aria-label={reorderLabel}
          className="flex cursor-grab touch-none items-center gap-1 rounded-md border border-border bg-chrome px-2 py-1 text-sm active:cursor-grabbing"
          onPointerDown={drag.onPointerDown(index)}
          onPointerMove={drag.onPointerMove}
          onPointerUp={drag.onPointerUp}
          onPointerCancel={drag.onPointerCancel}
          onKeyDown={drag.onKeyDown(index)}
        >
          <IconGrip size={14} className="shrink-0 text-muted" />
          <span className="truncate">{column.label}</span>
        </button>
      ))}
      {drag.lineX === null ? null : (
        <span
          data-drop=""
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 rounded-full bg-accent"
          style={{ left: drag.lineX }}
        />
      )}
    </>
  );
}

/** The read-only sample-data preview cell. It renders under the `textAlign` the
 * column's body cells are drawn with, so the alignment row above it is showing its
 * own effect — the cheapest possible preview, and the reason the alignment row
 * belongs in this sheet rather than only in the single-column form. */
export function ColumnSampleCell({
  value,
  textAlign,
}: {
  readonly value: unknown;
  readonly textAlign: string;
}) {
  return (
    <output
      className="truncate rounded-md border border-transparent px-2 py-1 text-sm text-muted"
      style={{ textAlign: alignStyle(textAlign) }}
    >
      {displaySample(value)}
    </output>
  );
}

/** The engine's three `TextAlign` keywords are the only values that reach a
 * style; anything else a document carries is ignored rather than passed on. */
function alignStyle(value: string): 'left' | 'center' | 'right' | undefined {
  return value === 'left' || value === 'center' || value === 'right' ? value : undefined;
}

/** The sample cell's display string: primitives verbatim, structured values as
 * bounded JSON, absent as ''. React escapes; the cap stops a hostile paste from
 * bloating the DOM. */
export function displaySample(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }
  const text =
    typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

export function RowLabel({ children }: { readonly children: React.ReactNode }) {
  return (
    <span className="flex items-center pr-2 text-sm font-medium text-muted whitespace-nowrap">
      {children}
    </span>
  );
}

/** A placeholder cell (a cell/unbound column's absent binding or format). */
export function MutedCell() {
  return (
    <span aria-hidden="true" className="flex items-center px-2 text-muted">
      —
    </span>
  );
}
