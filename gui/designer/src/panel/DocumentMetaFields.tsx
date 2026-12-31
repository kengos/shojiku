// The document-metadata section of the document-settings view: the template's
// own name and version, then what the PDF says the document IS (`document:` →
// the PDF's document properties + its XMP packet), as opposed to what it draws.
//
// The keys of one value are rows of the key catalog (`KeyRows`), and the two lists
// have an editor made for them. The order is deliberate:
//
//   * the template's own `name:` and `version:` lead the section. They sit at
//     the ROOT, not under `document:`, but the name IS the PDF title whenever
//     Title is left empty — so it belongs above that field. Every engine accepts
//     both keys, so they have a row even where the engine lacks
//     `template.document.metadata`; of the `document:` half only what the file
//     sets is then shown, to be removed.
//   * the `document:` half says plainly that its values do not appear on the
//     page and are absent from PNG previews, because the preview beside it will
//     not move when they change. That is untrue of the version (no engine reads
//     it), so the sentence heads this half and not the section.

import type { Op } from '@shojiku/designer-core';
import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { LOCALES } from '../i18n/locales';
import {
  META_LIST_KEYS,
  type MetaListKey,
  metaListOp,
  readDocumentMetaView,
  removeEntry,
  replaceEntry,
} from './documentMetaModel';
import { mostItems } from './engineBounds';
import { takesObject } from './engineSupport';
import { applyPanelOp } from './model';
import { rootMapTarget, TEMPLATE } from './rootTargets';
import { StringListField } from './StringListField';
import { KeyRows } from './schema/KeyRows';
import { isWritable } from './schema/keyRowList';
import { firstControl } from './schema/rowFocus';

/** What the language suggests: the engine drops a tag it cannot read, so a word
 * typed in its place would leave the PDF without one. */
const REFS = { language: LOCALES.map((locale) => locale.tag) };

export interface DocumentMetaFieldsProps {
  readonly controller: EditorController;
  /** The engine's `capabilities()`; without it every key is offered. */
  readonly capabilities?: readonly string[];
}

export function DocumentMetaFields({ controller, capabilities }: DocumentMetaFieldsProps) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const rows = {
    controller,
    capabilities,
    // Asked after a click on a row, so the form is mounted.
    fallbackFocus: () => firstControl(root.current as HTMLElement),
  };
  const template = { ...rows, target: TEMPLATE };
  const target = rootMapTarget('document', 'DocumentMeta');
  const info = { ...rows, target, refs: REFS };
  const taken = takesObject(target, capabilities) && isWritable(controller.read, target);

  return (
    <div ref={root}>
      <KeyRows {...template} section="identity" />
      <KeyRows
        {...template}
        titleKeys={{ plain: 'panel.schema.more.template', set: 'panel.schema.moreSet.template' }}
      />
      {taken ? <p className="mt-2 mb-3 text-sm text-muted">{t('docMeta.intro')}</p> : null}
      <KeyRows {...info} section="about" />
      {taken ? <MetaLists controller={controller} /> : null}
      <KeyRows {...info} section="language" />
      <KeyRows {...info} />
    </div>
  );
}

/** The keywords and the authors. */
function MetaLists({ controller }: { readonly controller: EditorController }) {
  const { t } = useI18n();
  const view = readDocumentMetaView(controller.read('document'));
  const dispatch = (op: Op) => applyPanelOp(controller, op);
  const list = (key: MetaListKey) => (key === 'keywords' ? view.keywords : view.authors);

  return (
    <div className="mt-2">
      {META_LIST_KEYS.map((key) => (
        <StringListField
          key={key}
          label={t(`docMeta.${key}`)}
          entries={list(key)}
          removeLabel={t('docMeta.remove')}
          addPlaceholder={t('docMeta.addEntry')}
          max={mostItems('DocumentMeta', key)}
          onCommit={(index, value) =>
            dispatch(metaListOp(key, replaceEntry(list(key), index, value)))
          }
          onRemove={(index) => dispatch(metaListOp(key, removeEntry(list(key), index)))}
        />
      ))}
    </div>
  );
}
