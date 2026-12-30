// The content tab's `page_number` surface — its pattern field. `ContentSection`
// beside this file routes to it and owns the text/data pair every other
// content-bearing type shares; an image's surface is `contentImage.tsx`.

import { useI18n } from '../i18n/context';
import type { ItemPanelProps } from './itemPanelProps';
import { HelpfulHeading } from './panelHelpers';
import { KeyRows } from './schema/KeyRows';

/** A `page_number`'s pattern row. The pattern is a free string because its two
 * tokens ARE the vocabulary — the row's `?` names them, and anything else
 * prints through verbatim, which is the documented behavior rather than an
 * error. */
export function PageNumberContent({ controller, path, capabilities }: ItemPanelProps) {
  const { t } = useI18n();
  return (
    <section>
      <HelpfulHeading title={t('panel.section.content')} topic="content" />
      <KeyRows
        target={{ surface: { kind: 'item', type: 'page_number' }, path, base: [] }}
        section="content"
        controller={controller}
        capabilities={capabilities}
      />
    </section>
  );
}
