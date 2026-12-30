// The one read of a structural path that ends in an entry of a list a map holds
// (`…columns[2]`, `…row.conditionalStyles[0]`): the path of that map, and the
// entry's index. Framework-free.

import { formatPath, type PathSegment, parsePath } from '@shojiku/designer-core';

/** The segments of `path`, or `undefined` for one that does not parse. */
export function segmentsOf(path: string): PathSegment[] | undefined {
  try {
    return parsePath(path);
  } catch {
    return undefined;
  }
}

/** Where `path` points when it ends exactly in an entry of the list at `keys`
 * (`['columns']`): the map that holds the list, and the entry's index. `null` for
 * every other path, one that names no holder included. */
export function listEntryPath(
  path: string,
  keys: readonly string[],
): { readonly ownerPath: string; readonly index: number } | null {
  const segments = segmentsOf(path) ?? [];
  const last = segments[segments.length - 1];
  const owner = segments.slice(0, -1 - keys.length);
  const list = segments.slice(owner.length, -1);
  if (owner.length === 0 || last.kind !== 'index') {
    return null;
  }
  return list.every((segment, at) => segment.kind === 'key' && segment.key === keys[at])
    ? { ownerPath: formatPath(owner), index: last.index }
    : null;
}
