// The READ side of the property-panel model: it narrows a materialized item
// node (`Editor.read`) into the display values the panel's fields show. Pure and
// framework-free, so the extraction is exhaustively unit-testable. The op
// builders a field edit dispatches live in `model.ts`; the format-picker rows in
// `formatModel.ts`.
//
// Every narrowing degrades rather than throws — a hostile or unreadable node
// reads as unset, never as a crash — and no lookup indexes a plain-object table
// with a document-derived key.

import { itemKeyFacts, itemTypes } from '@shojiku/designer-core';
import { record } from '../wire/record';
import { STYLE_FIELDS } from './styleFieldSpecs';

export type ContentMode = 'text' | 'data';

export const BOX_AXES = ['x', 'y', 'w', 'h'] as const;
export type BoxAxis = (typeof BOX_AXES)[number];

/** The types this app treats as having no `box:` — `line` draws from
 * `from`/`to` points, `page_break` takes only `id`, and the engine rejects the
 * key on either as a parse error (`deny_unknown_fields`). The ONE home for
 * that: the placement classifier, canvas manipulation and the band placement of
 * an insert all consult this set rather than each keeping its own type list.
 *
 * It is NOT the wire's full boxless list, and the difference is deliberate.
 * Of the 15 `Item` variants, FOUR omit `box_`: these two plus `repeat` and
 * `repeat_flow`. The repeaters are excluded because this set gates canvas
 * MANIPULATION as well, where the boxless arm short-circuits before the
 * reorder classification — adding them would take drag-reordering away from
 * two types that legitimately have it in a flow body. Their real problem is
 * that they are flow-body-only (`canvas/dnd`'s `FLOW_ONLY`), which is a
 * different predicate and is enforced where it belongs. */
export const BOXLESS_TYPES: ReadonlySet<string> = new Set(['line', 'page_break']);

/** Whether the engine takes no `box:` on an item of `type`: writing the key on
 * one stops the whole document from parsing. False for a type the engine does
 * not know.
 *
 * True for `repeat` and `repeat_flow` too, which `BOXLESS_TYPES` leaves out for
 * the canvas's sake (above), so a surface that would WRITE a box asks this. */
export function takesNoBox(type: string): boolean {
  return itemTypes().includes(type) && itemKeyFacts(type, 'box') === undefined;
}

/** Whether an item of `type` is invalid without its `box:`, so an edit that
 * empties the box must leave the key in place. */
export function requiresBox(type: string): boolean {
  return itemKeyFacts(type, 'box')?.required === true;
}

/** Whether the engine takes `styleNames` on an item of `type` — the gate on the
 * named-style picker. On any other type (a `line`), one pick would write a key
 * that stops the whole document from parsing. */
export function takesStyleNames(type: string): boolean {
  return itemKeyFacts(type, 'styleNames') !== undefined;
}

/** The two FORM MARKS — the box-inscribed vector shapes whose *presence* is
 * content (`engine/core/src/template/marks.rs`). They share a wire family, a
 * presence predicate, and a paint rule that is emphatically NOT the border
 * box's: `Ctx::shape_paint` strokes one closed path, reducing a per-side
 * `borderWidth` map to its top side with a warning and ignoring `borderRadius`
 * outright. So they are their own set, and `hasBorderBox` is false for them. The
 * item panel's content and decoration gates, the content router and the
 * decoration tab all consult this one home. */
export const MARK_TYPES: ReadonlySet<string> = new Set(['ellipse', 'checkbox']);

