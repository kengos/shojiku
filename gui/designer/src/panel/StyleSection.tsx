// The decoration tab. A TABLE is routed to `TableDecorationSections` (its bands,
// grid and rules), and every other type to `StyleSections`, which draws one row per
// style key from the key catalog, under the tab's heading and its `?` on the
// cascade.

import { useI18n } from '../i18n/context';
import type { ItemPanelProps } from './itemPanelProps';
import { HelpfulHeading } from './panelHelpers';
import { StyleSections } from './StyleSections';
import { TableDecorationSections } from './TableDecorationSections';

export function StyleSection(props: ItemPanelProps) {
  const { t } = useI18n();
  if (props.view.type === 'table') {
    return <TableDecorationSections {...props} />;
  }
  return (
    <section>
      <HelpfulHeading
        title={t('panel.section.style')}
        topic="style"
        onOpenGlossary={props.onOpenGlossary}
      />
      <StyleSections {...props} />
    </section>
  );
}
