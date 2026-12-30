// Every non-table item's decoration tab, as collapsible sections in the order
// a presentation app's format panel uses: the text and its vertical writing
// and line breaking (`itemTextSections`), what happens when it does not fit,
// fill and border, opacity, and the named styles. A section is
// rendered only when the item's TYPE honours at least one of its controls
// (`styleSurfaces`; `typesettingModel` for the typesetting section) and the engine declares it — an empty section would be a
// heading that opens onto nothing. The first section starts open, except that
// a container opens on its fill (`openingSection`).

import { useI18n } from '../i18n/context';
import { cascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { FillBorderFields, hasFillBorder } from './FillBorderFields';
import { ItemSectionList } from './ItemSectionList';
import type { ItemPanelProps } from './itemPanelProps';
import { enumSummary, fillSectionSummary, opacitySummary } from './itemSectionSummaries';
import { type ItemSection, textSections } from './itemTextSections';
import { OpacityField } from './OpacityField';
import { OverflowField, overflowOffered } from './OverflowFields';
import { styleNamesSection } from './styleNamesSection';
import {
  fillTitleKey,
  opacityDecorationOnly,
  opacityOffered,
  overflowKeyOf,
} from './styleSurfaces';

export function ItemDecorationSections(props: ItemPanelProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { controller, path, view, capabilities } = props;
  const { type } = view;
  const ctx = cascadeContext(controller.read, path, props.floor);
  const own = (key: string) => effectiveValueIn(ctx, key).own;
  const sections: ItemSection[] = [];

  sections.push(...textSections(props, ctx, i18n));
  const overflowKey = overflowKeyOf(type);
  if (overflowKey !== null && overflowOffered(overflowKey, capabilities)) {
    sections.push({
      id: 'item.overflow',
      title: t('panel.itemSection.overflow.title'),
      summary: enumSummary(i18n, overflowKey, own(overflowKey)),
      help: t(`panel.itemSection.overflow.${overflowKey}Help`),
      body: (
        <OverflowField
          styleKey={overflowKey}
          type={type}
          path={path}
          controller={controller}
          ctx={ctx}
          capabilities={capabilities}
          onNavigate={props.onNavigateDefaults}
        />
      ),
    });
  }
  if (hasFillBorder(type, capabilities)) {
    sections.push({
      id: 'item.fill',
      title: t(fillTitleKey(type)),
      summary: fillSectionSummary(i18n, controller.read, path, type, own('backgroundColor')),
      help:
        type === 'char_grid'
          ? t('panel.itemSection.fill.charGridHelp', {
              section: t('panel.section.charGrid'),
              tab: t('panel.tab.box'),
            })
          : undefined,
      body: <FillBorderFields props={props} ctx={ctx} />,
    });
  }
  if (opacityOffered(type, capabilities)) {
    sections.push({
      id: 'item.opacity',
      title: t('panel.field.opacity'),
      summary: opacitySummary(i18n, own('opacity')),
      help: t(
        opacityDecorationOnly(type)
          ? 'panel.itemSection.opacity.decorationHelp'
          : 'panel.itemSection.opacity.help',
      ),
      body: (
        <OpacityField
          type={type}
          path={path}
          controller={controller}
          ctx={ctx}
          onNavigate={props.onNavigateDefaults}
        />
      ),
    });
  }
  sections.push(...styleNamesSection(props, i18n));
  return <ItemSectionList type={type} sections={sections} />;
}
