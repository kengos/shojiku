// Which maps stay in the document as `{}` once an op took their last key: the ones
// whose going would take away more than what the op was asked to remove. What they are is
// the key catalog's to say.

import { type Document, isAlias, isScalar, type YAMLMap } from 'yaml';
import { isGivenName } from './catalog/givenName';
import { itemKeyFacts } from './catalog/itemKey';
import { parsePath, toYamlPath } from './path';

/** The two documents the ops edit. An op does not say which one it is for, and no name
 * of the one is a key of the other. */
const DOCUMENTS = ['Template', 'Definitions'];

/** The type the item `map` states; `undefined` for a map that states none. */
function statedType(doc: Document, map: YAMLMap): string | undefined {
  const stated = map.get('type');
  const node = isAlias(stated) ? stated.resolve(doc) : stated;
  const type = isScalar(node) ? node.value : node;
  return typeof type === 'string' ? type : undefined;
}

/** Whether the map at `keys` under `path` is an entry its author gave the name of: the
 * rest of the document may refer to it by that name. */
function isNamedEntry(doc: Document, path: string | undefined, keys: readonly string[]): boolean {
  const steps = [...(path === undefined ? [] : toYamlPath(parsePath(path))), ...keys];
  // What is in a list is an item, if it is anything that holds names.
  const start = steps.reduce<number>((at, step, i) => (typeof step === 'number' ? i + 1 : at), 0);
  const names = steps.slice(start) as string[];
  if (start === 0) {
    return DOCUMENTS.some((shape) => isGivenName(shape, names));
  }
  // The op went through it by a key, so it is a map.
  const item = doc.getIn(steps.slice(0, start)) as YAMLMap;
  // One that states no type is no shape of the catalog, which has no names then.
  return isGivenName(`Item.${statedType(doc, item)}`, names);
}

/** Whether the map at `keys` under `path`, whose parent is `parent`, stays once it is
 * empty: its item is refused without it, or it is an entry with a name of its own. */
export function staysEmpty(
  doc: Document,
  parent: YAMLMap,
  path: string | undefined,
  keys: readonly string[],
): boolean {
  const type = statedType(doc, parent);
  const key = keys[keys.length - 1];
  return (
    (type !== undefined && itemKeyFacts(type, key)?.required === true) ||
    isNamedEntry(doc, path, keys)
  );
}
