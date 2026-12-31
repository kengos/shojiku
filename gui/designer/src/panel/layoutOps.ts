// What a child-layout control AUTHORS, one key at a time: the named ops the gap
// stepper, the distribution dropdown, the alignment row, the ratio inputs and
// add-slot dispatch (AI parity: every edit is a serializable op). The write half of the container-layout
// pair — it depends on the read half (`layoutModel.ts`), never the reverse.
//
// The three value-PARSING builders (`gapOp`/`gapStepOp`/`ratioOp`) refuse (null)
// rather than authoring what the engine would warn on or discard, by the ranges its
// key catalog states. The other four cannot be
// refused: three take a typed enum, and the append is always valid.
//
// The engine wire (docs/engine/{flex,grid}.md): layout-mode keys live on the
// container's `box` — `direction`, `gap`, `alignItems`, `justifyContent`; a child's
// grow weight is its own `box.flexGrow` (inert on a width-authored child). The
// edits that touch MORE than one key at once — the row/stack/grid switch and the
// split-by-ratio toggle — are batches, in `layoutModeOps.ts`.

import { keyBounds, type Op, type ReadFn } from '@shojiku/designer-core';
import { readLength, stepLength } from '../canvas/lengths';
import { itemsOf } from '../tree/itemsPath';
import { readRecord } from '../wire/record';
import type { BoxTarget } from './boxTarget';
import { shapeDefault } from './engineDefaults';
import { keyLengthOp } from './model';
import { boundedStart } from './schema/boundedStep';
import { numberEntry } from './schema/entries';
import { keyEditOp } from './schema/keyEdit';

/** A row ↔ stack switch's edit (the arrangement segment reaches it through
 * `modeSwitchOps`) — the same key the insert scaffold authors. */
export function directionOp(path: string, direction: 'row' | 'column'): Op {
  return { op: 'setScalar', path, keys: ['box', 'direction'], value: direction };
}

export function alignItemsOp(path: string, value: string): Op {
  return { op: 'setScalar', path, keys: ['box', 'alignItems'], value };
}

export function justifyContentOp(path: string, value: string): Op {
  return { op: 'setScalar', path, keys: ['box', 'justifyContent'], value };
}

/** The container gap keys: the both-axes `gap`, and a grid's per-axis pair
 * (the specific key wins over `gap` in the engine). */
export type GapKey = 'gap' | 'columnGap' | 'rowGap';

/** Gap commit: empty clears the key; a readable absolute length in the range of the
 * key authors in its typed form; a negative becomes the lower end, 0 (the engine
 * reads negatives as 0 — never author what it would discard); unreadable (relative
 * units, garbage, non-finite) or past the range dispatches nothing (`null`). One rule
 * for all three keys. */
export function gapOp(path: string, raw: string, key: GapKey = 'gap'): Op | null {
  const length = readLength(raw);
  if (raw.trim() !== '' && length === null) {
    return null;
  }
  const { minimum = Number.NEGATIVE_INFINITY } = keyBounds('OptBox', key);
  const entry = length !== null && length.pt < minimum ? String(minimum) : raw;
  return keyLengthOp(path, ['box'], { shape: 'OptBox', key }, entry);
}

/** What one ▲▼ click adds to a gap or takes from it. */
export const GAP_STEP_PT = 1;

/** A gap ▲▼ step: steps the authored value (empty = the engine's default) by `dir` pt in its
 * authored form, re-guarded through `gapOp` so a step below zero clamps to 0
 * instead of authoring a negative. */
export function gapStepOp(
  path: string,
  current: string,
  dir: 1 | -1,
  step: number,
  key: GapKey = 'gap',
): Op | null {
  const start = current.trim() === '' ? shapeDefault('OptBox', 'gap') : current;
  const next = stepLength(boundedStart(start, keyBounds('OptBox', key)), dir, step);
  return next === null ? null : gapOp(path, String(next), key);
}

/** A ratio (grow weight) commit: empty clears the key; a number the engine takes
 * authors it; any other input dispatches nothing — the engine warns
 * `invalid_flex_grow` on what it would degrade, so it is never authored. */
export function ratioOp(box: BoxTarget, raw: string): Op | null {
  const value = numberEntry(raw, keyBounds('OptBox', 'flexGrow'));
  return value === null ? null : keyEditOp(box, { keys: ['flexGrow'], value });
}

/** The add-slot edit: ONE `insertItem` appending a placeholder text child
 * (the same honest slot the picker scaffolds). A missing/unreadable items list
 * appends at 0 — `insertItem` auto-creates the sequence. */
export function addSlotOp(read: ReadFn, path: string, placeholderText: string): Op {
  const items = readRecord(read, path)?.items;
  const index = Array.isArray(items) ? items.length : 0;
  return {
    op: 'insertItem',
    path: itemsOf(path),
    index,
    value: { type: 'text', text: placeholderText },
  };
}
