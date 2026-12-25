// What the YAML aliases of a document point at, and whether an edit would take
// that away. Read-only: an op asks here before it edits.

import type { Alias, Document, Node } from 'yaml';
import { isAlias, isNode, visit } from 'yaml';

/** The refusal of an op whose removal `aliasedFromOutside` finds in use. */
export const ALIASED_REFUSAL =
  'a YAML alias elsewhere uses an anchor inside the value being removed';

const hasAnchor = (node: Node): boolean => !isAlias(node) && node.anchor !== undefined;

/** Whether `node` touches anchors at all — defines one, or aliases one.
 * A move involving none cannot change any anchor/alias pair's relative order,
 * so it needs no verification and pays nothing. */
export function touchesAnchors(node: unknown): boolean {
  let touches = false;
  // Collections in a parsed document hold only nodes — the same invariant
  // `duplicateItem`'s `clone()` cast rests on — so this is total.
  visit(node as Node, (_key, child) => {
    if (isAlias(child) || (isNode(child) && typeof child.anchor === 'string')) {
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
