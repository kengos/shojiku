// The value an item renders a key with when it does not set the key itself, and
// which place in the document made that value: what a panel field shows while
// its key is unset. The order the places are searched in is the key catalog's
// (`toolbar/cascade` walks it);
// what this adds is what the panel says about the answer, such as that a value
// the engine starts at has no source, since nothing in the document made it.

import type { Cascade, EffectiveValue, StyleOrigin } from '../toolbar/effective';

/** The place in the document that made a value: a named style, a part of the
 * table the place is in, something further out, or the document defaults. */
export type ValueSource =
  | { readonly kind: 'style'; readonly name: string }
  | { readonly kind: 'header' | 'row' | 'table' | 'container' | 'document' };

export interface ValueInEffect {
  /** `''` where there is no value. */
  readonly value: string;
  /** `null` where nothing in the document made the value. */
  readonly source: ValueSource | null;
  /** The value is one for each side of a box, which is no text (`EffectiveValue`). */
  readonly bySide?: true;
}

/** The place an origin names; `styleName` is the named style of `style`. */
export function sourceFrom(origin: StyleOrigin, styleName: string): ValueSource | null {
  switch (origin) {
    case 'style':
      return { kind: 'style', name: styleName };
    case 'header':
    case 'row':
    case 'table':
      return { kind: origin };
    case 'inherited':
      return { kind: 'container' };
    case 'default':
      return { kind: 'document' };
    case 'own':
    case 'engine':
    case 'unknown':
    case 'unset':
      return null;
  }
}

/** The place that made the value left once the item's own is gone. */
export function sourceOf({ cascadeOrigin, cascadeStyleName }: EffectiveValue): ValueSource | null {
  return sourceFrom(cascadeOrigin, cascadeStyleName);
}

/** `below` with the value the engine starts the key at, where no layer has one; a
 * value the panel cannot show as text is one. `initial` is `''` where the engine
 * has none either. */
export function cascadeOr<T extends Cascade>(below: T, initial: string): T {
  return below.cascadeOrigin !== 'unset' || initial === ''
    ? below
    : { ...below, cascade: initial, cascadeOrigin: 'engine' };
}

/** `effective` with `cascadeOr` under the place's own value. */
export function withInitial(effective: EffectiveValue, initial: string): EffectiveValue {
  const shown = cascadeOr(effective, initial);
  // Not by `own === ''`: a value by side of the place's own is `''` too.
  return shown.origin !== 'own'
    ? { ...shown, value: shown.cascade, origin: shown.cascadeOrigin }
    : shown;
}

/** What removing the item's own value leaves. `initial`: the value the engine
 * starts the key at. */
export function valueInEffect(effective: EffectiveValue, initial: string): ValueInEffect {
  const shown = cascadeOr(effective, initial);
  return { value: shown.cascade, source: sourceOf(shown), bySide: shown.cascadeBySide };
}
