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

import {
  enumValues,
  type FieldBounds,
  keyBounds,
  type Op,
  type ReadFn,
} from '@shojiku/designer-core';
import { isRelativeLength, readLength, stepLength } from '../canvas/lengths';
import { readRecord, record } from '../wire/record';
import { capped, mostCells } from './engineBounds';
import { shapeDefault, shapeFlag } from './engineDefaults';
import { display } from './itemView';
import { MAX_GAP_PT } from './layoutOps';
import { keyLengthOp, lengthOp, plainTextOp } from './model';
import { boundedStart, steppedCount } from './schema/boundedStep';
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

/** The count an axis has: the engine's default when unset. */
function countText(key: GridCountKey, raw: string): string {
  return raw.trim() === '' ? defaultCount(key) : raw;
}

/** The counts an axis can take: the key's own range, and no more than leave the
 * sheet at `maxCellsPerSheet` cells alongside the OTHER axis as authored. An
 * `other` that is no count leaves the whole range; one past its largest value is a
 * count still, and can leave no count at all. */
function countRange(key: GridCountKey, other: string): FieldBounds {
  const bounds = keyBounds('GridSpec', key);
  const otherKey = key === 'columns' ? 'rows' : 'columns';
  const { minimum } = keyBounds('GridSpec', otherKey);
  const across = countEntry(countText(otherKey, other), { minimum }) ?? 1;
  return { ...bounds, maximum: capped(Math.floor(maxCellsPerSheet() / across), bounds) };
}

/** The edit that writes a count; none for a refused one. */
function setCount(path: string, key: GridCountKey, value: number | null): Op | null {
  return value === null ? null : { op: 'setScalar', path, keys: ['grid', key], value };
}

/** A columns/rows edit. Empty CLEARS the key (the engine's default). A value that is
 * not a whole number in `countRange` authors nothing — the field reseeds. */
export function gridCountOp(
  path: string,
  key: GridCountKey,
  raw: string,
  other: string,
): Op | null {
  return raw.trim() === ''
    ? { op: 'removeKey', path, keys: ['grid', key] }
    : setCount(path, key, countEntry(raw, countRange(key, other)));
}

/** Step a count by one whole cell inside `countRange`, from the value the axis has
 * (unset steps from the default) — so ▼ cannot reach 0, ▲ cannot pass the
 * sheet's cap, and a count outside the range comes back from its end. */
export function gridCountStepOp(
  path: string,
  key: GridCountKey,
  current: string,
  dir: 1 | -1,
  other: string,
): Op | null {
  return setCount(path, key, steppedCount(countText(key, current), dir, countRange(key, other)));
}

/** A column/row gap edit — unit-preserving; empty clears the axis key, which
 * hands the axis back to the `gap` shorthand (or to the default). A RELATIVE gap
 * is legal here (`%` of the region). A negative authors 0 — the engine reads it
 * as 0, and an engine from before the shorthand let it overlap the cells instead
 * — while garbage or a gap past the key's range authors nothing. */
export function gridGapOp(path: string, key: GridGapKey, raw: string): Op | null {
  return isNegativeGap(raw)
    ? { op: 'setScalar', path, keys: ['grid', key], value: 0 }
    : keyLengthOp(path, ['grid'], { shape: 'GridSpec', key }, raw);
}

/** Whether a typed gap is a length below 0, relative ones included. */
function isNegativeGap(raw: string): boolean {
  const length = readLength(raw);
  return length === null ? isRelativeLength(raw) && raw.trim().startsWith('-') : length.pt < 0;
}

/** The gap rule of the cards and the flowing region: `gridGapOp`'s, with the
 * container gap's ceiling (`layoutOps.gapOp`) for an absolute length. */
export function relativeGapOp(path: string, keys: readonly string[], raw: string): Op | null {
  if (isNegativeGap(raw)) {
    return { op: 'setScalar', path, keys, value: 0 };
  }
  const length = readLength(raw);
  const taken =
    length === null ? raw.trim() === '' || isRelativeLength(raw) : length.pt <= MAX_GAP_PT;
  return taken ? lengthOp(path, keys, raw) : null;
}

/** A gap ▲▼ step in the authored unit, through the same ingress rule — so ▼
 * from a small gap lands on 0 rather than below it, and from 0 does nothing. A
 * gap outside the range steps from its end. An unset or relative gap cannot be
 * stepped. */
export function gridGapStepOp(
  path: string,
  key: GridGapKey,
  current: string,
  dir: 1 | -1,
  step: number,
): Op | null {
  const length = readLength(current);
  if (length === null || (dir === -1 && length.pt === 0)) {
    return null;
  }
  const start = boundedStart(current, keyBounds('GridSpec', key));
  return gridGapOp(path, key, String(stepLength(start, dir, step)));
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
