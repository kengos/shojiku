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
  itemTakesStyle,
  type StyleSurface,
} from '@shojiku/designer-core';
import { ITEM_BOX } from './boxTarget';
import { takesKey } from './engineSupport';
import type { StyleSectionId } from './schema/styleSections';
import type { Translate } from './styleLabels';

/** Types whose typography is INHERITED by what they hold and paints nothing of
 * their own — a container's text keys reach its children through the cascade. */
export const TEXT_INHERIT_TYPES: ReadonlySet<string> = new Set(['container']);

/** The section-level `?` for the text section: only where the section does
 * something a reader would not expect — a container's text keys style what it
 * HOLDS and a table's what its cells start from, a char_grid's cells take a subset,
 * and a list cuts every entry to one line (it has no overflow section to say so). */
const TEXT_HELP: ReadonlyMap<string, string> = new Map([
  ['container', 'panel.itemSection.text.inheritHelp'],
  ['list', 'panel.itemSection.text.listHelp'],
  ['char_grid', 'panel.itemSection.text.charGridHelp'],
  ['table', 'panel.tableSection.text.help'],
]);

const TYPESETTING_HELP: ReadonlyMap<string, string> = new Map([
  ['container', 'panel.itemSection.typesetting.inheritHelp'],
  ['table', 'panel.itemSection.typesetting.tableHelp'],
]);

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

/** The sentence that says what the opacity of a style at `surface` fades. A column, a
 * header row and a header group are no item, and their text or image is theirs too. */
export function opacityHelpAt(surface: StyleSurface): string {
  if (decorationOnly(surface).includes('opacity')) {
    return 'panel.itemSection.opacity.decorationHelp';
  }
  return ['tableStyle', 'columnStyle'].includes(surface.kind)
    ? 'panel.itemSection.opacity.partHelp'
    : 'panel.itemSection.opacity.help';
}

/** What the fill section says that its rows do not: a check mark is painted in the
 * border color, and the fill of manuscript paper has its lines on another tab. */
const FILL_HELP: ReadonlyMap<string, string> = new Map([
  ['checkbox', 'panel.itemSection.fill.checkboxHelp'],
  ['char_grid', 'panel.itemSection.fill.charGridHelp'],
]);

/** The string id behind the `?` of the section `id`, where it has one. */
export function sectionHelpKey(id: StyleSectionId, type: string): string | undefined {
  switch (id) {
    case 'text':
      return TEXT_HELP.get(type);
    case 'overflow': {
      const key = overflowKeyOf(type);
      return key === null ? undefined : `panel.itemSection.overflow.${key}Help`;
    }
    case 'opacity':
      return opacityHelpKey(type);
    case 'fill':
      return FILL_HELP.get(type);
    case 'typesetting':
      return TYPESETTING_HELP.get(type);
  }
}

/** The sentence behind the `?` of the section `id`; a sentence that names another
 * place in the panel names it as its own heading does. */
export function sectionHelp(t: Translate, id: StyleSectionId, type: string): string | undefined {
  const key = sectionHelpKey(id, type);
  return key === undefined
    ? undefined
    : t(key, {
        section: t('panel.section.charGrid'),
        tab: t('panel.tab.box'),
        conditions: t('panel.tableSection.conditions.title'),
      });
}

/** Whether the type's padding field is offered against this engine: the type
 * has a `box`, and its padding moves something. A table directly in a flow body
 * takes the left and right sides only (`horizontalOnly` in `edgeRules.ts`). */
export function paddingOffered(type: string, capabilities: readonly string[] | undefined): boolean {
  const box = itemKeyFacts(type, 'box');
  return (
    box !== undefined &&
    !ignoresPadding({ kind: 'itemStyle', type }) &&
    takesKey({ surface: ITEM_BOX, needs: box.needs }, 'padding', capabilities)
  );
}
