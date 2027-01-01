// What the `styles:` registry IS and how it READS: the registry's cap, one
// entry's shape, the ordered view built from the materialized `styles:` map,
// and the name-list hygiene its references need (`dedupe`). Framework-free so
// it is exhaustively unit-testable; the components stay thin over it.
//
// The op-planning halves live beside it, split by what they can be refused BY:
// `styleRefOps` (rename / delete — the reference rewrite, refusable by the
// usage walk) and `styleFieldOps` (create / update — one entry's own fields).
// Their shared result vocabulary is `stylePlan`.
//
// `dedupe` lives here rather than with the reference rewrite because the
// selection-capture model under `styles/` needs it alongside `mostStyles` —
// registry vocabulary a capture reuses, not something specific to renaming.

import { record } from '../wire/record';
import { mostEntries } from './engineBounds';
import { STYLE_FIELDS } from './styleFieldSpecs';

/** The most entries the engine reads of the `styles:` registry — creating past it would
 * author a `too_many_styles`-warning template, so the model refuses instead. */
export function mostStyles(): number {
  return mostEntries('Template', 'styles');
}

/** One registry entry: its name, what its look is previewed from
 * (`styleDisplay`), and the entry's own map as authored, which the form edits. */
export interface StyleEntry {
  readonly name: string;
  readonly style: Readonly<Record<string, string>>;
  readonly values: Readonly<Record<string, unknown>>;
}

function display(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '';
}

/** The `STYLE_FIELDS` of a style's own map as text, `''` for one it does not set:
 * what `stylePreview` draws a style from. */
export function styleDisplay(values: Readonly<Record<string, unknown>>): Record<string, string> {
  return Object.fromEntries(STYLE_FIELDS.map(({ key }) => [key, display(values[key])]));
}

/** Drop duplicate names, preserving first-seen order (a `styleNames` list may
 * gain a duplicate when a rename maps one name onto another already present). */
export function dedupe(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    if (!seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

/** Read the ordered registry view from a materialized `styles:` node. An
 * empty-string name is skipped — it is unaddressable by the `keys` grammar
 * (an empty key segment is rejected), so it must never be offered for edit. A
 * non-map value reads as no entries. */
export function readStylesView(raw: unknown): StyleEntry[] {
  const map = record(raw);
  if (map === undefined) {
    return [];
  }
  const entries: StyleEntry[] = [];
  for (const [name, value] of Object.entries(map)) {
    if (name.length === 0) {
      continue;
    }
    const values = record(value) ?? {};
    entries.push({ name, style: styleDisplay(values), values });
  }
  return entries;
}
