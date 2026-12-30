// The cascade a test asks about: the one of a style in a document, and one with
// nothing in it.

import type { ReadFn } from '@shojiku/designer-core';
import { type StylePart, styleTarget } from '../panel/schema/styleTarget';
import { type CascadeContext, type CascadeOptions, cascadeFor } from '../toolbar/cascade';

/** The context of the style the node at `path` holds, or of its `part`. */
export function cascadeAt(
  read: ReadFn,
  path: string,
  options?: CascadeOptions,
  part?: StylePart,
): CascadeContext {
  return cascadeFor(read, styleTarget(read, path, part), options);
}

/** A text with no style in a document with none. */
export const EMPTY_CASCADE: CascadeContext = {
  surface: { kind: 'itemStyle', type: 'text' },
  own: { style: undefined, styleNames: undefined },
  layers: { outer: [], defaults: [] },
  registry: {},
  floor: {},
  capabilities: undefined,
};
