// The style of a frame — a cell of a grid, a card, a table column's cell — in the
// frame's one form, which has no tabs: a row for each style key the engine takes
// there (`styleRows`), laid out by `StylePlaceRows`, with the picture of the border.
// The keys the picture edits have no row of their own.

import { useI18n } from '../i18n/context';
import { borderEditorKeys } from './borderTypes';
import { ItemBorder } from './ItemBorder';
import type { ItemPanelProps } from './itemPanelProps';
import { StylePlaceRows } from './StylePlaceRows';
import { styleEdit, styleRows } from './schema/styleRows';

export function FrameStyleFields(
  props: Pick<
    ItemPanelProps,
    'controller' | 'path' | 'capabilities' | 'floor' | 'fontFamilies' | 'onNavigateDefaults'
  >,
) {
  const { t } = useI18n();
  const { controller, path, capabilities } = props;
  const picture = borderEditorKeys(capabilities);
  const place = styleRows(t, props, { special: picture });
  return (
    <StylePlaceRows
      place={place}
      picture={
        picture.length > 0 ? (
          <ItemBorder controller={controller} path={path} capabilities={capabilities} />
        ) : undefined
      }
      onEdit={styleEdit(props, place)}
    />
  );
}
