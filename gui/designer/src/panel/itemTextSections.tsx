// The TEXT half of a character grid's decoration tab: the 「Text」 section
// (typography and colour) and, after it, the vertical-writing section
// (`TypesettingSection`). Split from `ItemDecorationSections`, which lists every
// section in order; this file answers only what these two hold and say while
// closed.

import type { ReactNode } from 'react';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { ItemTextFields } from './ItemTextFields';
import type { ItemPanelProps } from './itemPanelProps';
import { itemTextSummary } from './itemSectionSummaries';
import type { SectionId } from './sectionOpenState';
import { typesettingParts } from './TypesettingSection';
import type { SummaryI18n } from './tableContentSummaries';
import { readBand } from './tableStyleModel';

/** One collapsible section of an item's decoration tab, as data. */
export interface ItemSection {
  readonly id: SectionId;
  readonly title: string;
  readonly summary: string;
  readonly help?: string;
  readonly body: ReactNode;
}

/** The grid's text sections, in tab order. */
export function textSections(
  props: ItemPanelProps,
  ctx: CascadeContext,
  i18n: SummaryI18n,
): ItemSection[] {
  const { t } = i18n;
  const own = (key: string) => effectiveValueIn(ctx, key).own;
  const sections: ItemSection[] = [
    {
      id: 'item.text',
      title: t('panel.itemSection.text.title'),
      summary: itemTextSummary(
        i18n,
        readBand(props.controller.read(props.path)),
        own('letterSpacing'),
        own('textDecoration'),
      ),
      help: t('panel.itemSection.text.charGridHelp'),
      body: <ItemTextFields props={props} ctx={ctx} />,
    },
  ];
  const typesetting = typesettingParts(props, i18n);
  if (typesetting !== null) {
    sections.push({
      id: 'item.typesetting',
      title: t('panel.itemSection.typesetting.title'),
      ...typesetting,
    });
  }
  return sections;
}
