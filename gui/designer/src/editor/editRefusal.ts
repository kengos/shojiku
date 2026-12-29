// Why the document refused an edit, as the catalog key that says so: one line
// per code an op can fail with, so a new code cannot ship without its message.
// Only an alias has a sentence of its own. The other codes mean that the
// document is not in the shape the edit was planned for, which no control can
// name more closely.
//
// Who reads it: the bar above the page (`hooks/useEditNotice`, an alias only),
// a dialog that keeps what was typed after a refused edit, and a list whose row
// does. A dialog covers that bar, so it says every reason itself. A list sits
// under the bar, so it says only what the bar does not (`refusalKeyUnderBar`).

import type { OpErrorCode } from '@shojiku/designer-core';

export const EDIT_REFUSAL_KEY: Record<OpErrorCode, string> = {
  aliased: 'edit.notice.aliased',
  path_not_found: 'edit.notice.refused',
  not_a_map: 'edit.notice.refused',
  not_a_seq: 'edit.notice.refused',
  key_not_found: 'edit.notice.refused',
  index_out_of_range: 'edit.notice.refused',
  invalid_value: 'edit.notice.refused',
};

/** What a surface under the bar says itself: nothing for an alias, which the
 * bar names, so that one refusal is not said twice. */
export function refusalKeyUnderBar(code: OpErrorCode): string | null {
  return code === 'aliased' ? null : EDIT_REFUSAL_KEY[code];
}
