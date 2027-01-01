// The objects at the root of a template as the rows of their keys address them
// (`KeyTarget`): the template itself, and a map it holds under one of its keys.

import { keyNeeds } from '@shojiku/designer-core';
import type { KeyTarget } from './schema/keyTarget';

/** The template itself: its keys are at the root of the document. */
export const TEMPLATE: KeyTarget = { surface: { kind: 'shape', shape: 'Template' }, base: [] };

/** The map of `shape` under `key` of the template, with the capabilities the engine
 * must have to take one there; the first edit makes the map. */
export function rootMapTarget(key: string, shape: string): KeyTarget {
  return {
    surface: { kind: 'shape', shape },
    base: [key],
    needs: keyNeeds('Template', key),
  };
}
