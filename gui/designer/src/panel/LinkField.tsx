// The ITEM's own hyperlink on the CONTENT tab (`link: { url }` on a `text` or
// an `image`). The control itself is `panel/LinkUrlField`, shared with the
// per-fragment field in `panel/SpansSection`; what lives here is this surface's
// two gates and its wiring.
//
// It carries BOTH gates, like `CharGridMarkupField`: the TYPE test, because
// only the types the key catalog lists `link` on take it at the item level, and
// the CAPABILITY test, because an older engine rejects `link:` at parse.
//
// A link is a PDF `/URI` annotation, so `render-png` paints none: the PREVIEW
// still shows nothing. What the canvas shows is the box index's `linked` flag,
// as a badge beside the item's ink (`canvas/linkBadge.ts`) — which says an item
// HAS a link, never where it goes. This field is still the only place the URL
// itself exists.

import { itemKeyFacts } from '@shojiku/designer-core';
import { useI18n } from '../i18n/context';
import { linkSurfaceNames } from '../text/declModel';
import { readRecord } from '../wire/record';
import { hasCapability, type ItemPanelProps } from './itemPanelProps';
import { LinkUrlField } from './LinkUrlField';
import { LINK_CAPABILITY, readLinkUrl } from './linkModel';
import { linkCommitOps } from './linkOps';
import { chipsFor, FieldHelp } from './panelHelpers';
import { useReseedKey } from './useReseedKey';

/** One item is selected at a time, so a constant ties the label to its input
 * (the `TEXT_HINT_ID` precedent in `ContentSection`). The FRAGMENT field's id is
 * derived per row instead — several fragments share one panel. */
const URL_INPUT_ID = 'sj-link-url';

export function LinkField(props: ItemPanelProps) {
  const { t } = useI18n();
  const { controller, path, view, capabilities } = props;
  const currentUrl = readLinkUrl(controller.read, path);
  const seed = useReseedKey(currentUrl);
  const chips = chipsFor(props);
  if (
    itemKeyFacts(view.type, 'link') === undefined ||
    !hasCapability(capabilities, LINK_CAPABILITY)
  ) {
    return null;
  }
  return (
    <LinkUrlField
      id={URL_INPUT_ID}
      label={t('panel.link.label')}
      insertLabel={t('panel.link.insert')}
      currentUrl={currentUrl}
      chips={chips}
      // NOT `chips.otherNames`: that set is built for the TEXT surface, so it
      // holds this item's own `link.url` and omits its `text:`. Minting from it
      // would reserve the URL being edited and leave the item's static text
      // free to be redirected — the exact defect one declaration map per item
      // makes possible.
      otherNames={[...linkSurfaceNames(readRecord(controller.read, path))]}
      commit={(typed, pending) => {
        const ops = linkCommitOps({
          read: controller.read,
          path,
          currentUrl,
          next: typed,
          pending,
        });
        // NOT unconditional: `applyAll([])` reports ok and BUMPS THE REVISION,
        // so dispatching the empty batch an unchanged blur produces would mint
        // a document revision — and a dirty flag — for a tab-through that
        // authored nothing.
        if (ops.length > 0) {
          controller.applyAll(ops);
        }
      }}
      help={<FieldHelp topic="link" />}
      seed={seed}
    />
  );
}
