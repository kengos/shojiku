// The WRITE side of a table's per-row conditional styles
// (`row.conditionalStyles`): the op builders that edit the rule list read by
// `rowConditionsModel.ts`.
//
// Two things shape this file. (1) The wire is a SEQUENCE, so an edit
// addresses ONE entry through the structural path's `[n]` index and touches
// only its own leaf (`setScalar`/`removeKey` under it) — a whole-list rewrite
// would re-serialize the neighbouring rules too, and a rule the user never
// opened must not move in the diff. Adding a rule splices it in, and the op
// makes the list where `row:` lacks one; only without a `row:` map, or over a
// value that is no list, does `putValue` seed it. (2) The document is untrusted: an out-of-range index
// refuses rather than writing.

import type { Op, SnippetValue } from '@shojiku/designer-core';
import { record } from '../wire/record';
import { equalsLiteral } from './equalsLiteral';
import { listEntryPath } from './listEntryPath';
import { equalsGoesStale } from './rowConditionsModel';

/** The structural path of one entry — the op layer addresses a sequence
 * element by `[n]` in the PATH (the map-key `keys` cannot), which is what
 * lets an edit touch one rule's leaf and leave its neighbours byte-exact. */
export function rulePath(tablePath: string, index: number): string {
  return `${tablePath}.row.conditionalStyles[${index}]`;
}

/** Recognize a rule's path (`rulePath`). Returns the owning table's path. */
export function ruleTablePath(path: string): string | null {
  return listEntryPath(path, ['row', 'conditionalStyles'])?.ownerPath ?? null;
}

/** Guards an entry index against the list the caller read. */
function inRange(entries: readonly unknown[], index: number): boolean {
  return index >= 0 && index < entries.length;
}

/** Appends a blank rule. Like the blank column the columns editor adds, the
 * empty key is HONEST: the engine reports it until a field is picked. `row` is
 * the table's `row:` as read. `insertItem` makes a missing list, a null one too,
 * but not the `row:` map above it, which the FIRST rule's `putValue` does. */
export function addRuleOp(tablePath: string, entries: readonly unknown[], row: unknown): Op {
  const blank: SnippetValue = { when: { key: '' } };
  const map = record(row);
  const noList = map !== undefined && map.conditionalStyles == null;
  if (entries.length === 0 && !noList) {
    return {
      op: 'putValue',
      path: tablePath,
      keys: ['row', 'conditionalStyles'],
      value: [blank],
    };
  }
  return {
    op: 'insertItem',
    path: `${tablePath}.row.conditionalStyles`,
    index: entries.length,
    value: blank,
  };
}

/** Removes one rule; removing the LAST one drops the whole key so the
 * document never keeps an empty list (the op layer prunes the `row:` map
 * too when nothing else is in it). */
export function removeRuleOp(
  tablePath: string,
  entries: readonly unknown[],
  index: number,
): Op | null {
  if (!inRange(entries, index)) {
    return null;
  }
  if (entries.length === 1) {
    return { op: 'removeKey', path: tablePath, keys: ['row', 'conditionalStyles'] };
  }
  return { op: 'removeItem', path: `${tablePath}.row.conditionalStyles`, index };
}

/** Repoints a rule at another field. */
export function setRuleKeyOp(
  tablePath: string,
  entries: readonly unknown[],
  index: number,
  key: string,
): Op | null {
  if (!inRange(entries, index)) {
    return null;
  }
  return { op: 'setScalar', path: rulePath(tablePath, index), keys: ['when', 'key'], value: key };
}

/** Repoints a rule at another field, reconciling a stale `equals`: a boolean
 * field's yes/no cannot show the old field's `equals`, so a kept one would be
 * hidden AND still override the boolean read on the wire. Returns the op
 * batch to apply transactionally (one undo step); `[]` for an out-of-range
 * index. */
export function repointRuleOps(
  tablePath: string,
  entries: readonly unknown[],
  index: number,
  key: string,
  newFieldType: string,
  newFieldEnums: readonly string[],
  hasEquals: boolean,
  equals: string,
  boolEquals = false,
): readonly Op[] {
  const keyOp = setRuleKeyOp(tablePath, entries, index, key);
  if (keyOp === null) {
    return [];
  }
  if (!equalsGoesStale(hasEquals, equals, newFieldType, newFieldEnums, boolEquals)) {
    return [keyOp];
  }
  // `keyOp` being non-null proves the index is in range, so the removal
  // needs no second guard.
  return [keyOp, { op: 'removeKey', path: rulePath(tablePath, index), keys: ['when', 'equals'] }];
}

/** Sets (or, with `null`/`''`, removes) a rule's `equals` — removing it is
 * what makes the entry the boolean form. */
export function setRuleEqualsOp(
  tablePath: string,
  entries: readonly unknown[],
  index: number,
  value: string | null,
  fieldType = '',
): Op | null {
  if (!inRange(entries, index)) {
    return null;
  }
  const path = rulePath(tablePath, index);
  if (value === null || value === '') {
    return { op: 'removeKey', path, keys: ['when', 'equals'] };
  }
  return {
    op: 'setScalar',
    path,
    keys: ['when', 'equals'],
    value: equalsLiteral(value, fieldType),
  };
}
