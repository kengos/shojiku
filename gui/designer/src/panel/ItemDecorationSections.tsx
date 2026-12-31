// The decoration tab of a character grid, as collapsible sections in the order a
// presentation app's format panel uses: the text and its vertical writing
// (`itemTextSections`), the fill, opacity, and the named styles. A section is
// rendered only when the grid takes at least one of its controls and the engine
// declares it — an empty section would be a heading that opens onto nothing. The
// fill has no border beside it: the grid's `borderWidth` is its ruling, edited on
// the placement tab.

import { useI18n } from '../i18n/context';
import { cascadeFor } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { ItemSectionList } from './ItemSectionList';
import { hasCapability, type ItemPanelProps } from './itemPanelProps';
import { fillSectionSummary, opacitySummary } from './itemSectionSummaries';
import { type ItemSection, textSections } from './itemTextSections';
import { OpacityField } from './OpacityField';
import { PanelColorField } from './StyleTabFields';
import { styleTarget } from './schema/styleTarget';
import { styleNamesSection } from './styleNamesSection';
import { opacityHelpKey, opacityOffered } from './styleSurfaces';

export function ItemDecorationSections(props: ItemPanelProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { controller, path, view, capabilities } = props;
  const { type } = view;
  const ctx = cascadeFor(controller.read, styleTarget(controller.read, path), props);
  const own = (key: string) => effectiveValueIn(ctx, key).own;
  const sections: ItemSection[] = [];

  sections.push(...textSections(props, ctx, i18n));
  if (hasCapability(capabilities, 'style.backgroundColor')) {
    sections.push({
      id: 'item.fill',
      title: t('panel.itemSection.fill.fillOnly'),
      summary: fillSectionSummary(i18n, controller.read, path, type, own('backgroundColor')),
      help: t('panel.itemSection.fill.charGridHelp', {
        section: t('panel.section.charGrid'),
        tab: t('panel.tab.box'),
      }),
      body: (
        <PanelColorField
          label={t('panel.field.backgroundColor')}
          styleKey="backgroundColor"
          type={type}
          ctx={ctx}
          path={path}
          controller={controller}
          onNavigate={props.onNavigateDefaults}
        />
      ),
    });
  }
  if (opacityOffered(type, capabilities)) {
    sections.push({
      id: 'item.opacity',
      title: t('panel.field.opacity'),
      summary: opacitySummary(i18n, own('opacity')),
      help: t(opacityHelpKey(type)),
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
