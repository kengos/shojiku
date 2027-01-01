// Finding a shape of the key catalog, a key of one by name, and what a keyword
// says of a key's value.

import { type CatalogNode, defNode, ownEntry } from './defs';

/** A shape by its name in the catalog: a `$defs` name (`RowSpec`), or
 * `Item.<type>` / `Body.<type>` for one type of a union told apart by `type:`.
 * `undefined` for a name the catalog does not have. */
export function shapeNode(shape: string): CatalogNode | undefined {
  const [name, ...type] = shape.split('.');
  const node = defNode(`#/$defs/${name}`);
  return type.length === 0
    ? node
    : node?.oneOf?.find((branch) => branch.properties?.type?.const === type.join('.'));
}

/** The shape `node` refers to, through every reference; `node` itself where it
 * is no reference. */
export function referred(node: CatalogNode | undefined): CatalogNode | undefined {
  return node?.$ref === undefined ? node : referred(defNode(node.$ref));
}

/** The node of `key` in `shape`: one of its own keys, else a key of the one
 * form of the shape that has it and no `type:` (a side of a per-side map). A
 * shape or a form that only refers to another has the keys of that one. */
export function keyNode(shape: string, key: string): CatalogNode | undefined {
  const node = referred(shapeNode(shape));
  return ownEntry(node?.properties, key) ?? formKeyNode(node?.oneOf ?? [], key);
}

function formKeyNode(forms: readonly CatalogNode[], key: string): CatalogNode | undefined {
  return forms
    .map(referred)
    .filter((form) => form?.properties?.type?.const === undefined)
    .map((form) => ownEntry(form?.properties, key))
    .find((node) => node !== undefined);
}

/** What the keyword `word` says of a value of `node`: the node's own, else that
 * of the shape it refers to or of the first of its forms that has one. A list's
 * elements and a map's entries are other values, with keywords of their own. */
export function statedAt<Word extends keyof CatalogNode>(
  node: CatalogNode | undefined,
  word: Word,
): CatalogNode[Word] {
  if (node === undefined || node[word] !== undefined) {
    return node?.[word];
  }
  const target = node.$ref === undefined ? undefined : defNode(node.$ref);
  return [target, ...(node.anyOf ?? []), ...(node.oneOf ?? [])]
    .map((form) => statedAt(form, word))
    .find((stated) => stated !== undefined);
}
