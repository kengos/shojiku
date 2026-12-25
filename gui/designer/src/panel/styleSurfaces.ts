// Which text-and-box style controls an item TYPE is offered. A control appears
// only on the types whose engine honours the key: on any other type it would
// change nothing. Which style keys a type takes is read from the engine's key
// catalog (`itemTakesStyle`). The sets here are what the catalog does not state:
// which types get the text section, and facts it only describes in prose, each
// citing the layout code that decides it. Framework-free.

import { itemStyleKeys, itemTakesStyle } from '@shojiku/designer-core';
import { hasCapability } from './itemPanelProps';

/** Types whose OWN text the typography keys style (font, size, weight, slant,
 * alignment, line height, colour, letter spacing): the three text surfaces
 * (`engine/layout/src/engine/text/block.rs`, `band.rs` for a page number,
 * `list.rs` for list entries). */
export const TEXT_SURFACE_TYPES: ReadonlySet<string> = new Set(['text', 'page_number', 'list']);

/** Types whose typography is INHERITED by what they hold and paints nothing of
 * their own — a container's text keys reach its children through the cascade. */
export const TEXT_INHERIT_TYPES: ReadonlySet<string> = new Set(['container']);

/** The types on which `opacity` reaches only the item's own FILL and
 * BORDER: a QR code's modules stay opaque (scannability), and a container's
 * opacity is not group compositing, so its children are untouched. */
export const OPACITY_DECORATION_ONLY: ReadonlySet<string> = new Set(['qr_code', 'container']);

/** Types that honour `box.padding`. A `rect` and the two form marks ignore it
 * (nothing to inset), so they are left out rather than offered a field that
 * moves nothing. A `table` is here with a flow-body caveat (`sideSets`). */
export const PADDING_TYPES: ReadonlySet<string> = new Set([
  'text',
  'page_number',
  'list',
  'qr_code',
  'image',
  'container',
  'char_grid',
  'table',
]);

/** The capability under which a `char_grid` honours its own `textAlign`: a
 * partly filled line moves toward its end (downward when vertical). */
export const CHAR_GRID_ALIGN_CAPABILITY = 'char_grid.textAlign';

/** The keys a `char_grid` reads from its OWN style layers (its named styles and
 * its inline style) and never inherits: its cells are cell-relative, so an
 * ancestor's size or alignment must not shift them (`char_grid.rs`). Unset, the
 * size follows the cell and the alignment is the start of the line. */
export const CHAR_GRID_OWN_KEYS: ReadonlySet<string> = new Set(['fontSize', 'textAlign']);

/** The style keys a `char_grid` takes on this engine, for the typography rows to
 * pick theirs from. Its alignment came later than the item, under a capability
 * of its own. */
export function charGridTextKeys(capabilities: readonly string[] | undefined): readonly string[] {
  const align = hasCapability(capabilities, CHAR_GRID_ALIGN_CAPABILITY);
  return itemStyleKeys('char_grid').filter((key) => align || key !== 'textAlign');
}

/** The section-level `?` for the text section: only where the section does
 * something a reader would not expect — a container's text keys style what it
 * HOLDS, a char_grid's cells take a subset, and a list cuts every entry to one
 * line (it has no overflow section to say so). */
export function textHelpKey(type: string): string | undefined {
  if (TEXT_INHERIT_TYPES.has(type)) {
    return 'panel.itemSection.text.inheritHelp';
  }
  if (type === 'list') {
    return 'panel.itemSection.text.listHelp';
  }
  return type === 'char_grid' ? 'panel.itemSection.text.charGridHelp' : undefined;
}

/** Which overflow key the type honours, if any. */
export function overflowKeyOf(type: string): 'textOverflow' | 'overflow' | null {
  if (itemTakesStyle(type, 'textOverflow')) {
    return 'textOverflow';
  }
  return itemTakesStyle(type, 'overflow') ? 'overflow' : null;
}

/** The fill-and-border section's title: a `line`'s is its stroke, and a
 * `char_grid` has a fill but no border control (its lines are the ruling). */
export function fillTitleKey(type: string): string {
  if (type === 'line') {
    return 'panel.field.line';
  }
  return type === 'char_grid' ? 'panel.itemSection.fill.fillOnly' : 'panel.itemSection.fill.title';
}

/** The section that starts open: the first one, except that a container
 * opens on its fill — its text keys only reach what it holds, and its fill and
 * border are what it draws itself. */
export function openingSection(
  type: string,
  sections: readonly { readonly id: string }[],
): string | undefined {
  const preferred = TEXT_INHERIT_TYPES.has(type)
    ? sections.find((section) => section.id === 'item.fill')
    : undefined;
  return (preferred ?? sections[0])?.id;
}

/** Whether the type's opacity field is offered against this engine: the type
 * takes the key, `style.opacity` is declared, and for an image `image.opacity`
 * too (the asset's own alpha arrived on its own key). A `line` is named here
 * because its `style:` is a shape of its own (`LineStyle`), whose `opacity` the
 * catalog does not list among the item's style keys. */
export function opacityOffered(type: string, capabilities: readonly string[] | undefined): boolean {
  return (
    (type === 'line' || itemTakesStyle(type, 'opacity')) &&
    hasCapability(capabilities, 'style.opacity') &&
    (type !== 'image' || hasCapability(capabilities, 'image.opacity'))
  );
}

/** Whether the type's opacity fades only its own fill and border, for the
 * section's `?` to say so. */
export function opacityDecorationOnly(type: string): boolean {
  return OPACITY_DECORATION_ONLY.has(type);
}

/** Whether the type's padding field is offered against this engine. */
export function paddingOffered(type: string, capabilities: readonly string[] | undefined): boolean {
  return PADDING_TYPES.has(type) && hasCapability(capabilities, 'box.padding');
}
