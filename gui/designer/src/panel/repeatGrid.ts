// What the DOCUMENT says about an n-up `repeat`'s sheet — its grid, where the
// grid starts, whether it is marked for cutting — and the named ops the
// placement tab's controls dispatch. Framework-free so both halves are
// exhaustively unit testable; `RepeatSection.tsx` stays thin over it.
//
// The wire (docs/engine/repeat.md): `grid.columns`/`grid.rows` are OPTIONAL
// counts, `grid.direction` is `row | column`, the gaps are
// lengths where an axis key wins over the `gap` shorthand, `breakBefore` is
// `page | auto` and `cutMarks` a boolean. Every default is expressed by leaving
// the key out, so each control that picks a default REMOVES its key (the
// minimal-wire rule the rest of the panel follows).
//
// Reads are hostile-input safe in the area's usual way: a non-map `grid`, a
// container where a scalar belongs, or a read that throws all degrade to the
// engine's defaults — never a throw.

import { enumValues, keyBounds, type Op, type ReadFn } from '@shojiku/designer-core';
import { isRelativeLength, readLength, stepLength } from '../canvas/lengths';
import { readRecord, record } from '../wire/record';
import { mostCells } from './engineBounds';
import { shapeDefault, shapeFlag } from './engineDefaults';
import { display } from './itemView';
import { MAX_GAP_PT } from './layoutOps';
import { lengthOp, plainTextOp } from './model';
import { countEntry } from './schema/entries';

/** The engine capability keys the two newer controls are gated on: an engine
 * without them parse-rejects the key. */
export const BREAK_BEFORE_CAPABILITY = 'repeat.breakBefore';
export const CUT_MARKS_CAPABILITY = 'repeat.cutMarks';

/** Cells one sheet may hold. The engine clamps a larger grid
 * (`imposition_grid_clamped`), so a count it would clamp is a count the panel
 * refuses. */
export function maxCellsPerSheet(): number {
  return mostCells('GridSpec');
}

export const GRID_COUNT_KEYS = ['columns', 'rows'] as const;
export const GRID_GAP_KEYS = ['columnGap', 'rowGap'] as const;
export type GridCountKey = (typeof GRID_COUNT_KEYS)[number];
export type GridGapKey = (typeof GRID_GAP_KEYS)[number];

/** The authored sheet, as display strings ('' = unset) plus the EFFECTIVE
 * choices, so a segment or a checkbox always shows what the engine will do. */
export interface RepeatGridView {
  readonly columns: string;
  readonly rows: string;
  readonly columnGap: string;
  readonly rowGap: string;
  /** The `gap` shorthand both axis gaps fall back to ('' = unset). */
  readonly gap: string;
  readonly direction: string;
  /** `breakBefore` is `page` (or unset) — the grid aligns to a fresh sheet. */
  readonly startsOnNewPage: boolean;
  readonly cutMarks: boolean;
}

/** The cells an unset count puts on the sheet along its axis. */
export function defaultCount(key: GridCountKey): string {
  return shapeDefault('GridSpec', key);
}

/** What an axis gap takes while neither it nor the `gap` shorthand is set. */
export function defaultGap(): string {
  return shapeDefault('GridSpec', 'gap');
}

function defaultFillOrder(): string {
  return shapeDefault('GridSpec', 'direction');
}

function defaultBreakBefore(): string {
  return shapeDefault('Item.repeat', 'breakBefore');
}

function defaultCutMarks(): boolean {
  return shapeFlag('Item.repeat', 'cutMarks');
}

/** Read the repeat at `path`. A hostile or absent node reads as the defaults. */
export function readRepeatGrid(read: ReadFn, path: string): RepeatGridView {
  const item = readRecord(read, path) ?? {};
  const grid = record(item.grid) ?? {};
  return {
    columns: display(grid.columns),
    rows: display(grid.rows),
    columnGap: display(grid.columnGap),
    rowGap: display(grid.rowGap),
    gap: display(grid.gap),
    // A value outside the vocabulary is not echoed as a selection: it would
    // misreport what the engine does with it (it refuses to parse it).
    direction:
      enumValues('GridDirection').find((order) => order === grid.direction) ?? defaultFillOrder(),
    startsOnNewPage:
      (enumValues('BreakBefore').find((value) => value === item.breakBefore) ??
        defaultBreakBefore()) !== 'auto',
    cutMarks: typeof item.cutMarks === 'boolean' ? item.cutMarks : defaultCutMarks(),
  };
}

/** A count's effective value: the engine's default when unset, `null` when the
 * authored text is not a count. One past its largest value is a count still: ▼
 * can bring it back, and it leaves the other axis no room. */
