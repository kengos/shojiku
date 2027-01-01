// What a create / update writes to the style FIELDS — the half of the `styles:`
// registry model that authors values inside one entry. Split from the
// reference-rewriting half (`styleRefOps`) because nothing here reads the usage
// index: an entry's own fields have no references to keep in step, so these
// plans can only be refused by the NAME guards, never by a usage walk.
//
// The form edits every key as a wire value (`WireEdits`): each one the author left at a
// new value becomes the op a live host would dispatch for the same edit. Registry names
// are attacker strings; each op addresses them by a literal `keys` path.

import type { Op, SnippetValue } from '@shojiku/designer-core';
import { type FieldValues, fieldEditOp, sameValue, valueAt } from './schema/fieldEdit';
import { refuse, type StyleOpPlan } from './stylePlan';
import { mostStyles } from './stylesModel';

/** The keys the form edited: the wire value each was left at (`undefined` =
 * removed), keyed by style key. A key never touched is absent. */
export type WireEdits = Readonly<Record<string, SnippetValue | undefined>>;

/** One op per edited key whose value differs from `saved` (the entry as it
 * was read; empty for a create). */
function wireOps(name: string, edits: WireEdits, saved: FieldValues): Op[] {
  return Object.entries(edits).flatMap(([key, value]) =>
    sameValue(valueAt(saved, key), value)
      ? []
      : [fieldEditOp(undefined, ['styles', name], { keys: [key], value })],
  );
}

/** Plan a create carrying the field values (the unified create form): validate
 * the name (empty / duplicate / over-cap), then author the entry as an empty
 * map plus one op for every key left at a value. The whole batch is one undo
 * step. */
export function createStyleWithFieldsOps(
  name: string,
  edits: WireEdits,
  existingNames: readonly string[],
): StyleOpPlan {
  if (name.length === 0) {
    return refuse('empty_name');
  }
  if (existingNames.includes(name)) {
    return refuse('duplicate_name');
  }
  if (existingNames.length >= mostStyles()) {
    return refuse('too_many_styles');
  }
  return {
    ok: true,
    ops: [{ op: 'putValue', keys: ['styles', name], value: {} }, ...wireOps(name, edits, {})],
  };
}

/** Plan an update from the form: an op ONLY for a key left at another value than
 * in `saved`, the entry's own map as the form read it ("only touched keys
 * change"). A prop the form did not change (a per-side border map, which the form
 * only shows) is never referenced, so it survives byte-intact — never a whole-map
 * replace. The plan always succeeds (a no-change form yields an empty, inert
 * batch). */
export function updateStyleFieldsOps(
  name: string,
  edits: WireEdits,
  saved: FieldValues,
): StyleOpPlan {
  return { ok: true, ops: wireOps(name, edits, saved) };
}
