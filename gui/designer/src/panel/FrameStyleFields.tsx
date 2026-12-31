// The style of a frame — a cell of a grid, a card, a table column's cell — in the
// frame's one form, which has no tabs: a row for each style key the engine takes
// there (`styleRows`), the common ones at once, then the picture of the border,
// and the others in 「その他の設定」 under the headings of their sections. The keys
// the picture edits have no row of their own.

import { useRef } from 'react';
import { useI18n } from '../i18n/context';
import { borderEditorKeys } from './borderTypes';
import { ItemBorder } from './ItemBorder';
import type { ItemPanelProps } from './itemPanelProps';
import { applyPanelOp } from './model';
import { type FieldEdit, fieldEditOp } from './schema/fieldEdit';
import { firstControl } from './schema/rowFocus';
import { SchemaDisclosure } from './schema/SchemaDisclosure';
import { SchemaFields } from './schema/SchemaFields';
import { styleRows } from './schema/styleRows';
import { usualFirst } from './schema/styleSections';
import { opacityHelpAt } from './styleSurfaces';

export function FrameStyleFields(
  props: Pick<
    ItemPanelProps,
    'controller' | 'path' | 'capabilities' | 'floor' | 'fontFamilies' | 'onNavigateDefaults'
  >,
) {
  const { t } = useI18n();
  const { controller, path, capabilities } = props;
  const root = useRef<HTMLDivElement>(null);
  const underUsual = useRef<HTMLDivElement>(null);
  const picture = borderEditorKeys(capabilities);
  const { surface, fields, values, context } = styleRows(t, props, { special: picture });
  const { usual, others } = usualFirst(fields);
  const rows = {
    values,
    // No section here has a `?` of its own, so the row says what the opacity of
    // a frame fades.
    context: {
      ...context,
      help: (key: string) =>
        key === 'opacity'
          ? {
              title: t('panel.section.helpLabel', { title: t('panel.field.opacity') }),
              body: t(opacityHelpAt(surface)),
            }
          : context.help?.(key),
    },
    onEdit: (edit: FieldEdit) => applyPanelOp(controller, fieldEditOp(path, ['style'], edit)),
  };
  // The elements are asked for after a click on a row, so they are mounted.
  const first = () => firstControl(root.current as HTMLDivElement);
  return (
    <div ref={root}>
      <SchemaFields
        {...rows}
        fields={usual}
        fallbackFocus={() => firstControl(underUsual.current as HTMLDivElement) ?? first()}
      />
      <div ref={underUsual} className="mt-1">
        {picture.length > 0 ? (
          <ItemBorder controller={controller} path={path} capabilities={capabilities} />
        ) : null}
        <SchemaDisclosure {...rows} fields={others} fallbackFocus={first} />
      </div>
    </div>
  );
}
