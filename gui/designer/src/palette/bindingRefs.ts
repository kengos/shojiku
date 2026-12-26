// The binding-shape readers several template walks share: which item types
// are array sources, the key a `data:` (or `visible:` / mark / declaration) map
// names, and where it resolves — `scope: document` is the engine's escape from
// the enclosing row to top-level params — and the frame an array source's rows
// open. A FRAME is a dotted data path as segments, `[]` for document scope.

import { DOCUMENT_SCOPE } from '../panel/model';
import { record } from '../wire/record';

export const ARRAY_SOURCE_TYPES = new Set(['table', 'repeat', 'repeat_flow', 'list']);

export function bindingKey(value: unknown): string | undefined {
  const key = record(value)?.key;
  return typeof key === 'string' && key !== '' ? key : undefined;
}

/** Where a `data:` binding's key actually resolves: `scope: document` is the
 * engine's explicit escape from the enclosing row to top-level params, so such
 * a binding counts at DOCUMENT scope even inside a cell. Every other authored
 * value — including a hostile non-string — keeps the ambient scope, matching
 * the engine's `element` default. Mirrors what `narrowDeclarations` already
 * does for a declared `{name}`. */
export function bindingScope(value: unknown, ambient: string | null): string | null {
  return record(value)?.scope === DOCUMENT_SCOPE ? null : ambient;
}

/** Where an item's own `data:` key resolves. A `list` resolves in its enclosing
 * rows; every other source is read from the ROOT wherever it sits (the engine
 * checks a repeat nested in a cell against the top-level catalog, and layout
 * reads it from root params). */
export function dataFrame(
  type: string,
  data: unknown,
  ambient: readonly string[],
): readonly string[] {
  const absolute = ARRAY_SOURCE_TYPES.has(type) && type !== 'list';
  return absolute || bindingScope(data, '') === null ? [] : ambient;
}

/** The frame an array source's rows open; `null` for any other item and for a
 * source that names no key. */
export function rowFrame(
  type: string,
  data: unknown,
  ambient: readonly string[],
): readonly string[] | null {
  const key = bindingKey(data);
  return ARRAY_SOURCE_TYPES.has(type) && key !== undefined
    ? [...dataFrame(type, data, ambient), ...key.split('.')]
    : null;
}

/** The frame an item's `bindings:` entries resolve in: a `list` reads its text
 * per entry, so its declarations resolve in its rows; any other item reads them
 * where it sits. */
export function declarationFrame(
  type: string,
  data: unknown,
  ambient: readonly string[],
): readonly string[] {
  return (type === 'list' ? rowFrame(type, data, ambient) : null) ?? ambient;
}
