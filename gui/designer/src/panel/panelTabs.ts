// Which surfaces the per-item panel offers a type: the tab set, and what the
// placement tab carries for types that have no box. The property panel's
// type→surface routing table, kept apart from `ItemPanel.tsx` (which renders
// it) so the table reads — and is tested — without rendering anything.
// Framework-free; no lookup indexes a plain object with a document's type name,
// so a name such as `constructor` finds nothing.

import { hasBorderBox } from './borderTypes';
import { type ItemView, MARK_TYPES, takesNoBox } from './itemView';

export type PanelTab = 'content' | 'style' | 'box';

/** Item types that have a content tab. `rect`/`line` and other pure-chrome
 * items have none; `qr_code` edits content like a text item (engine reference). */
const CONTENT_TAB_TYPES = new Set([
  'text',
  'qr_code',
  // Its content is a text item's (static text with `{key}`, or one bound
  // value) — and without this it had NO content surface at all, so a preset's
  // manuscript paper could not be rebound or retyped anywhere in the Designer.
  // `hasBorderBox` is false for it: a char_grid's `borderWidth` is the GRID
  // RULING width, not a border box, so the border cluster's per-side model
  // would author a different property under the same spelling. Its decoration
  // tab carries the glyphs' text keys, the fill and the opacity instead.
  'char_grid',
  'table',
  // The three non-table iterables share one content surface: the array they
  // repeat over (`IterableSourceSection`).
  'repeat_flow',
  'repeat',
  'list',
  'image',
  'page_number',
  // The two form marks. Their content is their PRESENCE — whether the oval or
  // the tick draws at all — which is the engine's own word for it ("a mark's
  // *presence* is content"), and without this an inserted mark could be moved
  // and painted but never bound to the data that decides it.
  ...MARK_TYPES,
]);

/** The types with a decoration tab and no border box: `line` and the two form
 * marks, whose stroke is their own shape (see `MARK_TYPES`), and `char_grid`,
 * whose look is its glyphs, its fill and its opacity (its ruling stays with the
 * grid on the placement tab). */
const STYLED_WITHOUT_BORDER_BOX: ReadonlySet<string> = new Set([
  'line',
  ...MARK_TYPES,
  'char_grid',
]);

/** Whether the type gets a decoration tab. */
function isStyled(type: string): boolean {
  return hasBorderBox(type) || STYLED_WITHOUT_BORDER_BOX.has(type);
}

/** What a placement tab carries: the box fields, or a type's own editor. */
export type PlacementBody = 'box' | 'points' | 'repeatGrid';

/** Types whose placement tab is NOT the box fields, and what it carries instead.
 * Both take no `box:` — the engine rejects the key on either as a parse error —
 * yet both have a position worth editing. A `line`'s is its two endpoints. A
 * `repeat`'s is its grid: how many cells each sheet holds, their gaps and fill
 * order, where the grid starts and whether it is marked for cutting — the
 * `char_grid` precedent, whose grid geometry likewise lives where an author goes
 * to make a thing bigger. */
const OWN_PLACEMENT: ReadonlyMap<string, PlacementBody> = new Map([
  ['line', 'points'],
  ['repeat', 'repeatGrid'],
]);

/** The placement tab's body for a type. */
export function placementBody(type: string): PlacementBody {
  return OWN_PLACEMENT.get(type) ?? 'box';
}

/** The note a TAB-LESS item's panel opens with.
 *
 * Of the wire's item types exactly one gets no tab: `page_break` (its suite
 * walks every type to keep that true). Its empty panel is the WHOLE item rather
 * than a missing surface, so the note says what the item does.
 *
 * A break at the top of an untouched page is a NO-OP — the engine collapses it
 * (`flow.rs`: `if !layouter.fresh_page`), so consecutive breaks never generate
 * a blank page. On a blank document, then, the first thing Insert ▸ Page break
 * produces is nothing at all, and a panel promising "everything after this
 * starts on a new page" would be answering a question the reader is not
 * asking with a claim the document does not honour.
 *
 * Index 0 is the case the panel can actually SEE. It is sufficient, not
 * necessary — a predecessor that exactly fills the page leaves the break
 * redundant too — but that one still ends with the following content on a
 * fresh page, so the general note stays true there. */
export function tabLessNoteKey(path: string): string {
  return /\[0\]$/.test(path) ? 'panel.pageBreak.noteFirst' : 'panel.pageBreak.note';
}

/** The tabs that apply to an item, in fixed content→decoration→placement
 * order. A type gets the placement tab when it has a position the panel can
 * author — a box, or its own placement editor (`OWN_PLACEMENT`). One type ends
 * up with NO tab at all: `page_break`, which takes only `id` and `visible:` on
 * the wire.
 *
 * The gate is `takesNoBox`, not the narrower canvas set: a placement tab
 * over a type the wire gives no `box:` authors a key that stops the document
 * parsing, which is a worse offer than no tab. */
export function applicableTabs(view: ItemView): PanelTab[] {
  const tabs: PanelTab[] = [];
  if (CONTENT_TAB_TYPES.has(view.type)) {
    tabs.push('content');
  }
  if (isStyled(view.type)) {
    tabs.push('style');
  }
  if (!takesNoBox(view.type) || OWN_PLACEMENT.has(view.type)) {
    tabs.push('box');
  }
  return tabs;
}
