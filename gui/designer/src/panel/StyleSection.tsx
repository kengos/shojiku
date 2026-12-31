// The decoration tab. A TABLE is routed to `TableDecorationSections` (its bands,
// grid and rules); a type whose keys are drawn from the key catalog to
// `StyleSections`; a container and a character grid to `ItemDecorationSections` —
// the text, the overflow, fill and border, opacity and the named styles, each a
// collapsible section offered only where the engine honours it. The tab's heading and its `?`
// on the cascade sit above the last two.

import { useI18n } from '../i18n/context';
import { ItemDecorationSections } from './ItemDecorationSections';
import type { ItemPanelProps } from './itemPanelProps';
import { HelpfulHeading } from './panelHelpers';
import { StyleSections } from './StyleSections';
import { TableDecorationSections } from './TableDecorationSections';

/** The types whose style keys are drawn from the key catalog, one row per key. */
const ROW_TYPES: ReadonlySet<string> = new Set([
  'text',
  'page_number',
  'list',
  'rect',
  'image',
  'qr_code',
  'ellipse',
  'checkbox',
  'line',
]);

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
      {ROW_TYPES.has(props.view.type) ? (
        <StyleSections {...props} />
      ) : (
        <ItemDecorationSections {...props} />
      )}
    </section>
  );
}
