// The rows of the style of one part of a table that is no item: its header row, its body
// rows, a conditional rule, a column, a header group. Which keys it takes, whether this
// engine does, and what a key that is not set follows are answered for the place
// (`schema/styleRows.ts`); this only writes the edits where the style is.

import { useI18n } from '../i18n/context';
import { StylePlaceRows } from './StylePlaceRows';
import type { FallbackFocus } from './schema/rowFocus';
import { type StyleRowsPlace, type StyleRowsProps, styleEdit, styleRows } from './schema/styleRows';

/** `context.path` names the node that holds the style: the table for a style it holds
 * beside its own (`part`), else the node itself. */
export function TablePartFields({
  context,
  part,
  fallbackFocus,
}: {
  readonly context: StyleRowsProps;
  readonly part?: StyleRowsPlace['part'];
  /** What takes the focus when the last row goes, and the part's rows with it. */
  readonly fallbackFocus?: FallbackFocus;
}) {
  const { t } = useI18n();
  const place = styleRows(t, context, { part });
  return (
    <StylePlaceRows
      place={place}
      onEdit={styleEdit(context, place)}
      fallbackFocus={fallbackFocus}
    />
  );
}
