// One place in a document that writes a style: its own `style` and the named
// styles it is given, and the value of one key there. Every layer of the cascade
// is one, the selected place included.
//
// Named styles are looked up by strings of an untrusted document, so the lookup
// reads a registry's own properties only, never a prototype's.

import type { FieldSpec } from '@shojiku/designer-core';
import { display } from '../panel/itemView';
import { combineToken } from '../panel/typesettingModel';
import { record } from '../wire/record';

/** The `style` and the `styleNames` of a place, as they are written. */
export interface StyledNode {
  readonly style: unknown;
  readonly styleNames: unknown;
}

/** The style and the named styles of a map of the document; neither where there
 * is no such map. */
export function styledNode(node: Readonly<Record<string, unknown>> | undefined): StyledNode {
  return { style: node?.style, styleNames: node?.styleNames };
}

/** One style value as the display string every resolution compares. A key
 * whose wire form can be a MAP reads through its own codec — without it a
 * `textCombineUpright: { digits: 2 }` in a named style or an ancestor resolves
 * as unset. Every other key keeps `display` (a map there is not a value the
 * panel shows). */
export function styleValue(key: string, raw: unknown): string {
  return key === 'textCombineUpright' ? combineToken(raw) : display(raw);
}

/** Whether a value of a key is one for each side of a box: a map, on a key that
 * also takes one value for all four. No control for the one value can show it, and
 * it is no text (`styleValue`), so it is a state of its own and not "unset". `spec`
 * is what the key catalog says of the key, asked only over a map: few values are
 * one. */
export function isBySide(raw: unknown, spec: () => FieldSpec | undefined): boolean {
  return record(raw) !== undefined && spec()?.kind === 'sides';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** A value as it is written, and the named style that writes it (`''` for the
 * place's own `style`). */
export interface WrittenValue {
  readonly raw: unknown;
  readonly styleName: string;
}

/** Whether a value is there: a key with nothing after it sets nothing. An empty
 * text is a value, and so is one of a shape the key does not take, since the
 * engine does not go on to the next place either. */
function isSet(raw: unknown): boolean {
  return raw !== undefined && raw !== null;
}

/** The value `node` writes for `key` in its own `style`; `undefined` too for a
 * key with nothing after it, which the engine reads as one that is not there. */
export function ownValue(node: StyledNode, key: string): unknown {
  return record(node.style)?.[key] ?? undefined;
}

/** The value the named styles of `node` give `key`: in listed order, the LATER
 * wins. */
export function namedValue(
  node: StyledNode,
  registry: Readonly<Record<string, unknown>>,
  key: string,
): WrittenValue | null {
  const names = stringList(node.styleNames);
  for (let i = names.length - 1; i >= 0; i--) {
    const name = names[i];
    if (!Object.hasOwn(registry, name)) {
      continue;
    }
    const raw = record(registry[name])?.[key];
    if (isSet(raw)) {
      return { raw, styleName: name };
    }
  }
  return null;
}

/** The value `node` gives `key`: its own style over its named styles, as the
 * engine resolves one layer. */
export function levelValue(
  node: StyledNode,
  registry: Readonly<Record<string, unknown>>,
  key: string,
): WrittenValue | null {
  const raw = ownValue(node, key);
  return isSet(raw) ? { raw, styleName: '' } : namedValue(node, registry, key);
}
