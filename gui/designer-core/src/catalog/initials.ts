// What the key catalog says a key means when nothing authors it, and the range
// it holds a number to, for any shape of the catalog. Beside the shapes, the
// places that start a style key somewhere other than its value in `Style`: an
// item type and a text's circled `mark:`.

import { type CatalogNode, defNode, defs, itemBranch, ownEntry } from './defs';
import { boundsOf, type FieldBounds } from './fieldKinds';
import { styleKeyFacts } from './style';

/** A shape by its name in the catalog: a `$defs` name (`RowSpec`), or
 * `Item.<type>` / `Body.<type>` for one type of a union told apart by `type:`.
 * `undefined` for a name the catalog does not have. */
function shapeNode(shape: string): CatalogNode | undefined {
  const [name, ...type] = shape.split('.');
  const node = defNode(`#/$defs/${name}`);
  return type.length === 0
    ? node
    : node?.oneOf?.find((branch) => branch.properties?.type?.const === type.join('.'));
}

/** The node of `key` in `shape`: one of its own keys, else a key of the one
 * form of the shape that has it and no `type:` (a side of a per-side map). */
function keyNode(shape: string, key: string): CatalogNode | undefined {
  const node = shapeNode(shape);
  return ownEntry(node?.properties, key) ?? formKeyNode(node?.oneOf ?? [], key);
}

function formKeyNode(forms: readonly CatalogNode[], key: string): CatalogNode | undefined {
  return forms
    .filter((form) => form.properties?.type?.const === undefined)
    .map((form) => ownEntry(form.properties, key))
    .find((node) => node !== undefined);
}

/** The value `key` of `shape` takes when nothing authors it, in its wire form;
 * `undefined` where the engine works it out from something else, and for a
 * shape or a key the catalog does not have. */
export function keyInitial(shape: string, key: string): unknown {
  return keyNode(shape, key)?.['x-shojiku-initial'];
}

/** The range a number at `key` of `shape` is held to (on the resolved pt for a
 * length): the engine replaces a value outside it, with a warning. An end the
 * catalog does not state is `undefined`. */
export function keyBounds(shape: string, key: string): FieldBounds {
  return boundsOf(keyNode(shape, key) ?? {});
}

/** Where an item of `type` starts a style key somewhere other than its root
 * initial value (a form mark's 1 pt outline, a table's middle-aligned cells).
 * A `null` value means the item derives it (a char_grid sizes its glyphs from
 * the cell). */
export function itemInitialOverrides(type: string): Readonly<Record<string, unknown>> {
  return itemBranch(type)?.['x-shojiku-initial-overrides'] ?? {};
}

/** The value an item of `type` starts the style key `key` at: the type's own
 * where it has one (`undefined` where the item works it out itself), else the
 * key's initial value in `Style`. `undefined` also for a key `Style` does not
 * have. An empty or unknown `type` answers with `Style`'s. */
export function itemStyleInitial(type: string, key: string): unknown {
  const own = itemInitialOverrides(type);
  return Object.hasOwn(own, key) ? (own[key] ?? undefined) : styleKeyFacts(key)?.initial;
}

/** The value a key of a `line`'s own `style:` shape takes when nothing authors
 * it; `undefined` for a key the shape does not have. */
export function lineStyleInitial(key: string): unknown {
  return keyInitial('LineStyle', key);
}

/** Where a text item's circled `mark:` starts a style key somewhere other than
 * its root initial value (its 1 pt outline). */
export function textMarkInitialOverrides(): Readonly<Record<string, unknown>> {
  return defs().TextMark['x-shojiku-initial-overrides'];
}
