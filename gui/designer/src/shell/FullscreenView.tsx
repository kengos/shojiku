// The two fullscreen views that replace the editing grid wholesale: the
// document settings page and the data-item editor. Either takes the WHOLE
// editor area — its own section rail replaces the tool pane's navigation, so
// leaving the pane beside it would put two navigation columns on one screen.
//
// Rendered only when one of them is open; `EditorBody` owns that decision and
// the grid it swaps out.

import type { Op } from '@shojiku/designer-core';
import { DataEditorView } from '../data/DataEditorView';
import type { DefsEdits, DefsEffect } from '../data/defsStep';
import type { DefsEditRefusal } from '../data/editorProps';
import { undoHint } from '../data/undoHint';
import type { DocumentEditor } from '../editor/useEditor';
import type { DefinitionsOwnership } from '../hooks/useDefinitionsOwnership';
import { useDefsRestructure } from '../hooks/useDefsRestructure';
import type { DocDerived } from '../hooks/useDocDerived';
import type { DocViews } from '../hooks/useDocViews';
import type { EditNotice } from '../hooks/useEditNotice';
import type { PreviewSession } from '../hooks/usePreviewSession';
import type { SampleData } from '../hooks/useSampleData';
import type { HostConfig } from '../hostConfig';
import { useI18n } from '../i18n/context';
import { DocumentSettingsPage } from '../panel/DocumentSettingsPage';
import { canUndoSample } from '../sample/history';
import { NoticePill } from '../ui/NoticePill';

export interface FullscreenViewProps {
  readonly editor: DocumentEditor<DefsEdits, DefsEffect>;
  readonly views: DocViews;
  readonly defs: DefinitionsOwnership;
  readonly sample: SampleData;
  readonly derived: DocDerived;
  readonly session: PreviewSession;
  readonly host: HostConfig;
  /** The session's template-size cap (`useTemplateCap`). */
  readonly maxBytes: number;
  readonly onParamsChange: (params: string) => void;
  readonly notice: EditNotice;
}

/** The open view under the notice the canvas topbar shows elsewhere: a view
 * covers that bar, and deleting a format or a style is done in here. */
export function FullscreenView(props: FullscreenViewProps) {
  const { t } = useI18n();
  const { editNotice } = props.notice;
  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      {editNotice !== null ? (
        <div className="flex border-b border-border bg-chrome px-3 py-1">
          <NoticePill>{t(editNotice)}</NoticePill>
        </div>
      ) : null}
      <OpenView {...props} />
    </div>
  );
}

function OpenView({
  editor,
  views,
  defs,
  sample,
  derived,
  session,
  host,
  maxBytes,
  onParamsChange,
  notice,
}: FullscreenViewProps) {
  // Locals, not property reads: narrowing follows a local binding, and the
  // grouped bundles must not be read through inside the JSX.
  const { capabilities, defaultFontFamily, engineLocale, fontFamilies, locale, synth } = host;
  const { docViewOpen, docFocus } = views;
  const { effectiveDefinitions } = defs;
  const { t } = useI18n();
  const restructure = useDefsRestructure({
    editor,
    sample,
    defs,
    maxBytes,
    sampleReadOnly: host.sampleDataReadOnly,
    refuseAliased: notice.refuseAliased,
  });
  // An alias is said in the notice above the view: an edit of the definitions
  // is tried on a copy and never sent, so the editor does not report it.
  const editDefinition = (op: Op): DefsEditRefusal | null => {
    const refusal = defs.editDefinition(op);
    if (refusal === 'aliased') {
      notice.refuseAliased();
    }
    return refusal;
  };

  if (docViewOpen) {
    return (
      <DocumentSettingsPage
        controller={editor}
        fontFamilies={fontFamilies}
        capabilities={capabilities}
        defaultFontFamily={defaultFontFamily}
        styleUsage={derived.styleUsage}
        formatUsage={derived.formatUsage}
        formatCatalog={derived.formats.catalog}
        localeFacts={derived.localeFacts}
        probeFormat={derived.formats.probe}
        maxBytes={maxBytes}
        pages={session.pages}
        focus={docFocus ?? undefined}
        onClose={views.closeDocView}
      />
    );
  }
  return (
    <DataEditorView
      definitions={effectiveDefinitions ?? ''}
      params={sample.params}
      templateText={editor.text}
      onDefinitionEdit={editDefinition}
      onParamsChange={onParamsChange}
      sampleDataReadOnly={host.sampleDataReadOnly}
      definitionsProjectScoped={host.definitionsProjectScoped}
      definitionsInferred={sample.stub !== undefined}
      synth={synth}
      locale={locale}
      engineLocale={engineLocale}
      variants={{
        set: sample.sampleSet,
        onSwitch: sample.handleSwitch,
        onCommit: sample.handleVariantCommit,
      }}
      canUndo={canUndoSample(sample.sampleHistory)}
      onUndo={sample.undoSample}
      canUndoDefinition={editor.undoEffect !== undefined}
      onUndoDefinition={restructure.undo}
      undoDefinitionHint={undoHint(editor.undoEffect, t)}
      restructure={restructure}
      initialSelection={views.dataFocus ?? undefined}
      formatCatalog={derived.formats}
      onClose={views.closeDataView}
    />
  );
}
