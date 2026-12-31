// Every place a `style:` is written, as one type, and the catalog nodes that say
// which keys it takes there: the shape that defines the keys, and the nodes
// whose keywords narrow them.

import { type CatalogNode, defs, itemBranch, type ObjectNode, ownEntry } from './defs';

/** Where a `style:` is written:
 * - `style`: a named style (`styles.<name>`); `defaultsStyle`: `defaults.style`;
 * - `itemStyle`: an item, where `spans` says that a text holds at least one span;
 * - `frameStyle`: a repeat's `cell`, a card's `item` or a table column's `cell`;
 * - `markStyle`: the circle around a text; `lineStyle`: a line, whose style is a
 *   shape of its own; `spanStyle`: one span of a text;
 * - `tableStyle`: a part of a table, where `rule` is one conditional style;
 * - `columnStyle`: a table column, by what its body cells hold: a value of its
 *   `type`, or `cell`. */
export type StyleSurface =
  | { readonly kind: 'style' }
  | { readonly kind: 'defaultsStyle' }
  | { readonly kind: 'itemStyle'; readonly type: string; readonly spans?: boolean }
  | { readonly kind: 'frameStyle' }
  | { readonly kind: 'markStyle' }
  | { readonly kind: 'lineStyle' }
  | { readonly kind: 'spanStyle' }
  | {
      readonly kind: 'tableStyle';
      readonly place: 'header' | 'group' | 'row' | 'alternateRow' | 'rule';
    }
  | { readonly kind: 'columnStyle'; readonly content: string };

/** The name of the shape that defines the keys of a `style:` on `surface`. */
export function styleShapeName(surface: StyleSurface): 'LineStyle' | 'Style' {
  return surface.kind === 'lineStyle' ? 'LineStyle' : 'Style';
}

/** The shape that defines the keys of a `style:` on `surface`. */
export function styleShape(surface: StyleSurface): ObjectNode {
  return defs()[styleShapeName(surface)];
}

/** The nodes whose keywords narrow the keys of `styleShape` on `surface`. A text
 * with spans has two: what the catalog says of the `spans` key is about the
 * text's own `style:` once it holds one. Empty where every key of the shape is
 * taken as it is, and for an item type the catalog does not know. */
export function surfaceNodes(surface: StyleSurface): readonly CatalogNode[] {
  switch (surface.kind) {
    case 'style':
    case 'lineStyle':
      return [];
    case 'defaultsStyle':
      return [defs().TemplateDefaults.properties.style];
    case 'itemStyle':
      return itemNodes(surface.type, surface.spans === true);
    case 'frameStyle':
      return [defs().ContainerItem];
    case 'markStyle':
      return [defs().TextMark];
    case 'spanStyle':
      return [defs().Span];
    case 'tableStyle':
      return [tablePartNode(surface.place)];
    case 'columnStyle':
      return [columnNode(surface.content)];
  }
}

function itemNodes(type: string, spans: boolean): readonly CatalogNode[] {
  const branch = itemBranch(type);
  return [branch, spans ? branch?.properties.spans : undefined].filter(
    (node) => node !== undefined,
  );
}

function tablePartNode(place: Extract<StyleSurface, { kind: 'tableStyle' }>['place']): CatalogNode {
  const { TableHeaderSpec, HeaderGroup, RowSpec, RowConditionalStyle } = defs();
  switch (place) {
    case 'header':
      return TableHeaderSpec.properties.style;
    case 'group':
      return HeaderGroup.properties.style;
    case 'row':
      return RowSpec.properties.style;
    case 'alternateRow':
      return RowSpec.properties.alternateStyle;
    case 'rule':
      return RowConditionalStyle.properties.style;
  }
}

/** A `type` the catalog says nothing more of takes the style as a column does. */
function columnNode(content: string): CatalogNode {
  const { style, cell, type } = defs().Column.properties;
  if (content === 'cell') {
    return cell;
  }
  return ownEntry(type['x-shojiku-style-when'], content) ?? style;
}
