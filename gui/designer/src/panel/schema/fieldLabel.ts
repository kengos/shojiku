// The name of a catalog-driven field. Its row's label, its clear button and its
// buttons say the same one.

import type { Translate } from '../styleLabels';

export function fieldLabel(t: Translate, key: string): string {
  return t(`panel.field.${key}`);
}