function effectiveCount(key: GridCountKey, raw: string): number | null {
  const { minimum } = keyBounds('GridSpec', key);
  return countEntry(raw.trim() === '' ? defaultCount(key) : raw, { minimum });
}

/** A columns/rows edit. Empty CLEARS the key (the engine's default). A value that is
 * not a whole number in the key's own range, or that would make the sheet hold
 * more than `maxCellsPerSheet` cells alongside the OTHER axis as authored, authors
 * nothing — the field reseeds. */
export function gridCountOp(
  path: string,
  key: GridCountKey,
  raw: string,
  other: string,
): Op | null {
  const keys = ['grid', key];
  if (raw.trim() === '') {
    return { op: 'removeKey', path, keys };
  }
  const value = countEntry(raw, keyBounds('GridSpec', key));
  const across = effectiveCount(key === 'columns' ? 'rows' : 'columns', other) ?? 1;
  if (value === null || value * across > maxCellsPerSheet()) {
    return null;
  }
  return { op: 'setScalar', path, keys, value };
}

/** Whether a count's ▲▼ can act: it is unset, or a readable count. */
export function countSteppable(key: GridCountKey, current: string): boolean {
  return effectiveCount(key, current) !== null;
}

/** Step a count by one whole cell from its EFFECTIVE value (unset steps from
 * the default), through the same guard as a typed value — so ▼ cannot reach 0 and ▲
 * cannot pass the sheet's cap. */
export function gridCountStepOp(
  path: string,
  key: GridCountKey,
  current: string,
  dir: number,
  other: string,
): Op | null {
  const value = effectiveCount(key, current);
  return value === null ? null : gridCountOp(path, key, String(value + dir), other);
}

/** A column/row gap edit — unit-preserving; empty clears the axis key, which
 * hands the axis back to the `gap` shorthand (or to the default). The container gap's
 * ingress rule (`layoutOps.gapOp`), widened by the one thing this wire adds: a
 * RELATIVE gap is legal here (`%` of the region). A negative authors 0 — the
 * engine reads it as 0, and an engine from before the shorthand let it overlap
 * the cells instead — while garbage or an over-cap magnitude authors nothing. */
export function gridGapOp(path: string, key: GridGapKey, raw: string): Op | null {
  return relativeGapOp(path, ['grid', key], raw);
}

/** The gap ingress rule for a gap that may be RELATIVE (`%` of the region):
 * empty clears the key, a negative authors 0, garbage or an over-cap magnitude
 * authors nothing. Shared by the n-up sheet's gaps and the cards' `gap`. */
export function relativeGapOp(path: string, keys: readonly string[], raw: string): Op | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { op: 'removeKey', path, keys };
  }
  const length = readLength(trimmed);
  if (length === null) {
    if (!isRelativeLength(trimmed)) {
      return null;
    }
    return trimmed.startsWith('-')
      ? { op: 'setScalar', path, keys, value: 0 }
      : lengthOp(path, keys, raw);
  }
  if (length.pt > MAX_GAP_PT) {
    return null;
  }
  return length.pt < 0 ? { op: 'setScalar', path, keys, value: 0 } : lengthOp(path, keys, raw);
}

/** A gap ▲▼ step in the authored unit, through the same ingress rule — so ▼
 * from a small gap lands on 0 rather than below it. An unset or relative gap
 * cannot be stepped (its ▲▼ are disabled). */
export function gridGapStepOp(
  path: string,
  key: GridGapKey,
  current: string,
  dir: number,
  step: number,
): Op | null {
  const next = stepLength(current, dir, step);
  return next === null ? null : gridGapOp(path, key, String(next));
}

/** A fill-order pick; the default removes the key. */
export function fillOrderOp(path: string, order: string): Op {
  return plainTextOp(path, ['grid', 'direction'], order === defaultFillOrder() ? '' : order);
}

/** "Start on a new page": `page` when on, `auto` when off (the grid starts
 * under whatever precedes it); the default one removes the key. */
export function newPageOp(path: string, on: boolean): Op {
  const value = on ? 'page' : 'auto';
  return plainTextOp(path, ['breakBefore'], value === defaultBreakBefore() ? '' : value);
}

/** "Draw cut marks": the default removes the key, the other state is written. */
export function cutMarksOp(path: string, on: boolean): Op {
  return on === defaultCutMarks()
    ? { op: 'removeKey', path, keys: ['cutMarks'] }
    : { op: 'setScalar', path, keys: ['cutMarks'], value: on };
}
