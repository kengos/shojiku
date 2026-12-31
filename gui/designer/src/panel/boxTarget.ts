// The boxes of a document as the rows and the fields of their keys address them
// (`KeyTarget`): the `box` of an item, or of a frame that is drawn for each entry of
// the data, and the region the body flows in.

import { itemKeyFacts, type Op, type ReadFn } from '@shojiku/designer-core';
import { readRecord } from '../wire/record';
import { keyEditOp } from './schema/keyEdit';
import type { KeyTarget } from './schema/keyTarget';

export type BoxTarget = Extract<KeyTarget, { readonly path: string }>;

/** The `box` of the item of `type` at `path`, with what the engine says about the key
 * on that type; the first edit makes the map. */
export function boxTarget(path: string, type: string): BoxTarget {
  return {
    surface: { kind: 'shape', shape: 'OptBox' },
    path,
    base: ['box'],
    ...itemKeyFacts(type, 'box'),
  };
}

/** The same for the item at `path`, or for a frame there, which has no `type`. */
export function boxTargetAt(read: ReadFn, path: string): BoxTarget {
  return boxTarget(path, String(readRecord(read, path)?.type));
}

/** The region of the body at `path`. */
export function regionTarget(path: string): BoxTarget {
  return { surface: { kind: 'shape', shape: 'BoxSpec' }, path, base: ['box'] };
}

/** The op that removes `keys` from a box. The box goes with its last key, but for one
 * the engine refuses the item without. */
export function removeBoxKeyOp(box: BoxTarget, ...keys: readonly string[]): Op {
  return keyEditOp(box, { keys, value: undefined });
}
