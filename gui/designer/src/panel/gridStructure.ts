// Pure model for the grid column/row steppers (child layout, grid mode). A column or
// row change is ONE applyAll batch (one undo step) that re-chunks the container's
// CELLS — the children the engine lays out in the grid (`isFlexItem`; a positioned
// child or a `line` occupies no cell and is never moved, counted or dropped) — in
// their FILL order (`gridLines.ts`): across-then-down a column change pads or trims
// every row and a row change adds or drops whole rows; down-then-across
// (`direction: column`) the two swap. `box.columns` follows in its own form (a
// count stays a count, a track LIST gains copies of its last track or loses
// trailing ones, `gridTracks.ts`), and an authored `box.rows` follows a row change
// (a count is rewritten, a longer list trimmed — rows past a list are implicit
// auto). Existing cells keep their nodes and fill order; new cells are honest
// placeholder text children (the scaffold's slot). Framework-free so the index
// math and the content-drop detection are exhaustively unit-testable; the panel
// stays thin. Every op is a designer-core `Op` (AI parity).
//
// The engine wire (docs/engine/grid.md): `box.columns` is a count or a track
// list; rows beyond an explicit list are implicit auto. A grid with a spanning
// child is not re-chunked here at all — its cells no longer map one to a slot,
// so the panel withholds the steppers (`GridSection`).

import type { Op, ReadFn } from '@shojiku/designer-core';
import { itemsOf } from '../tree/itemsPath';
import { relineOps, resizeLinesOps } from './gridLines';
import { clampInt, gridState } from './gridState';
import { mostTracks, trackListResizeOps } from './gridTracks';

/** A grid col/row plan: the batch to apply, and whether it DROPS any
 * content-bearing cell (the panel confirms before a lossy shrink; an
 * all-placeholder shrink is silent). An empty `ops` means no change. */
export interface GridPlan {
  readonly ops: readonly Op[];
  readonly drops: boolean;
}

const NO_CHANGE: GridPlan = { ops: [], drops: false };

/** The column or row count a typed entry asks for; `null` where it asks for none.
 * A cleared field is a non-commit, not a count: `Number('')` is 0, which would
 * clamp to 1 and silently collapse the grid on a mere blur. */
export function typedTrackCount(raw: string): number | null {
  const text = raw.trim();
  const count = Number(text);
  return text === '' || !Number.isFinite(count) ? null : Math.round(count);
}

/** The batch that changes the grid's column count to `newCols` (clamped to 1 and the
 * most columns the engine lays out), keeping the row count: across-then-down every
 * row is padded or trimmed; down-then-across whole columns are appended or dropped.
 * `box.columns` follows in its authored form. */
export function gridColumnsPlan(
  read: ReadFn,
  path: string,
  newCols: number,
  defaultText: string,
): GridPlan {
  const state = gridState(read, path);
  if (state === null) {
    return NO_CHANGE;
  }
  const target = clampInt(
    newCols,
    1,
    mostTracks('columns', Array.isArray(state.columns) ? 'list' : 'count'),
  );
  if (target === state.cols) {
    return NO_CHANGE;
  }
  const seqPath = itemsOf(path);
  const rows = Math.ceil(state.cells.length / state.cols);
  const edit = state.byColumn
    ? resizeLinesOps(state, seqPath, rows, target, defaultText)
    : relineOps(state, seqPath, state.cols, target, defaultText);
  const columnsOps: Op[] = Array.isArray(state.columns)
    ? trackListResizeOps(path, 'columns', state.columns, target)
    : [{ op: 'setScalar', path, keys: ['box', 'columns'], value: target }];
  return { ops: [...edit.ops, ...columnsOps], drops: edit.drops };
}

/** What a row-count change does to an authored `box.rows`: a COUNT follows the
 * new count (equal rows, as before), up to the most it can be; a LIST is trimmed
 * when it is longer (rows past a list are implicit, so a shorter one needs
 * nothing); absent stays absent. */
function rowsKeyOps(path: string, rows: unknown, target: number): Op[] {
  if (typeof rows === 'number') {
    const value = Math.min(target, mostTracks('rows', 'count'));
    return [{ op: 'setScalar', path, keys: ['box', 'rows'], value }];
  }
  if (Array.isArray(rows) && rows.length > target) {
    return trackListResizeOps(path, 'rows', rows, target);
  }
  return [];
}

/** The batch that changes the grid's ROW count to `newRows` (clamped to 1 and the
 * most a row count can be, or the rows there are where they are more), keeping the
 * column count: across-then-down whole rows are appended or dropped (a ragged last
 * row fills up on the way); down-then-across every column is padded or trimmed. An
 * authored `box.rows` follows (`rowsKeyOps`): the engine keeps every listed row, so
 * a longer list would leave empty rows behind. */
export function gridRowsPlan(
  read: ReadFn,
  path: string,
  newRows: number,
  defaultText: string,
): GridPlan {
  const state = gridState(read, path);
  if (state === null) {
    return NO_CHANGE;
  }
  const rows = Math.ceil(state.cells.length / state.cols);
  // Rows no key states have no cap in the engine, but a huge count would author a huge
  // child list, so none are added past what a count can be. The rows a document has past
  // that stay: a higher count takes none away. A batch over `MAX_BATCH_OPS` is rejected
  // whole by the op layer.
  const target = clampInt(newRows, 1, Math.max(rows, mostTracks('rows', 'count')));
  if (target === rows) {
    return NO_CHANGE;
  }
  const seqPath = itemsOf(path);
  const edit = state.byColumn
    ? relineOps(state, seqPath, rows, target, defaultText)
    : resizeLinesOps(state, seqPath, state.cols, target, defaultText);
  return { ops: [...edit.ops, ...rowsKeyOps(path, state.rows, target)], drops: edit.drops };
}

/** The current row count shown by the row stepper: `ceil(children / columns)`,
 * or `null` when the node is not a grid. */
export function gridRowCount(read: ReadFn, path: string): number | null {
  const state = gridState(read, path);
  return state === null ? null : Math.ceil(state.cells.length / state.cols);
}
