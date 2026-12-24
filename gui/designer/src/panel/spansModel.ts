// The READ side of a text item's `spans:` — inline rich text, and the panel's
// only view of it. Until now the Designer had none at all: `itemView` reads
// `text:` and nothing else, so a spans-carrying item showed (and let the reader
// EDIT) a key the engine ignores — `spans` takes precedence over `text`/`data`
// when non-empty, and authoring one makes the document warn
// (`engine/core/src/validate/spans.rs`, `span_content_conflict`).
//
// Every field is narrowed the way `text/declModel` narrows `bindings:` —
// templates are untrusted, so a hostile shape degrades to "unset" rather than
// throwing. The one thing that must NOT degrade is `index`: it is the wire
// position the write path addresses (`<item>.spans[i]`), so a skipped entry
// leaves a GAP in the returned indices rather than renumbering its neighbours.

import type { ReadFn } from '@shojiku/designer-core';
import { readItem } from '../text/declModel';
import { record } from '../wire/record';
import { display } from './itemView';

/** Mirrors `MAX_SPANS` in `engine/core/src/template/spans.rs`. The engine
 * applies the first `MAX_SPANS` and warns (`too_many_spans`) about the rest, so
 * capping the LIST here shows exactly the fragments that render and owes the
 * reader no extra sentence. It is a DISPLAY bound only — the declaration name
 * sets in `text/declModel` stay uncapped, or a minted name could collide with
 * one a span past the cap is still using. Pinned against the Rust by
 * `spansModel.test.ts`. */
export const MAX_SPANS = 256;

/** One fragment as the panel shows it. `text` and `dataKey` are mutually
 * exclusive on a well-formed span (the engine warns when both are set and
 * `data` wins); both empty is an `empty_span`, which the row still has to
 * render as SOMETHING rather than a blank. */
export interface SpanView {
  /** The wire index — what `<item>.spans[index]` addresses. Not the row's
   * position in this array, which a skipped entry makes differ. */
  readonly index: number;
  readonly text: string;
  readonly dataKey: string;
  /** Whether the fragment carries a `data:` map at all — the BOUND state,
   * which an empty key does not end: the field picker keeps an emptied key
   * present "so the validation warning surfaces" and the reader can pick
   * again, exactly as the item panel's `hasData` does. */
  readonly bound: boolean;
  /** The binding's `data.format`, `data.placeholder` and `data.scope` — the
   * same three options an item's own `data:` carries, because a fragment's
   * `data:` IS that `Binding` (`engine/core/src/template/spans.rs`), resolved
   * by the same `resolve_content`. `''` when unset or not a scalar; a number
   * shows as its decimal, as the item panel shows it (`display`). The scope is
   * string-only. */
  readonly format: string;
  readonly placeholder: string;
  readonly dataScope: string;
  /** This fragment's own `link.url`, `''` when it carries none. */
  readonly url: string;
  /** The named styles this fragment lists, in wire order. */
  readonly styleNames: readonly string[];
  /** The METRIC style values, as display strings (`''` when unset).
   *
   * They live HERE rather than on the flow surface's own model on purpose: the
   * canvas editor is "deliberately NOT WYSIWYG — the Designer never re-resolves
   * fonts/styles" (`canvas/InlineTextEditor`), so showing a metric there would
   * make its line breaks a prediction of the engine's. The panel is a list of
   * VALUES and claims no such thing, which is why the metrics are edited here
   * and the four marks are edited in the flow. */
  readonly metrics: Readonly<Record<string, string>>;
}

/** The style keys the panel edits per fragment — the METRICS, which the flow
 * surface deliberately does not show. The marks (`fontWeight`, `fontStyle`,
 * `textDecoration`, `color`) belong to the selection and are absent here.
 *
 * The engine honours a third metric per span, `letterSpacing`, and this list
 * does NOT carry it yet. The item panel edits it through its own control
 * (`TextLookFields`), not through `panel/styleFieldSpecs`'s registry, and the
 * fragment inspector draws its controls from that registry — so a fragment has
 * no control for it. A split still keeps an authored value on both halves
 * (`spanWire.inheritedStyle`). */
export const SPAN_METRIC_KEYS = ['fontSize', 'fontFamily'] as const;

/** The fragments of the item at `path`, or `[]` for an item with no `spans:`
 * (and for any hostile shape). */
export function readSpans(read: ReadFn, path: string): readonly SpanView[] {
  return narrowSpans(readItem(read, path)?.spans);
}

/** [`readSpans`] over an already-materialized value, so the pure tests and the
 * op builders can share one narrowing. */
export function narrowSpans(value: unknown): readonly SpanView[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: SpanView[] = [];
  for (const [index, entry] of value.slice(0, MAX_SPANS).entries()) {
    const span = record(entry);
    if (span === undefined) {
      continue;
    }
    const style = record(span.style);
    const data = record(span.data);
    out.push({
      index,
      text: display(span.text),
      dataKey: display(data?.key),
      bound: data !== undefined,
      format: display(data?.format),
      placeholder: display(data?.placeholder),
      dataScope: typeof data?.scope === 'string' ? data.scope : '',
      url: display(record(span.link)?.url),
      styleNames: Array.isArray(span.styleNames)
        ? span.styleNames.filter((name): name is string => typeof name === 'string')
        : [],
      metrics: Object.fromEntries(SPAN_METRIC_KEYS.map((key) => [key, display(style?.[key])])),
    });
  }
  return out;
}
