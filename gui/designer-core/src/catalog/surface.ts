// The keys the catalog says a property surface takes (see `defs.ts`): the
// catalog half of what a generic "more settings" section lists. The other
// half — the keys a hand-made control on the same surface already edits — is
// the surface's own, and is taken away by its caller.

import { itemBranch, type ObjectNode } from './defs';
import type { CatalogField } from './fieldKinds';
import { type CompositeNames, objectFields } from './fieldSpec';
import { surfaceInitial } from './initials';
import { surfaceStyleKeys } from './style';
import { type StyleSurface, styleShape } from './styleSurface';

/** Where a panel edits keys of one catalog object: a `style:`, or, for `item`,
 * an item of `type`: its own keys, less the structural ones every item panel
 * edits through its own sections. */
export type CatalogSurface = StyleSurface | { readonly kind: 'item'; readonly type: string };

/** The item keys no generic section lists: the discriminator, the identity
 * and geometry, the style and its names, the visibility condition and the
 * data source each have an item panel section of their own. */
const STRUCTURAL_ITEM_KEYS: ReadonlySet<string> = new Set([
  'type',
  'id',
  'box',
  'style',
  'styleNames',
  'visible',
  'data',
]);

/** The keys a surface takes, in catalog order; empty for an item type the
 * catalog does not know, and for the `itemStyle` of one that takes no `Style`
 * key. */
export function surfaceKeys(surface: CatalogSurface): readonly string[] {
  return surface.kind === 'item' ? itemKeys(itemBranch(surface.type)) : surfaceStyleKeys(surface);
}

/** `surfaceKeys` with each key's kind, capability, requiredness and initial
 * value; `composites` as for `fieldSpec`. The capability is the key's own: what
 * an item type needs on top is `surfaceNeeds`'s answer, and when a key acts is
 * `styleKeyCondition`'s. */
export function surfaceFields(
  surface: CatalogSurface,
  composites: CompositeNames,
): readonly CatalogField[] {
  if (surface.kind === 'item') {
    const branch = itemBranch(surface.type);
    return branch === undefined ? [] : objectFields(branch, itemKeys(branch), composites);
  }
  return objectFields(styleShape(surface), surfaceStyleKeys(surface), composites).map((field) => ({
    ...field,
    initial: surfaceInitial(surface, field.key),
  }));
}

function itemKeys(branch: ObjectNode | undefined): readonly string[] {
  return Object.keys(branch?.properties ?? {}).filter((key) => !STRUCTURAL_ITEM_KEYS.has(key));
}
