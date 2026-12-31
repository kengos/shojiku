// The boxes of a document as the rows and the fields of their keys address them
// (`KeyTarget`): the `box` of an item, or of a frame that is drawn for each entry of
// the data, and the region the body flows in.

import { itemKeyFacts, keyNeeds, type Op, type ReadFn, surfaceShape } from '@shojiku/designer-core';
import { readRecord } from '../wire/record';
import { supports } from './engineSupport';
import { keyEditOp } from './schema/keyEdit';
import type { KeyTarget } from './schema/keyTarget';

export type BoxTarget = Extract<KeyTarget, { readonly path: string }>;

/** A box as far as the capabilities go, wherever it is. */
type AskedBox = Pick<BoxTarget, 'surface' | 'needs'>;

/** The keys the `box` of an item can hold. */
export const ITEM_BOX: AskedBox['surface'] = { kind: 'shape', shape: 'OptBox' };

/** The `box` of the item of `type` at `path`, with the capabilities the engine must
 * have to take one on that type; the first edit makes the map. */
export function boxTarget(path: string, type: string): BoxTarget {
  return {
    surface: ITEM_BOX,
    path,
    base: ['box'],
    needs: itemKeyFacts(type, 'box')?.needs,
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

/** The op that removes `keys` from a box. Whether the emptied box goes too is
 * designer-core's to say (`removeKey`). */
export function removeBoxKeyOp(box: BoxTarget, ...keys: readonly string[]): Op {
  return keyEditOp(box, { keys, value: undefined });
}

/** Whether the engine takes the box on its item at all: a table came to have one
 * later than the other items. */
export function takesBox(box: AskedBox, capabilities: readonly string[] | undefined): boolean {
  return supports(capabilities, box.needs ?? []);
}

/** Whether the engine takes `key` in the box. */
export function takesBoxKey(
  box: AskedBox,
  key: string,
  capabilities: readonly string[] | undefined,
): boolean {
  return (
    takesBox(box, capabilities) && supports(capabilities, keyNeeds(surfaceShape(box.surface), key))
  );
}