export interface ItemView {
  readonly type: string;
  readonly hasText: boolean;
  readonly hasData: boolean;
  /** Whether the item carries inline rich text. `spans` takes PRECEDENCE over
   * `text`/`data` when non-empty (`engine/core/src/template/items.rs`), so this
   * decides whether the content tab shows the text/data pair at all — the pair
   * edits a key the engine ignores for such an item. */
  readonly hasSpans: boolean;
  readonly contentMode: ContentMode;
  readonly text: string;
  readonly dataKey: string;
  /** The binding's authored `data.scope` ('' when unset — the engine's
   * `element` default). Only `document` is meaningful to the picker; any
   * other authored value is reported verbatim so the badge never claims a
   * scope the file does not carry. */
  readonly dataScope: string;
  readonly format: string;
  /** The binding's blank-form placeholder (`data.placeholder`) — drawn when
   * the bound value is absent/empty. Empty string when unset. */
  readonly placeholder: string;
  /** `page_number`'s own `format` pattern (`{page} / {pages}`). */
  readonly pageFormat: string;
  /** Whether the item carries a `src` KEY — the image's fixed source. Kept apart
   * from `src` for the same reason `hasText` is apart from `text`: an authored
   * empty value and an absent key are different documents, and an op removing
   * a key that is not there is refused. */
  readonly hasSrc: boolean;
  /** An `image` item's template-time source (`data:` URI, inline SVG, or bundled
   * path). Empty for non-image items or a data-bound image. */
  readonly src: string;
  /** An `image` item's `fit` mode (empty = the engine default `contain`). */
  readonly fit: string;
  readonly styleNames: readonly string[];
  readonly style: Readonly<Record<string, string>>;
  readonly box: Readonly<Record<BoxAxis, string>>;
}

/** A scalar's display string: strings verbatim, numbers stringified, anything
 * else empty (the field reads as unset). Shared with the toolbar's effective-
 * style resolution (registry/defaults values go through the same narrowing). */
export function display(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Whether an item holds inline rich text: an empty `spans` list is none. */
export function hasSpans(node: Readonly<Record<string, unknown>>): boolean {
  return Array.isArray(node.spans) && node.spans.length > 0;
}

/** Extract the panel's display values from a materialized item node, or `null`
 * when the node is not an item map (nothing editable to show). */
export function readItemView(raw: unknown): ItemView | null {
  const rec = record(raw);
  if (rec === undefined || typeof rec.type !== 'string') {
    return null;
  }
  const data = record(rec.data);
  const style = record(rec.style) ?? {};
  const box = record(rec.box) ?? {};
  return {
    type: rec.type,
    hasText: rec.text !== undefined,
    hasSpans: hasSpans(rec),
    hasData: data !== undefined,
    contentMode: data !== undefined ? 'data' : 'text',
    text: display(rec.text),
    dataKey: display(data?.key),
    dataScope: typeof data?.scope === 'string' ? data.scope : '',
    format: display(data?.format),
    placeholder: display(data?.placeholder),
    // `page_number` carries its pattern at the item root, not under `data`.
    pageFormat: display(rec.format),
    hasSrc: rec.src !== undefined,
    src: display(rec.src),
    fit: display(rec.fit),
    styleNames: stringList(rec.styleNames),
    style: Object.fromEntries(STYLE_FIELDS.map((f) => [f.key, display(style[f.key])])),
    box: {
      x: display(box.x),
      y: display(box.y),
      w: display(box.w),
      h: display(box.h),
    },
  };
}

/** The registry names (styles or formats) a picker offers — the map's keys, or
 * `[]` when the registry is absent. */
export function registryNames(raw: unknown): string[] {
  return Object.keys(record(raw) ?? {});
}

/** A one-line summary of an `image` item's `src` for the panel: the detected
 * format acronym and the approximate encoded size (KiB). The `src` itself is
 * never rendered as text — a multi-megabyte data-URI in a field is a UX/perf
 * hazard, and this keeps the panel to a glanceable label. */
export function imageSourceSummary(src: string): { readonly format: string; readonly kib: number } {
  const kib = Math.round(src.length / 1024);
  const match = /^data:image\/([a-z+-]+)/.exec(src);
  if (match === null) {
    return { format: 'file', kib };
  }
  return { format: match[1] === 'svg+xml' ? 'SVG' : match[1].toUpperCase(), kib };
}
