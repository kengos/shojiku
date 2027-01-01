// 「縞の行のその他の設定」: what the banded rows take beside their colour, under the switch
// and the swatch of 「縞模様（行）」 that are of the colour. Most documents set no more than
// that, so the others wait behind a disclosure, which counts them.

import { useI18n } from '../i18n/context';
import type { FallbackFocus } from './schema/rowFocus';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import type { StyleRowsProps } from './schema/styleRows';
import { withPlaceHelp } from './schema/styleWords';
import { partEdit } from './TablePartFields';
import { stripeRows } from './tableKeyRows';

const TITLES = { plain: 'panel.schema.more.stripe', set: 'panel.schema.moreSet.stripe' };

export function StripeFields({
  context,
  fallbackFocus,
}: {
  readonly context: StyleRowsProps;
  /** Where the focus goes when the last of the rows is taken away, and the disclosure
   * with it. */
  readonly fallbackFocus?: FallbackFocus;
}) {
  const { t } = useI18n();
  const place = stripeRows(t, context);
  return (
    <SchemaDisclosure
      titleKeys={TITLES}
      fields={place.fields}
      values={place.values}
      context={withPlaceHelp(t, place)}
      onEdit={partEdit(context, place)}
      fallbackFocus={fallbackFocus}
    />
  );
}
