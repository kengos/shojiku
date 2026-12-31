// The collapsible sections of an item's decoration tab, drawn from their data in
// the order given. Which sections an item gets is its caller's.

import type { ReactNode } from 'react';
import { PanelSection } from './PanelSection';
import type { SectionId } from './sectionOpenState';
import { openingSection } from './styleSurfaces';

/** One collapsible section of an item's decoration tab, as data. */
export interface ItemSection {
  readonly id: SectionId;
  readonly title: string;
  readonly summary: string;
  readonly help?: string;
  readonly body: ReactNode;
}

export function ItemSectionList({
  type,
  sections,
}: {
  /** The item's type, which decides the section that starts open. */
  readonly type: string;
  readonly sections: readonly ItemSection[];
}) {
  const opening = openingSection(type, sections);
  return (
    <>
      {sections.map((section) => (
        <PanelSection
          key={section.id}
          id={section.id}
          title={section.title}
          summary={section.summary}
          help={section.help}
          defaultOpen={section.id === opening}
        >
          {section.body}
        </PanelSection>
      ))}
    </>
  );
}
