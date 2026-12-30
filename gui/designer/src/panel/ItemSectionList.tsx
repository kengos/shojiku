// The collapsible sections of an item's decoration tab, drawn from their data in
// the order given. Which sections an item gets is its caller's.

import type { ItemSection } from './itemTextSections';
import { PanelSection } from './PanelSection';
import { openingSection } from './styleSurfaces';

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
