// The op one edit of a row makes of the object its key is of. Removing the last key
// of an object also removes the object, but for one the document does not parse
// without: that one stays, empty.

import type { Op } from '@shojiku/designer-core';
import { type FieldEdit, fieldEditOp } from './fieldEdit';
import type { KeyTarget } from './keyTarget';

/** Where an object is, and whether the document needs it: a `KeyTarget` as far as an
 * edit of one asks. */
type EditedObject = Pick<KeyTarget, 'path' | 'base' | 'required'>;

export function keyEditOp({ path, base, required }: EditedObject, edit: FieldEdit): Op {
  // A removal takes the emptied maps its keys name, never the one its path names.
  return required && edit.value === undefined
    ? fieldEditOp([path, ...base].join('.'), [], edit)
    : fieldEditOp(path, base, edit);
}
