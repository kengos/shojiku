// The content tab: it routes each content-bearing item type to its surface and
// owns the text/data pair the rest share (`text`/`qr_code`). The per-type
// surfaces live in `contentImage.tsx` (image) and `contentParts.tsx` (page
// number), the iterable section in `IterableSourceSection.tsx` (a list's
// declarations under it in `ListBindings.tsx`), and a table's
// collapsible sections (columns, rows, pages, empty data, header groups) in
// `TableContentSections.tsx`. Under the pair sit `CharGridMarkupField.tsx`,
// which carries its own gate (the item type and an engine capability), and the
// rows of a QR code (`schema/KeyRows.tsx`).

import type { Op } from '@shojiku/designer-core';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/context';
import { INPUT } from '../ui/chrome';
import { readRecord } from '../wire/record';
import { CardGapField } from './CardGapField';
import { CharGridMarkupField } from './CharGridMarkupField';
import { BoundContent } from './contentBound';
import { ImageContent } from './contentImage';
import { PageNumberContent } from './contentParts';
import { loneExpression, switchContentOps } from './contentSwitch';
import { TextContentField } from './contentText';
import { Field } from './fields';
import { frameOf } from './frameModel';
import { IterableSourceSection } from './IterableSourceSection';
import { type ImageMemory, keepsItemPaths } from './imageSourceOps';
import type { ItemPanelProps } from './itemPanelProps';
import { type ContentMode, MARK_TYPES } from './itemView';
import { ListBindings } from './ListBindings';
import { MarkSection } from './MarkSection';
import { applyPanelOp } from './model';
import { chipsFor, HelpfulHeading, itemBindingTarget } from './panelHelpers';
import { SpansSection } from './SpansSection';
import { KeyRows } from './schema/KeyRows';
import { TableContentSections } from './TableContentSections';

export function ContentSection(props: ItemPanelProps) {
  const { t } = useI18n();
  // The mixed text a switch to data mode had to drop (`{customer.name} 様` is
  // not something any single `data:` can hold), offered back when the reader
  // switches this SAME item straight back. It waits here rather than in the
  // file because the document carries exactly one content key.
  const dropped = useRef<{ path: string; text: string } | null>(null);
  // An image's counterpart: the `src` or the binding a source switch dropped,
  // kept here rather than in `ImageContent` because selecting an item of
  // another type unmounts that component and this one stays.
  const droppedImage = useRef<ImageMemory | null>(null);
  const { controller, path, view, capabilities } = props;
  // The switch the document refused, unless a YAML alias is the cause: that one
  // is said above the page (`hooks/useEditNotice`). The reason holds for this item in this
  // document, so another selection or any edit ends it.
  const [refused, setRefused] = useState<{ path: string; revision: number } | null>(null);
  if (refused !== null && (refused.path !== path || refused.revision !== controller.revision)) {
    setRefused(null);
  }
  // Both memories are keyed by PATH, so an edit that can move an item (or an
  // undo/redo, which may undo a move) ends them: otherwise a reorder would
  // offer one item's dropped content to whatever now sits at its old path.
  const { subscribe } = controller;
  useEffect(
    () =>
      subscribe((change) => {
        if (!keepsItemPaths(change)) {
          dropped.current = null;
          droppedImage.current = null;
        }
      }),
    [subscribe],
  );
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  const chips = chipsFor(props);
  const bindingOptions = chips.options;

  if (view.type === 'table') {
    return <TableContentSections {...props} />;
  }
  if (view.type === 'repeat_flow' || view.type === 'repeat' || view.type === 'list') {
    // The grid's `cell:` and the cards' `item:` are frames with a form of their
    // own; a `list` has none.
    const framePath = `${path}.${view.type === 'repeat' ? 'cell' : 'item'}`;
    const frame = view.type === 'list' ? null : frameOf(controller.read, framePath);
    const source = (
      <IterableSourceSection
        controller={controller}
        path={path}
        dataKey={view.dataKey}
        dataScope={view.dataScope}
        entryText={view.type === 'list' ? view.text : null}
        groups={props.paletteGroups}
        capabilities={capabilities}
        frame={frame === null ? null : { path: framePath, kind: frame.kind }}
        onSelectPath={props.onSelectPath}
        footer={
          view.type === 'repeat_flow' ? <CardGapField controller={controller} path={path} /> : null
        }
      />
    );
    // A list's catalog keys the section does not edit sit under it.
    return view.type === 'list' ? (
      <>
        {source}
        {/* Keyed by path: an open form or confirm belongs to one list. */}
        <ListBindings key={path} {...props} />
      </>
    ) : (
      source
    );
  }
  if (view.type === 'image') {
    return <ImageContent props={props} chips={chips} memory={droppedImage} />;
  }
  if (view.type === 'page_number') {
    return <PageNumberContent {...props} />;
  }
  if (MARK_TYPES.has(view.type)) {
    // A form mark's content is its PRESENCE, not a string: the `{key}` chips,
    // the format picker and the text/data switch have nothing to act on here,
    // so the section is its own rather than a mode of the pair below.
    return <MarkSection props={props} chips={chips} />;
  }
  if (view.type === 'text' && view.hasSpans) {
    // Inline rich text REPLACES the pair below: `spans` wins over `text`/`data`,
    // so the pair would be editing a key the engine ignores. Keyed by path so
    // the selected fragment resets when a different item is selected.
    return <SpansSection key={path} {...props} />;
  }
  // text / qr_code / char_grid: the content-mode pair.
  return (
    <section>
      <HelpfulHeading
        title={t('panel.section.content')}
        topic="content"
        onOpenGlossary={props.onOpenGlossary}
      />
      <Field label={t('panel.contentMode')}>
        <select
          className={INPUT}
          value={view.contentMode}
          onChange={(event) => {
            const target = event.currentTarget.value as ContentMode;
            // Every switch to data decides again, so a text an earlier one
            // kept never comes back after a later one.
            if (target === 'data') {
              const lost = loneExpression(view.text) === null;
              dropped.current = lost ? { path, text: view.text } : null;
            }
            const back = dropped.current?.path === path ? dropped.current.text : '';
            const item = readRecord(controller.read, path);
            const ops = switchContentOps(path, view, target, { item, chips, restore: back });
            const result = controller.applyAll(ops);
            if (!result.ok && result.error.code !== 'aliased') {
              setRefused({ path, revision: controller.revision });
            }
          }}
        >
          <option value="text">{t('panel.contentMode.text')}</option>
          <option value="data">{t('panel.contentMode.data')}</option>
        </select>
      </Field>
      {refused !== null ? (
        <output className="mb-2 block rounded-md bg-error-bg px-2 py-0.5 text-sm text-error-text">
          {t('panel.contentMode.refused')}
        </output>
      ) : null}
      {view.contentMode === 'text' ? (
        <TextContentField props={props} chips={chips} />
      ) : (
        <BoundContent
          props={props}
          chips={chips}
          target={itemBindingTarget(props)}
          label={(field) => field}
          bindingOptions={bindingOptions}
          dispatch={dispatch}
        />
      )}
      {/* char_grid only, and only against an engine that has the grammar. It
          interprets the CONTENT above, so it sits under it rather than with the
          grid geometry on the placement tab. */}
      <CharGridMarkupField {...props} />
      {/* qr_code only: how the content above is encoded. */}
      {view.type === 'qr_code' ? (
        <KeyRows
          target={{ surface: { kind: 'item', type: 'qr_code' }, path, base: [] }}
          section="content"
          controller={controller}
          capabilities={capabilities}
        />
      ) : null}
    </section>
  );
}
