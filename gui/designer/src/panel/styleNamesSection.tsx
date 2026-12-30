// The section of the named styles on an item's decoration tab: the last one of
// every type that takes `styleNames`.

import type { ItemPanelProps } from './itemPanelProps';
import type { ItemSection } from './itemTextSections';
import { takesStyleNames } from './itemView';
import { FieldHelp } from './panelHelpers';
import { StyleNamesPicker } from './StyleNamesPicker';
import type { SummaryI18n } from './tableContentSummaries';
import { styleNamesSummary } from './tableDecorationSummaries';

/** The section of the named styles, for a type that takes them. */
export function styleNamesSection(props: ItemPanelProps, i18n: SummaryI18n): ItemSection[] {
  const { controller, path, view } = props;
  if (!takesStyleNames(view.type)) {
    return [];
  }
  return [
    {
      id: 'item.styleNames',
      title: i18n.t('panel.field.styleNames'),
      summary: styleNamesSummary(i18n, view.styleNames),
      body: (
        <StyleNamesPicker
          controller={controller}
          path={path}
          styleNames={view.styleNames}
          help={<FieldHelp topic="styleNames" />}
        />
      ),
    },
  ];
}
