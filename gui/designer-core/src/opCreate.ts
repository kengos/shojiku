// Resolving a target that may not exist yet: the two resolvers that CREATE what
// the path addresses. Both keep the "validate fully before mutating" rule — the
// map chain is walked read-only before anything is created, and the sequence
// auto-create is DEFERRED behind a thunk so index validation can still refuse
// with the document untouched. The read-only counterparts live in `opTarget.ts`.
//
// A key written `~`, `null` or with nothing after it counts as a key that is not
// there: the map or list goes in its place, and the key keeps its position and
// its comments. The op is refused (`aliased`) only when an alias elsewhere uses
// the null's anchor. Any other value that is no map or list is refused: it is
// something the author wrote.
//
// Where `putValue` writes a map or a list that has an entry over such a null at
// its last key, what it writes takes the null's comments in the same way, before
// its first entry. An empty map or list, a scalar, and the flow list `setStrings`
// writes replace the null with its comments.

import {
  type Document,
  isMap,
  isNode,
  isScalar,
  isSeq,
  Scalar,
  type YAMLMap,
  type YAMLSeq,
} from 'yaml';
import { ALIASED_REFUSAL, aliasedFromOutside } from './anchors';
import { aliasedHop, checkKeys, findPairByKey, refusePath, resolveMap } from './opTarget';
import { clip, fail, OK, type OpFailure, type OpResult } from './opTypes';
import { parsePath, toYamlPath } from './path';

/** Whether a value is a key's `~`, `null` or nothing at all. */
function isNull(node: unknown): node is Scalar {
  return isScalar(node) && node.value === null;
}

/** Puts the map or list an op creates, or the one with an entry that `putValue`
 * writes, at `key`. Over a null it takes the null's comments, before its first
 * entry: where the parser puts them once the author writes an entry under them.
 * The null's anchor and its tag go. An alias of that anchor would then point at
 * nothing, so check for one first. */
function putCreated(map: YAMLMap, key: string, fresh: YAMLMap | YAMLSeq): void {
  const old = findPairByKey(map, key)?.value;
  if (isNull(old)) {
    const comments = [old.commentBefore, old.comment].filter((text) => text != null);
    if (comments.length > 0) {
      fresh.commentBefore = comments.join('\n');
    }
    fresh.spaceBefore = old.spaceBefore;
  }
  map.set(key, fresh);
}

/** Resolve the sequence an `insertItem` targets. Unlike `resolveSeq`, a MISSING
 * or null final key on an existing map resolves to "create an empty sequence there" —
 * the auto-create counterpart of `setLeaf`'s missing-intermediate-map rule, so
 * inserting into a `body:` that omitted `items:` just works. A null element of a
 * list is no key, so it is refused like any other value. The creation is
 * DEFERRED (returned as a thunk) so index validation can still fail with the
 * document untouched. */
export type InsertResolve =
  | { readonly ok: true; readonly seq: YAMLSeq }
  | { readonly ok: true; readonly seq: null; readonly create: () => YAMLSeq }
  | OpFailure;

export function resolveSeqForInsert(doc: Document, path: string): InsertResolve {
  const segments = parsePath(path);
  const node = doc.getIn(toYamlPath(segments));
  const last = segments[segments.length - 1];
  const nullKey = node === null && last.kind === 'key';
  if (node !== undefined && !nullKey) {
    if (!isSeq(node)) {
      return refusePath(doc, path, 'not_a_seq', `${clip(path)} is not a sequence`);
    }
    return { ok: true, seq: node };
  }
  if (last.kind !== 'key') {
    return refusePath(doc, path, 'path_not_found', `no node at ${clip(path)}`);
  }
  const parentPath = segments.slice(0, -1);
  const parent = parentPath.length === 0 ? doc.contents : doc.getIn(toYamlPath(parentPath));
  if (parent === undefined || parent === null) {
    return refusePath(doc, path, 'path_not_found', `no node at ${clip(path)}`);
  }
  if (!isMap(parent)) {
    return refusePath(doc, path, 'not_a_map', `${clip(path)} parent is not a map`);
  }
  if (aliasedFromOutside(doc, findPairByKey(parent, last.key)?.value)) {
    return fail('aliased', ALIASED_REFUSAL);
  }
  return {
    ok: true,
    seq: null,
    create: () => {
      const fresh = doc.createNode([]) as unknown as YAMLSeq;
      putCreated(parent, last.key, fresh);
      return fresh;
    },
  };
}

