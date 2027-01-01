// Which fields of an object the engine can read, for a section that lists fields
// without a row for what the document sets of the others.

import type { CatalogField } from '@shojiku/designer-core';
import { supports } from '../engineSupport';

/** The fields the engine can read: a field that needs a capability the host does
 * not report is dropped; `undefined` capabilities (an ungated host) keep all. */
export function capableFields(
  fields: readonly CatalogField[],
  capabilities: readonly string[] | undefined,
): readonly CatalogField[] {
  return fields.filter((field) => supports(capabilities, field.needs));
}
