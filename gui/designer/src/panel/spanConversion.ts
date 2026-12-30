// Creating `spans:` from a plain `text:` item — the write the flow surface
// makes when a reader marks part of a static text. The surface itself is the
// one spans items already use; what is new is only that it now OPENS on a plain
// item too, and what its commit authors there:
//   - no mark anywhere → the plain `text:` write, byte for byte what the plain
//     editor would have made (an unchanged edit authors nothing at all), so an
//     item nobody formatted never acquires a `spans:` key;
//   - any mark → ONE batch that writes the fragments as `spans:` and removes the
//     `text:` the engine would otherwise report as `span_content_conflict`.
// Everything else on the item — `bindings:`, `ruby:`, `mark:`, `link:`, the
// block `style:` — stays where it is: the engine reads each of them over a
// spans block exactly as over a plain one.

import { type Op, type ReadFn, type SnippetValue, surfaceNeeds } from '@shojiku/designer-core';
import { commitOps, declarationBatch } from '../text/declCommit';
import type { PendingDecl } from '../text/declModel';
import { otherSurfaceNames } from '../text/declModel';
import type { SerializedRun } from '../text/runSerialize';
import { NO_MARKS, narrowRuns, type RunView, sameMarks } from '../text/spanRuns';
import { cascadeFor } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { readRecord } from '../wire/record';
import { supports } from './engineSupport';
import { styleTarget } from './schema/styleTarget';
import { maxSpans } from './spansModel';
import { markStyleValue, type SnippetMap } from './spanWire';
import { VERTICAL_RL } from './styleCondition';

/** The flow surface over a plain item: its whole text as ONE unmarked run. */
export function plainRun(text: string): RunView {
  return {
    index: 0,
    kind: 'text',
    content: text,
    marks: NO_MARKS,
    hasStyleNames: false,
    linked: false,
  };
}

function unmarked(runs: readonly SerializedRun[]): boolean {
  return runs.every((run) => run.kind === 'text' && !run.linked && sameMarks(run.marks, NO_MARKS));
}

function joined(runs: readonly SerializedRun[]): string {
  return runs.map((run) => (run.kind === 'text' ? run.content : '')).join('');
}

/** One fragment's wire map. A bound fragment cannot be minted on a plain item
 * (the surface authors a bound value as a `{key}` chip in a fragment's text),
 * but the serializer's type admits one, and writing it back as what it is costs
 * one line where dropping it would cost the reader a value. */
function fragmentValue(run: SerializedRun): SnippetValue {
  const style = markStyleValue(run.marks);
  const content: SnippetMap =
    run.kind === 'text' ? { text: run.content } : { data: { key: run.content } };
  return style === undefined ? content : { ...content, style };
}

export interface PlainCommitInput {
  readonly read: ReadFn;
  readonly path: string;
  /** The `text:` the surface was seeded from. */
  readonly oldText: string;
  readonly runs: readonly SerializedRun[];
  readonly pending: readonly PendingDecl[];
}

/** The ONE batch a flow-surface commit over a PLAIN item applies — empty when
 * nothing changed, so no step lands on the undo stack; `null` when the edit is
 * REFUSED: more fragments than the engine draws (`maxSpans` — it applies the
 * first ones and drops the tail of the text), which the caller treats like a
 * refused batch and keeps the surface open.
 *
 * "Nothing marked" is decided on the fragments that SURVIVE: an emptied run
 * element can still carry a mark (bold a word, delete it), and converting for
 * a mark on no text would cost the item every difference in
 * `conversionCauses.ts` for nothing. */
export function plainFlowCommitOps(input: PlainCommitInput): readonly Op[] | null {
  const { read, path, oldText, runs, pending } = input;
  const newText = joined(runs);
  const fragments = runs.filter((run) => run.kind !== 'text' || run.content !== '');
  if (unmarked(fragments)) {
    return newText === oldText ? [] : commitOps({ read, path, oldText, newText, pending });
  }
  if (fragments.length > maxSpans()) {
    return null;
  }
  const item = readRecord(read, path);
  // Removed only when present: `removeKey` on an absent key fails, and
  // `applyAll` then discards the whole batch — the reader's typing with it.
  const dropText: readonly Op[] =
    item !== undefined && Object.hasOwn(item, 'text')
      ? [{ op: 'removeKey', path, keys: ['text'] }]
      : [];
  return [
    { op: 'putValue', path, keys: ['spans'], value: fragments.map(fragmentValue) },
    ...dropText,
    ...declarationBatch({ read, path, oldText, newText, pending, others: otherSurfaceNames(item) }),
  ];
}

/** The engine renders a `spans:` block — and, for a VERTICAL one, renders it
 * vertically (older engines fall back to horizontal with a warning, which would
 * turn a reader's bold word into a layout change). Absent capabilities = the
 * bundled engine, which declares both. */
export function spansAuthorable(
  capabilities: readonly string[] | undefined,
  vertical: boolean,
): boolean {
  const verticalNeeds = surfaceNeeds(
    { kind: 'itemStyle', type: 'text', spans: true },
    'writingMode',
  );
  return supports(capabilities, ['text.spans', ...(vertical ? verticalNeeds : [])]);
}

/** Offer the per-fragment tate-chu-yoko toggle: on an engine honouring it per
 * span, while the block is vertical (the only place it draws) or while some
 * fragment already carries one (so it can be cleared). */
export function combineOffered(
  capabilities: readonly string[] | undefined,
  vertical: boolean,
  runs: readonly RunView[],
): boolean {
  return (
    supports(capabilities, surfaceNeeds({ kind: 'spanStyle' }, 'textCombineUpright')) &&
    (vertical || runs.some((run) => run.marks.combine !== ''))
  );
}

/** The block's cascade-effective writing mode is vertical. */
export function verticalBlock(read: ReadFn, path: string): boolean {
  return (
    effectiveValueIn(cascadeFor(read, styleTarget(read, path)), 'writingMode').value === VERTICAL_RL
  );
}

/** What a double-click opens over a text item: the flow surface's seed and
 * which item it is over, or `runs: null` for the PLAIN editor; `null` when the
 * item opens nothing (a data-bound text).
 *
 * `spans` wins over `text`/`data` when non-empty, so a spans-carrying item opens
 * the flow surface WHATEVER its content mode says — the `text:` the mode is
 * derived from is a key the engine is ignoring. A plain static text opens it
 * too, on an engine that renders spans; elsewhere it keeps the plain editor. */
export function flowSeed(
  read: ReadFn,
  path: string,
  view: { readonly hasSpans: boolean; readonly contentMode: string; readonly text: string },
  capabilities: readonly string[] | undefined,
): {
  readonly runs: readonly RunView[] | null;
  readonly origin: 'plain' | 'spans';
  readonly vertical: boolean;
} | null {
  const vertical = verticalBlock(read, path);
  if (view.hasSpans) {
    return { runs: narrowRuns(readRecord(read, path)?.spans), origin: 'spans', vertical };
  }
  if (view.contentMode !== 'text') {
    return null;
  }
  const runs = spansAuthorable(capabilities, vertical) ? [plainRun(view.text)] : null;
  return { runs, origin: 'plain', vertical };
}
