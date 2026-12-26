// The value an item renders a key with when it does not set the key itself, and
// which place in the document made that value: what a panel field shows while
// its key is unset. The order the places are searched in is `toolbar/effective`'s;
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

/** What removing the item's own value leaves. `initial`: the value the engine
 * starts the key at, for a key `effective` has no value for. */
export function valueInEffect(effective: EffectiveValue, initial: string): ValueInEffect {
  return {
    value: effective.cascade === '' ? initial : effective.cascade,
    source: sourceOf(effective),
  };
}
