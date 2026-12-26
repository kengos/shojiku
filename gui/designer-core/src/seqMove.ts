// What `moveItem` DOES — the one sequence op that can address TWO sequences.
// Without `toPath` it reorders inside `path`, which is what it has always
// done; with one it moves the element to a different sequence, and it does so
// by SPLICING the very node rather than re-composing it, so the moved
// subtree's comments, quoting style, anchors and aliases all survive. That is
// the whole reason a cross-parent move is an op of its own rather than a
// `removeItem` + `insertItem` pair: `insertItem` takes a plain JSON snippet,
// which cannot carry any of them.
//
// ONE index rule covers both forms: `to` is the index in the DESTINATION
// sequence after the source removal. Same-sequence that is the post-splice
// index; cross-sequence the removal does not shift the destination, so it is
// the plain insertion index (and, like `insertItem`, it admits `length` to
// append).
//
// A comment written directly above an entry travels with it — the first
// entry's too, although the parser files that one on the sequence; a note
// separated from the first entry by a blank line stays with the list
// (`headComment.ts`).

import type { Document, YAMLSeq } from 'yaml';
import { isCollection, isMap } from 'yaml';
import { watchAliases } from './anchors';
import { keepAsListNote, lift, settle } from './headComment';
import { inRange, inSlotRange, resolveSeq } from './opTarget';
import { clip, fail, OK, type Op, type OpResult } from './opTypes';

type MoveOp = Extract<Op, { op: 'moveItem' }>;

/** Whether `target` IS `root` or sits anywhere inside it. The walk never
 * dereferences an alias, and a parsed document is a TREE (an alias is a leaf
 * `Alias` node, not a back-edge), so it always terminates without a budget —
 * and this check is itself what keeps the tree a tree, since the only way to
 * create a cycle through the op surface is to move a node into its own
 * subtree. */
function holds(root: unknown, target: YAMLSeq): boolean {
  const pending: unknown[] = [root];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === target) {
      return true;
    }
    if (isMap(node)) {
      for (const pair of node.items) {
        pending.push(pair.value);
      }
    } else if (isCollection(node)) {
      pending.push(...node.items);
    }
  }
  return false;
}

/** Take the element at `at` out of `from` and put it in `to` at `slot`, the
 * index it has there afterwards. Within one list the inverse is the same call
 * with the two ends exchanged. */
function relocate(from: unknown[], at: number, to: unknown[], slot: number): void {
  const [node] = from.splice(at, 1);
  to.splice(slot, 0, node);
}

const ANCHOR_REFUSAL = 'moving this item would change what a YAML alias points at';

/** Move the element, or refuse and leave the document byte-identical. The move
 * is tried and taken back before anything else is touched: what the aliases
 * point at afterwards can only be read from the moved tree, while a comment
 * that was lifted and settled does not always come back as it was. */
function relocated(
  doc: Document,
  source: { readonly seq: YAMLSeq; readonly at: number },
  target: { readonly seq: YAMLSeq; readonly at: number },
): OpResult {
  const from = source.seq.items;
  const to = target.seq.items;
  const aliasesHold = watchAliases(doc, from[source.at]);
  relocate(from, source.at, to, target.at);
  const holds = aliasesHold();
  relocate(to, target.at, from, source.at);
  if (!holds) {
    return fail('aliased', ANCHOR_REFUSAL);
  }
  // The entry's part of each list's head comment rides on its first entry, so
  // it travels like any other entry's comment.
  const seqs = new Set([source.seq, target.seq]);
  seqs.forEach(lift);
  // As in `insertItem`: the first element to land in an empty sequence clears
  // the flow flag, so an authored `items: []` stops reading as `items: [ … ]`.
  const empty = to.length === 0;
  if (empty) {
    target.seq.flow = false;
  }
  relocate(from, source.at, to, target.at);
  if (empty) {
    keepAsListNote(target.seq);
  }
  seqs.forEach(settle);
  return OK;
}

/** Apply a `moveItem`. Every refusal leaves the document byte-identical. */
export function applyMoveItem(doc: Document, op: MoveOp): OpResult {
  const source = resolveSeq(doc, op.path);
  if (!source.ok) {
    return source;
  }
  const items = source.seq.items;
  const outOfRange = (path: string) =>
    fail('index_out_of_range', `move ${op.from}->${op.to} out of range for ${clip(path)}`);
  if (!inRange(op.from, items.length)) {
    return outOfRange(op.path);
  }
  const toPath = op.toPath ?? op.path;
  const target = resolveSeq(doc, toPath);
  if (!target.ok) {
    return target;
  }
  // Identity, not string equality: two spellings of one path address the same
  // node, and a move onto itself must keep the post-splice index rule.
  if (target.seq === source.seq) {
    if (!inRange(op.to, items.length)) {
      return outOfRange(op.path);
    }
  } else if (!inSlotRange(op.to, target.seq.items.length)) {
    return outOfRange(toPath);
  } else if (holds(items[op.from], target.seq)) {
    return fail('invalid_value', `${clip(toPath)} is inside the item being moved`);
  }
  return relocated(doc, { seq: source.seq, at: op.from }, { seq: target.seq, at: op.to });
}
