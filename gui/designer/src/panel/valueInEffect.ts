// The value an item renders a key with when it does not set the key itself, and
// which place in the document made that value: what a panel field shows while
// its key is unset. The order the places are searched in is the key catalog's
// (`toolbar/cascade` walks it);
// what this adds is what the panel says about the answer, such as that a value
// the engine starts at has no source, since nothing in the document made it.

import type { EffectiveValue } from '../toolbar/effective';

/** The place in the document that made a value: a named style, something the
 * item sits in, or the document defaults. */
export type ValueSource =
  | { readonly kind: 'style'; readonly name: string }
  | { readonly kind: 'container' }
  | { readonly kind: 'document' };

export interface ValueInEffect {
  /** `''` where there is no value. */
  readonly value: string;
  /** `null` where nothing in the document made the value. */
  readonly source: ValueSource | null;
}

/** The place that made the value left once the item's own is gone. */
export function sourceOf({ cascadeOrigin, cascadeStyleName }: EffectiveValue): ValueSource | null {
  switch (cascadeOrigin) {
    case 'style':
      return { kind: 'style', name: cascadeStyleName };
    case 'inherited':
      return { kind: 'container' };
    case 'default':
      return { kind: 'document' };
    case 'engine':
    case 'unset':
      return null;
  }
}

/** `effective` with the value the engine starts the key at, where no layer has
 * one; a value the panel cannot show as text is one. `initial` is `''` where the engine has none either. */
export function withInitial(effective: EffectiveValue, initial: string): EffectiveValue {
  if (effective.cascadeOrigin !== 'unset' || initial === '') {
    return effective;
  }
  const below = { cascade: initial, cascadeOrigin: 'engine', cascadeStyleName: '' } as const;
  return effective.own === ''
    ? { ...below, value: initial, own: '', origin: 'engine', styleName: '' }
    : { ...effective, ...below };
}

/** What removing the item's own value leaves. `initial`: the value the engine
 * starts the key at. */
export function valueInEffect(effective: EffectiveValue, initial: string): ValueInEffect {
  const shown = withInitial(effective, initial);
  return { value: shown.cascade, source: sourceOf(shown) };
}
