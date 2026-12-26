// Definitions ownership: definitions are EDITABLE in the data-item editor. Each
// edit is a CST-preserving op, coalesced by target (re-editing a leaf replaces
// its op). They apply over a BASE doc — the engineer file, the workshop stub, or
// a minimal empty-properties doc once an edit exists but no base does (a
// blank-start add) — RE-APPLIED each render, so a field added through any flow
// (re-inferred into the workshop stub) never desyncs from its edits.
//
// The edit list itself lives on the template's undo stack as its COMPANION
// (`data/defsStep.ts`): each edit is one step there, so the toolbar Undo/Redo
// and the data-item editor's undo walk ONE history, and a rename that rewrites
// the template and the definitions together is one step, never two.

import { MAX_TEMPLATE_BYTES, type Op } from '@shojiku/designer-core';
import { useEffect, useMemo, useRef } from 'react';
import { applyDefinitionOps, coalesceDefsEdit } from '../data/definitionsEdit';
import { MAX_DEFS_EDITS } from '../data/defsPlan';
import type { DefsEdits, DefsEffect } from '../data/defsStep';
import type { RestructureRefusal } from '../data/renamePlan';
import { applyScratch } from '../data/scratch';
import type { DocumentEditor } from '../editor/useEditor';
import { type PaletteGroup, readDefinitionsView } from '../palette/model';

/** The base a definition edit applies over when nothing else exists yet — a
 * blank-start add-field (no engineer file, no inferred stub). */
const EMPTY_DEFINITIONS = 'type: object\nproperties: {}\n';

export interface DefinitionsOwnershipOptions {
  /** The engineer definitions prop (the BASE the edits apply over). */
  readonly definitions: string | undefined;
  /** The workshop mode stub inferred from the sample data — the base when there is
   * no engineer file. */
  readonly stub: string | undefined;
  /** The editor session whose history carries the edit list (seeded from a
   * restored session's edits, `sanitizeDefsEdits`). */
  readonly editor: DocumentEditor<DefsEdits, DefsEffect>;
  readonly onDefinitionsChange: ((definitions: string, edits?: readonly Op[]) => void) | undefined;
}

export interface DefinitionsOwnership {
  /** Apply one edit as one undo step; the refusal when nothing changed: the
   * edit list would grow past `MAX_DEFS_EDITS`, or a YAML alias is in the way. */
  readonly editDefinition: (op: Op) => Extract<RestructureRefusal, 'edit_cap' | 'aliased'> | null;
  /** The live edit list and the engineer base it applies over (`undefined` in
   * a workshop / blank start) — what a rename / delete plans against. */
  readonly edits: readonly Op[];
  readonly base: string | undefined;
  /** What the palette + the data-item editor read. */
  readonly effectiveDefinitions: string | undefined;
  /** What preview/validate consume (a pristine workshop stub never reaches the
   * engine — it would only inject unknown-key noise). */
  readonly definitionsForEngine: string | undefined;
  /** The palette's read-only view over the effective definitions (null when
   * there are none — no engineer file and nothing inferred). */
  readonly paletteGroups: readonly PaletteGroup[] | null;
}

export function useDefinitionsOwnership({
  definitions,
  stub,
  editor,
  onDefinitionsChange,
}: DefinitionsOwnershipOptions): DefinitionsOwnership {
  const defsEdits = editor.companion;
  const defsBase = definitions ?? stub;
  const effectiveDefinitions = useMemo(() => {
    const base = defsBase ?? (defsEdits.length > 0 ? EMPTY_DEFINITIONS : undefined);
    return base === undefined ? undefined : applyDefinitionOps(base, defsEdits);
  }, [defsBase, defsEdits]);
  // The live list is capped where a restore caps it, so a restore never drops
  // the newest edits: an edit past the cap is refused, nothing silently lost.
  // Read LIVE: two edits in one tick (a blur then a click) must each see the
  // other.
  const editDefinition: DefinitionsOwnership['editDefinition'] = (op) => {
    const current = editor.readCompanion();
    const next = coalesceDefsEdit(current, op);
    if (next.length > MAX_DEFS_EDITS) {
      return 'edit_cap';
    }
    // The re-apply skips a refused op without a word, so ask before `op` joins
    // the list. Only an alias is a reason: an op that misses is legal there
    // (`applyDefinitionOps`). Applying a long list is slow, and the text on
    // screen has it applied already, unless another edit of this tick changed
    // the list since.
    const text =
      current === defsEdits && effectiveDefinitions !== undefined
        ? effectiveDefinitions
        : applyDefinitionOps(defsBase ?? EMPTY_DEFINITIONS, current);
    const trial = applyScratch(text, [op], MAX_TEMPLATE_BYTES);
    if (!trial.ok && trial.reason === 'aliased') {
      return 'aliased';
    }
    editor.applyAll([], { companion: next, effect: { kind: 'edit' } });
    return null;
  };
  // What the engine validate/preview consumes: the engineer definitions with
  // edits folded in (always), or — blank-start — the merged workshop defs ONLY
  // once edited (a pristine/empty stub would only inject `empty_definitions`/
  // `unknown_data_key` noise, so the render stays off `definitions === undefined`
  // until the user edits).
  const definitionsForEngine = useMemo(() => {
    if (definitions !== undefined) {
      return applyDefinitionOps(definitions, defsEdits);
    }
    return defsEdits.length > 0 ? effectiveDefinitions : undefined;
  }, [definitions, defsEdits, effectiveDefinitions]);

  // Report the current effective definitions to the host (persisted for the kit
  // + the mounted definitions-save wire): the stub/edited defs, or the engineer
  // base itself once an edit is undone away. `lastReportedRef` seeds to the
  // engineer base (undefined in workshop mode) so a fresh open of an UNEDITED file is
  // a no-op — never marks it dirty — WHILE a full undo back to that base still
  // reports the revert (a `defsEdits.length > 0` gate here stayed silent on the
  // edited→[] transition, leaving the host holding the undone edit on save).
  const onDefinitionsChangeRef = useRef(onDefinitionsChange);
  onDefinitionsChangeRef.current = onDefinitionsChange;
  const reportedDefs = effectiveDefinitions;
  const defsEditsRef = useRef(defsEdits);
  defsEditsRef.current = defsEdits;
  const lastReportedRef = useRef<string | undefined>(definitions);
  useEffect(() => {
    if (reportedDefs !== undefined && reportedDefs !== lastReportedRef.current) {
      lastReportedRef.current = reportedDefs;
      onDefinitionsChangeRef.current?.(reportedDefs, defsEditsRef.current);
    }
  }, [reportedDefs]);

  const paletteGroups = useMemo(
    () => (effectiveDefinitions === undefined ? null : readDefinitionsView(effectiveDefinitions)),
    [effectiveDefinitions],
  );

  return {
    editDefinition,
    edits: defsEdits,
    base: definitions,
    effectiveDefinitions,
    definitionsForEngine,
    paletteGroups,
  };
}
