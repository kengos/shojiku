// The values the engine accepts for one of its named choices (`TextAlign`,
// `ImageFit`), read from the key catalog. A control that offers them reads the
// list here instead of holding a copy, so a value the engine adds is offered
// without a change to the control.

import { type CatalogNode, defNode } from './defs';
import { isString } from './fieldKinds';

/** The values of the choice `name` (a `$defs` name in the catalog), in the
 * order the catalog writes them, which is the order the engine declares them.
 * Empty for a shape that names no values and for a name the catalog lacks. */
export function enumValues(name: string): readonly string[] {
  const node = defNode(`#/$defs/${name}`);
  return node === undefined ? [] : choiceValues(node).filter(isString);
}

/** The values each arm of `node` names, `undefined` for an arm that names
 * none. A choice is written as one `enum` list, as one `const` per value (which
 * lets each value carry a description), or as a mix of the two. An arm of any
 * other shape, such as the map a custom page size takes, names no value. */
export function choiceValues(node: CatalogNode): readonly unknown[] {
  return node.enum ?? node.oneOf?.flatMap(choiceValues) ?? [node.const];
}
