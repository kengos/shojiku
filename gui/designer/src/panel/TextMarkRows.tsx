// The style of the circle around a text as rows, one for each key the engine takes
// there. The circle has a few keys, so they are one list in the order the
// decoration tab has them, without its sections.
//
// The edits name `<item>.mark` as their node, not the item: removing the last key
// under a node also removes the maps on the way to it, and an empty `mark: {}` is
// a circle that is drawn.

import { useI18n } from '../i18n/context';
import type { ItemPanelProps } from './itemPanelProps';
import { applyPanelOp } from './model';
import { fieldEditOp } from './schema/fieldEdit';
import { SchemaFields } from './schema/SchemaFields';
import { styleRows } from './schema/styleRows';
import { sectionsOf } from './schema/styleSections';

export function TextMarkRows({
  props,
  markPath,
  fallbackFocus,
}: {
  readonly props: ItemPanelProps;
  readonly markPath: string;
  /** What takes the focus when the last row goes away with its value. */
  readonly fallbackFocus: () => HTMLElement | null;
}) {
  const { t } = useI18n();
  const { fields, values, context } = styleRows(t, props, { part: 'mark' });
  const { sections, rest } = sectionsOf(fields);
  return (
    <SchemaFields
      fields={[...sections.flatMap((section) => section.fields), ...rest]}
      values={values}
      context={context}
      onEdit={(edit) => applyPanelOp(props.controller, fieldEditOp(markPath, ['style'], edit))}
      fallbackFocus={fallbackFocus}
    />
  );
}