/** Resolve the map that should hold the final key, creating missing
 * intermediate maps under `path`. Two passes over the intermediate keys keep it
 * mutation-safe: pass one walks the EXISTING chain to the first key that is
 * missing or null and fails on any other non-map intermediate (the only place
 * that can happen — below such a key every key is missing) without mutating;
 * pass two creates the remaining maps. So a failure returns with the document
 * untouched.
 *
 * Between the passes the value about to be replaced is checked for anchors an
 * alias elsewhere uses. `setScalar` over a scalar at the last key is not a
 * replacement: `writeLeaf` keeps the anchor. A null on the way there is one,
 * because a map takes its place: keeping the anchor would give every alias of it
 * that map.
 *
 * A map or a list with an entry goes in through `putCreated`, which moves the
 * comments of a null before that entry. The other forms have no such line: a
 * comment put before `{}`, `[]` or a flow list moves the value to a line of its
 * own. */
export function setLeaf(
  doc: Document,
  path: string | undefined,
  keys: readonly string[],
  leaf: unknown,
): OpResult {
  const shape = checkKeys(keys);
  if (!shape.ok) {
    return shape;
  }
  const resolved = resolveMap(doc, path);
  if (!resolved.ok) {
    return resolved;
  }
  const intermediates = keys.slice(0, -1);
  let map = resolved.map;
  let cursor = 0;
  for (; cursor < intermediates.length; cursor++) {
    const child = map.get(intermediates[cursor], true);
    if (child === undefined || isNull(child)) {
      break;
    }
    if (!isMap(child)) {
      const key = intermediates[cursor];
      return aliasedHop(child, key) ?? fail('not_a_map', `${clip(key)} is not a map`);
    }
    map = child;
  }
  const previous = findPairByKey(map, keys[cursor])?.value;
  const keepsAnchor = cursor === intermediates.length && isScalar(previous) && !isNode(leaf);
  if (!keepsAnchor && aliasedFromOutside(doc, previous)) {
    return fail('aliased', ALIASED_REFUSAL);
  }
  for (; cursor < intermediates.length; cursor++) {
    const fresh = doc.createNode({}) as unknown as YAMLMap;
    putCreated(map, intermediates[cursor], fresh);
    map = fresh;
  }
  const last = keys[keys.length - 1];
  if ((isMap(leaf) || isSeq(leaf)) && leaf.items.length > 0 && leaf.flow !== true) {
    putCreated(map, last, leaf);
  } else {
    writeLeaf(map, last, leaf);
  }
  return OK;
}

/** Write the final key, asking for a BLOCK LITERAL (`|-` / `|`) whenever the
 * value is a string carrying a line break.
 *
 * Left to itself the serializer picks per value, and the split is invisible
 * from the authoring side: an ordinary multi-line address takes a PLAIN scalar
 * whose blank lines ARE the line breaks, while the same field holding one
 * `{binding}` or one `key: value` colon takes a block literal. The plain form
 * is the dangerous half — a reader hand-editing the file who deletes what looks
 * like a stray blank line silently joins two lines, the round-trip stays
 * correct, and nothing downstream can tell. Naming the type keeps ONE shape,
 * and it is the shape whose line breaks are visible as line breaks.
 *
 * The request is only a preference: `yaml` refuses block form for a value it
 * cannot spell that way (one ending in whitespace, or carrying a `\r`) and
 * falls back to a quoted form on its own, so this can never author a document
 * that fails to round-trip.
 *
 * Naming the type means REPLACING the value node rather than letting `map.set`
 * mutate the old one in place, so the outgoing node's furniture has to be
 * carried across: its comments, and its ANCHOR — an alias elsewhere in the
 * document resolves to that anchor, and dropping it makes the very next
 * `toString()` throw on a document the op reported writing successfully. */
function writeLeaf(map: YAMLMap, key: string, leaf: unknown): void {
  if (typeof leaf !== 'string' || !leaf.includes('\n')) {
    map.set(key, leaf);
    return;
  }
  const scalar = new Scalar(leaf);
  scalar.type = Scalar.BLOCK_LITERAL;
  const previous = findPairByKey(map, key)?.value;
  if (isScalar(previous)) {
    scalar.comment = previous.comment;
    scalar.commentBefore = previous.commentBefore;
    scalar.spaceBefore = previous.spaceBefore;
    scalar.anchor = previous.anchor;
  }
  map.set(key, scalar);
}
