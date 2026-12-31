// The op one edit of a row makes of the object its key is of. Whether an object goes
// with its last key is designer-core's to say (`removeKey`).

import type { Op } from '@shojiku/designer-core';
import { type FieldEdit, fieldEditOp } from './fieldEdit';
import type { KeyTarget } from './keyTarget';

/** Where an object is: a `KeyTarget` as far as an edit of one asks. */
type EditedObject = Pick<KeyTarget, 'path' | 'base'>;

export function keyEditOp({ path, base }: EditedObject, edit: FieldEdit): Op {
  return fieldEditOp(path, base, edit);
}
