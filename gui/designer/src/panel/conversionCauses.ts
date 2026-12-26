// The question the reader is owed BEFORE a plain `text:` item becomes a `spans:`
// one (`spanConversion.ts`): which of the item's settings the engine treats
// differently once it holds spans.

import { inertValues, type ReadFn } from '@shojiku/designer-core';
import { cascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { ownerPathOf } from '../tree/itemsPath';
import { readRecord } from '../wire/record';
import { readContainerNode } from './containerNode';
import { boxOf } from './flexParticipants';
import { inBasisPopulation } from './layoutModel';
import { keyActs, VERTICAL_RL } from './typesettingModel';

/** What changes in the engine's hands once this item holds spans:
 *  - `shrink` / `ellipsis` — the item's `textOverflow` (one value, so at most
 *    one of the two) is one the key catalog says a text with spans draws like
 *    the initial value (`span_overflow_unsupported`);
 *  - `width` — a horizontal text the engine sizes something from (a widthless
 *    row child, a child of a grid with an `auto` column, or such a child's
 *    widthless flex containers — `measuredChild`) is no longer measured once
 *    it holds spans;
 *  - `hanging` — the key catalog says hanging punctuation does nothing on a
 *    text with spans in the direction this one runs. */
export type ConversionCause = 'shrink' | 'ellipsis' | 'width' | 'hanging';

/** Whether the engine sizes this item — or a container it sits in — from its
 * measured text. The engine measures a widthless child (`intrinsic/leaf.rs`):
 * a ROW sizes it from its text unless its basis is `0`; a GRID does for an
 * `auto` column (`grid/cells.rs`); and a widthless flex container's own
 * measurement RECURSES into its widthless children (a grid's does not), so a
 * text nested in widthless containers still sizes the row or grid above them.
 * The walk climbs while each level is a widthless flex child of a flex
 * container and answers at the first row or grid that measures.
 *
 * Which grid column a child lands in is not worked out — auto-placement is the
 * engine's — so a grid mixing `auto` with sized columns is answered for every
 * child, and a row child with basis `0` keeps climbing (its row may itself be
 * measured): a note that may be unneeded, never a change left untold. */
function measuredChild(read: ReadFn, path: string): boolean {
  let at = path;
  let node: unknown = readRecord(read, path);
  for (let parent = ownerPathOf(at); parent !== null; parent = ownerPathOf(at)) {
    const container = readContainerNode(read, parent);
    if (container === null || !inBasisPopulation(node)) {
      return false;
    }
    if (container.mode === 'grid') {
      const columns = container.box.columns;
      return Array.isArray(columns) && columns.includes('auto');
    }
    if (container.mode === 'row' && boxOf(node).flexBasis !== 0) {
      return true;
    }
    at = parent;
    node = readRecord(read, parent);
  }
  return false;
}

/** The causes that apply to the plain item at `path`, in a fixed order. */
export function conversionCauses(read: ReadFn, path: string): readonly ConversionCause[] {
  const ctx = cascadeContext(read, path);
  const out: ConversionCause[] = [];
  const overflow = effectiveValueIn(ctx, 'textOverflow').value;
  const inert = inertValues({ kind: 'item', type: 'text', spans: true }, 'textOverflow');
  if ((overflow === 'shrink' || overflow === 'ellipsis') && inert.includes(overflow)) {
    out.push(overflow);
  }
  // A vertical block has no width-intrinsic size in the engine, plain or not,
  // so converting one changes nothing there.
  const vertical = effectiveValueIn(ctx, 'writingMode').value === VERTICAL_RL;
  if (!vertical && measuredChild(read, path)) {
    out.push('width');
  }
  const hanging = effectiveValueIn(ctx, 'hangingPunctuation').value;
  const spansText = { type: 'text', hasSpans: true, vertical };
  if (hanging !== '' && hanging !== 'none' && !keyActs(spansText, 'hangingPunctuation')) {
    out.push('hanging');
  }
  return out;
}
