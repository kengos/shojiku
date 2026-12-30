// What the row of a catalog-driven select reads that stands for the key without a
// value, for every widget that is a select.

import { type Translate, unsetLabel } from '../styleLabels';
import { choiceWord } from './keyWords';
import type { WidgetProps } from './widgetTypes';

/** A select's unset row: 「…（未設定）」 naming the value `unset`, or
 * 「（既定）」 where the surface shows none. */
export function noneLabelOf(
  t: Translate,
  { field, context, unset }: Pick<WidgetProps, 'field' | 'context' | 'unset'>,
): string {
  return context.unset === 'blank'
    ? t('panel.field.formatNone')
    : unsetLabel(t, field.key, unset as string | undefined, (_, key, value) =>
        choiceWord(t, context.shape, key, value),
      );
}
