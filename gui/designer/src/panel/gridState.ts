// The grid container the column/row steppers edit, as their plans need it: its
// column count, its children, and which of them are CELLS — the children the
// grid lays out (`isFlexItem`; a positioned child or a `line` occupies none).
// Split from `gridStructure.ts`, whose plans are the only consumer.

import type { ReadFn } from '@shojiku/designer-core';
import { readContainerNode } from './containerNode';
import { isFlexItem } from './flexParticipants';
import { columnCount, readTracks } from './gridTracks';

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

export interface GridState {
  readonly cols: number;
  readonly items: readonly unknown[];
  /** The child-list index of every CELL, in order. */
  readonly cells: readonly number[];
  /** The authored `columns` / `rows` values (a list is resized in place). */
  readonly columns: unknown;
  readonly rows: unknown;
  /** The grid fills down then across (`direction: column`): its LINES are
   * columns rather than rows. */
  readonly byColumn: boolean;
}

/** The grid container's current column count + children, or `null` when the
 * node at `path` is not a grid container (a read throw is also `null`). */
export function gridState(read: ReadFn, path: string): GridState | null {
  // The ONE container classification (a repeat cell / card frame included),
  // so a grid's steppers work wherever its controls are offered.
  const node = readContainerNode(read, path);
  if (node === null || node.mode !== 'grid') {
    return null;
  }
  const { box, items } = node;
  const cells: number[] = [];
  items.forEach((child, index) => {
    if (isFlexItem(child)) {
      cells.push(index);
    }
  });
  return {
    cols: columnCount(readTracks(box.columns, 'columns')),
    items,
    cells,
    columns: box.columns,
    rows: box.rows,
    byColumn: box.direction === 'column',
  };
}
