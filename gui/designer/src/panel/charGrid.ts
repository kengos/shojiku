// What the DOCUMENT says about a `char_grid` item's grid, and the named ops its
// controls dispatch. Framework-free so both halves are exhaustively unit
// testable; `CharGridSection.tsx` stays thin over it.
//
// Why this exists at all: the drawn size of manuscript paper is decided by the
// CELLS (`grid.cellSize` × `grid.charsPerLine`/`lines`, plus the gaps), not by
// `box.w` — a wider box simply leaves the same grid sitting in more space. The
// panel offered only `box.w`, so the one control an author could reach was the
// one that does not resize the thing (docs/engine/char_grid.md).
//
// Reads are hostile-input safe in the area's usual way: a non-map `grid`, a
// container where a scalar belongs, or a read that throws all degrade to
// UNSET — never a throw, never a partial object with holes.

import { enumValues, keyBounds, type Op, type ReadFn } from '@shojiku/designer-core';
import { readRecord, record } from '../wire/record';
import { shapeDefault } from './engineDefaults';
import { display } from './itemView';
import { keyLengthOp, plainTextOp, stepValueOp } from './model';
import { countEntry } from './schema/entries';

/** The item type this section edits. */
export const CHAR_GRID_TYPE = 'char_grid';

/** The engine capability the whole section is gated on. An engine without it
 * parse-rejects the item entirely, so the controls must not be offered. */
export const CHAR_GRID_CAPABILITY = 'char_grid';

/** The mode an unset `writingMode` draws in. */
function defaultWritingMode(): string {
  return shapeDefault('Item.char_grid', 'writingMode');
}

/** The `grid.*` length/count keys, in the order the section renders them. */
export const GRID_COUNT_KEYS = ['charsPerLine', 'lines'] as const;
export const GRID_LENGTH_KEYS = ['cellSize', 'lineGap', 'charGap'] as const;
export type GridCountKey = (typeof GRID_COUNT_KEYS)[number];
export type GridLengthKey = (typeof GRID_LENGTH_KEYS)[number];

/** The authored grid, as display strings ('' = unset). Display strings rather
 * than numbers because the fields are the shipped commit-on-blur widgets and
 * a length keeps its authored unit (`9mm` stays `9mm`). */
export interface CharGridView {
  readonly charsPerLine: string;
  readonly lines: string;
  readonly cellSize: string;
  readonly lineGap: string;
  readonly charGap: string;
  /** The EFFECTIVE writing mode — the engine's default when unset, so the
   * segment always shows a real choice rather than an empty state. */
  readonly writingMode: string;
}

/** Read the `grid` map and `writingMode` at `path`. A hostile or absent node
 * degrades to every field unset with the default mode. */
export function readCharGrid(read: ReadFn, path: string): CharGridView {
  const item = readRecord(read, path) ?? {};
  const grid = record(item.grid) ?? {};
  const mode = item.writingMode;
  return {
    charsPerLine: display(grid.charsPerLine),
    lines: display(grid.lines),
    cellSize: display(grid.cellSize),
    lineGap: display(grid.lineGap),
    charGap: display(grid.charGap),
    // An unknown/garbage value is NOT echoed back into the segment: showing it
    // as selected would misreport what the engine will do with it.
    writingMode: enumValues('WritingMode').find((m) => m === mode) ?? defaultWritingMode(),
  };
}

/** A cell/line COUNT edit. NOT the shared `numberOp`: `charsPerLine` and
 * `lines` are REQUIRED, non-optional `usize` fields on the wire
 * (`CharGridSpec`), so the usual "empty clears the key" rule would author a
 * template the engine cannot parse. Empty, non-integer or outside the
 * key's own range therefore author NOTHING — the field simply reseeds. The two
 * counts are checked one by one: a pair whose product the engine clamps
 * (`char_grid_clamped`) is written. */
export function countOp(path: string, key: GridCountKey, raw: string): Op | null {
  const value = countEntry(raw, keyBounds('CharGridSpec', key));
  return value === null ? null : { op: 'setScalar', path, keys: ['grid', key], value };
}

/** Step a count by one whole cell, through the same guard — so `▼` cannot walk
 * a required dimension down to zero. */
export function countStepOp(
  path: string,
  key: GridCountKey,
  current: string,
  dir: number,
): Op | null {
  // An EMPTY field must not step to 1 and author a count the author never typed.
  // The ▲▼ are disabled in that state, so this only fires on a mid-render race,
  // which is exactly when it must not author.
  const value = steppedFrom(key, current);
  return value === null ? null : countOp(path, key, String(value + dir));
}

/** The count the ▲▼ move, `null` where they cannot act. A count past its largest
 * value is one: ▼ can bring it back. */
function steppedFrom(key: GridCountKey, current: string): number | null {
  const { minimum } = keyBounds('CharGridSpec', key);
  return countEntry(current, { minimum });
}

/** Whether a count is in a state the ▲▼ can act on. */
export function countSteppable(key: GridCountKey, current: string): boolean {
  return steppedFrom(key, current) !== null;
}

/** A grid LENGTH edit (cell side, line gap, char gap) — unit-preserving, and
 * an empty value CLEARS the key, which is what returns `cellSize` to the
 * engine's derive-from-the-content-width behaviour. */
export function gridLengthOp(path: string, key: GridLengthKey, raw: string): Op | null {
  return keyLengthOp(path, ['grid'], { shape: 'CharGridSpec', key }, raw);
}

/** One ▲▼ click on a grid length, from its authored value. */
export function gridLengthStepOp(
  path: string,
  key: GridLengthKey,
  current: string,
  dir: number,
  step: number,
): Op | null {
  const bounds = keyBounds('CharGridSpec', key);
  return stepValueOp(path, ['grid', key], current, dir, step, 'length', bounds);
}

/** A writing-mode pick. The engine's default is never authored — an unset key
 * already means it — so picking it REMOVES the key rather than
 * writing it (the minimal-wire rule the rest of the panel follows). */
export function writingModeOp(path: string, mode: string): Op {
  return plainTextOp(path, ['writingMode'], mode === defaultWritingMode() ? '' : mode);
}
