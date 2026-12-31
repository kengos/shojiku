// The decoration tab. A TABLE is routed to `TableDecorationSections` (its bands,
// grid and rules), a character grid to `ItemDecorationSections` (the text, the
// fill, opacity and the named styles, each a collapsible section offered only
// where the engine honours it), and every other type to `StyleSections`, which
// draws one row per style key from the key catalog. The tab's heading and its `?`
// on the cascade sit above the last two.

import { useI18n } from '../i18n/context';
import { ItemDecorationSections } from './ItemDecorationSections';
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
      {props.view.type === 'char_grid' ? (
        <ItemDecorationSections {...props} />
      ) : (
        <StyleSections {...props} />
      )}
    </section>
  );
}
