// The keys the catalog says a property surface takes (see `defs.ts`): the
// catalog half of what a generic "more settings" section lists. The other
// half — the keys a hand-made control on the same surface already edits — is
// the surface's own, and is taken away by its caller.

import { styleKeyBelow } from './below';
import type { ObjectNode } from './defs';
import { inertValues, styleKeyCondition } from './effects';
import type { CatalogField } from './fieldKinds';
import { type CompositeNames, objectFields } from './fieldSpec';
import { surfaceInitial } from './initials';
import { shapeNode } from './keyNode';
import { surfaceStyleKeys } from './style';
import { type StyleSurface, styleShape, styleShapeName } from './styleSurface';
import { styleKeyNeeds } from './support';

/** Where a panel edits keys of one catalog object: a `style:`; for `item`, an
 * item of `type`: its own keys, less the structural ones every item panel edits
 * through its own sections; for `shape`, an object of the shape of that name
 * (`RowSpec`), with all its keys. */
export type CatalogSurface =
  | StyleSurface
  | { readonly kind: 'item'; readonly type: string }
  | { readonly kind: 'shape'; readonly shape: string };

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

/** The name of the catalog shape `surface` writes the keys of, as `keyBounds` and
 * the other reads by shape take it. */
export function surfaceShape(surface: CatalogSurface): string {
  switch (surface.kind) {
    case 'item':
      return `Item.${surface.type}`;
    case 'shape':
      return surface.shape;
    default:
      return styleShapeName(surface);
  }
}

/** The keys a surface takes, in catalog order; empty for an item type or a shape
 * the catalog does not know, and for the `itemStyle` of a type that takes no
 * `Style` key. */
export function surfaceKeys(surface: CatalogSurface): readonly string[] {
  return surface.kind === 'item' || surface.kind === 'shape'
    ? objectKeys(surface)
    : surfaceStyleKeys(surface);
}

/** `surfaceKeys` with what the engine says about each key there; `composites` as
 * for `fieldSpec`. */
export function surfaceFields(
  surface: CatalogSurface,
  composites: CompositeNames,
): readonly CatalogField[] {
  if (surface.kind === 'item' || surface.kind === 'shape') {
    return objectFields(objectNode(surface), objectKeys(surface), composites);
  }
  return objectFields(styleShape(surface), surfaceStyleKeys(surface), composites).map((field) => ({
    ...field,
    needs: styleKeyNeeds(surface, field.key),
    condition: styleKeyCondition(surface, field.key),
    inert: inertValues(surface, field.key),
    below: styleKeyBelow(surface, field.key),
    initial: surfaceInitial(surface, field.key),
  }));
}

type ObjectSurface = Exclude<CatalogSurface, StyleSurface>;

/** The shape of an item or of another object; one with no keys where the catalog
 * does not have it, or it lists none by name. */
function objectNode(surface: ObjectSurface): ObjectNode {
  return { properties: {}, ...shapeNode(surfaceShape(surface)) };
}

function objectKeys(surface: ObjectSurface): readonly string[] {
  const keys = Object.keys(objectNode(surface).properties);
  return surface.kind === 'item' ? keys.filter((key) => !STRUCTURAL_ITEM_KEYS.has(key)) : keys;
}
