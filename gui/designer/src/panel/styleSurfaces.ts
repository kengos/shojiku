// Which text-and-box style controls an item TYPE is offered. A control appears
// only on the types whose engine honours the key: on any other type it would
// change nothing. Which style keys a type takes, and where one reaches less than
// the whole item, is read from the engine's key catalog. The set here is the
// Designer's own choice of which types say that the text keys style what the item
// holds. Framework-free.

import {
  decorationOnly,
  ignoresPadding,
  itemKeyFacts,
  itemStyleKeys,
  itemTakesStyle,
  type StyleSurface,
  styleKeyNeeds,
  surfaceNeeds,
} from '@shojiku/designer-core';
import { supports } from './engineSupport';
import { hasCapability } from './itemPanelProps';
import type { StyleSectionId } from './schema/styleSections';

/** Types whose typography is INHERITED by what they hold and paints nothing of
 * their own — a container's text keys reach its children through the cascade. */
export const TEXT_INHERIT_TYPES: ReadonlySet<string> = new Set(['container']);

/** The style keys a `char_grid` takes on this engine, for the typography rows to
 * pick theirs from. Only what the item type itself needs decides (its
 * `textAlign` came later than the item), not the key's own capability. */
export function charGridTextKeys(capabilities: readonly string[] | undefined): readonly string[] {
  return itemStyleKeys('char_grid').filter((key) =>
    supports(capabilities, surfaceNeeds({ kind: 'itemStyle', type: 'char_grid' }, key)),
  );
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
 * takes the key, and the engine declares what the key needs there. */
export function opacityOffered(type: string, capabilities: readonly string[] | undefined): boolean {
  return (
    itemTakesStyle(type, 'opacity') &&
    supports(capabilities, styleKeyNeeds({ kind: 'itemStyle', type }, 'opacity'))
  );
}

/** Whether the type's opacity fades only its own fill and border, for the
 * section's `?` to say so: a QR code's modules stay opaque, and a container's
 * children are untouched. */
export function opacityDecorationOnly(type: string): boolean {
  return decorationOnly({ kind: 'itemStyle', type }).includes('opacity');
}

/** The sentence behind the opacity section's `?`. */
export function opacityHelpKey(type: string): string {
  return opacityHelpAt({ kind: 'itemStyle', type });
}

/** The sentence that says what the opacity of a style at `surface` fades. */
export function opacityHelpAt(surface: StyleSurface): string {
  return decorationOnly(surface).includes('opacity')
    ? 'panel.itemSection.opacity.decorationHelp'
    : 'panel.itemSection.opacity.help';
}

/** The sentence behind the `?` of the section `id`, where it has one. A check
 * mark is painted in the border color, which the name of the row does not say. */
export function sectionHelpKey(id: StyleSectionId, type: string): string | undefined {
  switch (id) {
    case 'text':
      return textHelpKey(type);
    case 'overflow': {
      const key = overflowKeyOf(type);
      return key === null ? undefined : `panel.itemSection.overflow.${key}Help`;
    }
    case 'opacity':
      return opacityHelpKey(type);
    case 'fill':
      return type === 'checkbox' ? 'panel.itemSection.fill.checkboxHelp' : undefined;
    case 'typesetting':
      return TEXT_INHERIT_TYPES.has(type) ? 'panel.itemSection.typesetting.inheritHelp' : undefined;
  }
}

/** Whether the type's padding field is offered against this engine: the type
 * has a `box`, and its padding moves something. A table directly in a flow body
 * takes the left and right sides only (`horizontalOnly` in `edgeRules.ts`). */
export function paddingOffered(type: string, capabilities: readonly string[] | undefined): boolean {
  return (
    itemKeyFacts(type, 'box') !== undefined &&
    !ignoresPadding({ kind: 'itemStyle', type }) &&
    hasCapability(capabilities, 'box.padding')
  );
}
