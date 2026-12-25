// Reading the YAML anchors and aliases of a document. Read-only: an op asks
// here before it edits. No public surface of its own; pinned through the op
// suites.

import type { Node } from 'yaml';
import { isAlias, isNode, visit } from 'yaml';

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
