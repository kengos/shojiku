// What the YAML aliases of a document point at, whether an edit would take that
// away, and a copy of a node that takes none of it. Nothing here changes the
// document: an op asks before it edits.

import type { Alias, Document, Node } from 'yaml';
import { isAlias, isNode, visit } from 'yaml';

/** The refusal of an op whose removal `aliasedFromOutside` finds in use. */
export const ALIASED_REFUSAL =
  'a YAML alias elsewhere uses an anchor inside the value being removed';

const hasAnchor = (node: Node): boolean => !isAlias(node) && node.anchor !== undefined;

/** Whether `node` defines an anchor or aliases one. */
function touchesAnchors(node: unknown): boolean {
  let touches = false;
  // Collections in a parsed document hold only nodes — the same invariant
  // `duplicateItem`'s `clone()` cast rests on — so this is total.
  visit(node as Node, (_key, child) => {
    if (isAlias(child) || (isNode(child) && hasAnchor(child))) {
      touches = true;
      return visit.BREAK;
    }
  });
  return touches;
}

/** Every alias of the document with the node it points at: the last one before
 * it, in document order, that carries its name. One walk, so the cost follows
 * the length of the document and not the number of its aliases. */
export function aliasTargets(doc: Document): ReadonlyMap<Alias, Node | undefined> {
  const named = new Map<string, Node>();
  const targets = new Map<Alias, Node | undefined>();
  visit(doc, (_key, node) => {
    if (isAlias(node)) {
      targets.set(node, named.get(node.source));
    } else if (isNode(node) && node.anchor !== undefined) {
      named.set(node.anchor, node);
    }
  });
  return targets;
}

/** Notes what every alias points at before `node` is moved. The answer, asked
 * for after the move, is whether they all still point there. Moving a node that
 * touches no anchor cannot change that, so it costs no walk of the document. */
export function watchAliases(doc: Document, node: unknown): () => boolean {
  if (!touchesAnchors(node)) {
    return () => true;
  }
  const before = aliasTargets(doc);
  return () => [...aliasTargets(doc)].every(([alias, target]) => before.get(alias) === target);
}

/** Names not in `taken`, one a call: the given name without its last digits,
 * then the smallest free number. */
function freshNames(taken: ReadonlySet<string>): (name: string) => string {
  // The number to try next for each stem. It keeps the names of two calls
  // apart, and many anchors of one name do not each count up from 1.
  const next = new Map<string, number>();
  return (name) => {
    // Up to the last character that is not a digit. Matching from the start
    // tries the name once; `[0-9]+$` would try each digit of a long run.
    const stem = /^.*[^0-9]/.exec(name)?.[0] ?? '';
    let number = next.get(stem) ?? 1;
    while (taken.has(`${stem}${number}`)) {
      number += 1;
    }
    next.set(stem, number + 1);
    return `${stem}${number}`;
  };
}

/** A copy of `node`, to go in right after it, whose anchors have names the
 * document does not use. So the aliases of the document keep what they point
 * at, and those of the copy point into the copy where the originals point into
 * `node`. `undefined` when an alias uses an anchor outside `node` whose name
 * `node` gives to another value further on: after `node`, no alias of that name
 * reaches the anchor outside. */
export function copyWithOwnAnchors(doc: Document, node: Node): Node | undefined {
  const copy = node.clone() as Node;
  if (!touchesAnchors(copy)) {
    return copy;
  }
  const taken = new Set<string>();
  visit(doc, (_key, child) => {
    if (isAlias(child)) {
      taken.add(child.source);
    } else if (isNode(child) && child.anchor !== undefined) {
      taken.add(child.anchor);
    }
  });
  const fresh = freshNames(taken);
  const renamed = new Map<string, string>();
  const outside = new Set<string>();
  visit(copy, (_key, child) => {
    if (isAlias(child)) {
      const name = renamed.get(child.source);
      if (name === undefined) {
        outside.add(child.source);
      } else {
        child.source = name;
      }
    } else if (isNode(child) && child.anchor !== undefined) {
      const name = fresh(child.anchor);
      renamed.set(child.anchor, name);
      child.anchor = name;
    }
  });
  return [...outside].some((name) => renamed.has(name)) ? undefined : copy;
}

/** Whether an alias outside `part` (a node, a pair or a raw value) points at an
 * anchor inside it, or at one of its `holders`, the nodes that contain it. Only
 * a part or a holder that carries an anchor costs a walk of the document. */
export function aliasedFromOutside(
  doc: Document,
  part: unknown,
  holders: readonly Node[] = [],
): boolean {
  const anchored = new Set<Node | undefined>(holders.filter(hasAnchor));
  const inside = new Set<Alias>();
  visit(part as Node, (_key, node) => {
    if (isAlias(node)) {
      inside.add(node);
    } else if (isNode(node) && hasAnchor(node)) {
      anchored.add(node);
    }
  });
  if (anchored.size === 0) {
    return false;
  }
  return [...aliasTargets(doc)].some(
    ([alias, target]) => anchored.has(target) && !inside.has(alias),
  );
}
