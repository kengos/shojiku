// What the row of a catalog-driven select reads that stands for the key without a
// value, for every widget that is a select.

import { type Translate, unsetLabel } from '../styleLabels';
import { choiceWord } from './keyWords';
import type { WidgetProps } from './widgetTypes';

/** A select's unset row: 「…（未設定）」 naming the value `unset`, or
 * 「（既定）」 where the surface shows none. Over a value by side it names none:
 * empty while the key is unset, where the row's note names it, else 「未設定」. */
export function noneLabelOf(
  t: Translate,
  {
    field,
    context,
    shown,
    unset,
    bySide,
  }: Pick<WidgetProps, 'field' | 'context' | 'shown' | 'unset' | 'bySide'>,
): string {
  if (bySide) {
    return shown === undefined ? '' : t('defaults.unset');
  }
  return context.unset === 'blank'
    ? t('panel.field.formatNone')
    : unsetLabel(t, field.key, unset as string | undefined, (_, key, value) =>
        choiceWord(t, context.shape, key, value),
      );
}
