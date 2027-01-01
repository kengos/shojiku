// Pure form model for the document-metadata surface: what its summary reads out of
// the materialized `document:` map (`Editor.read('document')`), and the lists with
// the root-addressed named ops their editor dispatches. Framework-free so the
// extraction + op construction are exhaustively unit-testable; the component
// stays thin over it. The keys of one value are rows of the key catalog
// (`schema/KeyRows.tsx`).
//
// The two LISTS (`keywords`, `authors`) are written whole with `setStrings` —
// the same op the `styleNames` list uses — because they are flat scalar lists
// with no per-entry structure worth preserving; clearing the last entry removes
// the key rather than leaving an empty sequence behind.

import type { Op, ReadFn } from '@shojiku/designer-core';
import { record } from '../wire/record';

/** The list-valued metadata keys, in the order the surface shows them. */
export const META_LIST_KEYS = ['keywords', 'authors'] as const;
export type MetaListKey = (typeof META_LIST_KEYS)[number];

/** What the surface and its summary read of the metadata: the title as a bare wire
 * string and the two lists, each empty when unset. */
export interface DocumentMetaView {
  readonly title: string;
  readonly keywords: readonly string[];
  readonly authors: readonly string[];
}

/** A scalar's display string: strings verbatim, numbers stringified, anything
 * else empty (the field reads as unset). */
function display(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '';
}

/** A list's display entries. A non-list reads as empty, and a non-scalar entry
 * is dropped rather than shown as `[object Object]` — the document is
 * untrusted, and an entry the surface cannot address must not look editable. */
function displayList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(display).filter((entry) => entry !== '');
}

/** Read the metadata view from a materialized `document:` node. A missing key
 * or a value that is no map both read as all-empty. */
export function readDocumentMetaView(raw: unknown): DocumentMetaView {
  const rec = record(raw);
  return {
    title: display(rec?.title),
    keywords: displayList(rec?.keywords),
    authors: displayList(rec?.authors),
  };
}

/** The template's own `name:`, which sits at the ROOT beside `document:` and is the
 * PDF title when `document.title` is absent; `''` when unset, and for a value that is
 * no text. */
export function readTemplateName(read: ReadFn): string {
  return display(read('name'));
}

/** The op for a whole metadata list: an empty selection clears the key,
 * otherwise the list is written as a flow sequence. Blank entries are dropped
 * (a row the user emptied is a removal, not an empty string in the PDF). */
export function metaListOp(key: MetaListKey, entries: readonly string[]): Op {
  const kept = entries.map((entry) => entry.trim()).filter((entry) => entry !== '');
  return kept.length === 0
    ? { op: 'removeKey', path: undefined, keys: ['document', key] }
    : { op: 'setStrings', path: undefined, keys: ['document', key], values: kept };
}

/** The list with one row's committed value applied. `index === entries.length`
 * is the trailing blank row the surface always shows, so committing there
 * APPENDS — which is what makes "add" a place to type rather than a button
 * that authors an empty entry the engine would drop. An index outside that
 * range refuses (returns the list unchanged): the document is untrusted and a
 * stale row must never author a hole. */
export function replaceEntry(entries: readonly string[], index: number, value: string): string[] {
  if (index === entries.length) {
    return [...entries, value];
  }
  if (index < 0 || index > entries.length) {
    return [...entries];
  }
  return entries.map((entry, i) => (i === index ? value : entry));
}

/** The list with one entry removed. */
export function removeEntry(entries: readonly string[], index: number): string[] {
  return entries.filter((_, i) => i !== index);
}
