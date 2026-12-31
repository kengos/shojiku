// The property panel router: it reads the selection through the editor
// and dispatches to one of three surfaces — the per-item tabbed editor
// (`ItemPanel`, content/decoration/placement), a table column's form (`ColumnForm`), or, with
// the document as the subject (`readSubject`), a compact card pointing at the
// fullscreen document-settings view (settings moved out of the panel into their own surface).
// It holds no field logic itself; each surface dispatches its own named
// `designer-core` op (AI parity). The panel is a live view — it re-reads
// `controller.read(path)` every render, so an edit → op → re-serialize → re-read
// shows the new value.

import type { Op } from '@shojiku/designer-core';
import { useMemo } from 'react';
import { readSubject } from '../editor/subject';
import type { EditorController } from '../editor/useEditor';
import type { FormatCatalog } from '../engine/types';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import { readDefinitionsView } from '../palette/model';
import { TOUR_ANCHORS } from '../tutorial/anchors';
import { PANEL_FLUSH } from '../ui/chrome';
import { BodyForm } from './BodyForm';
import { BODY_PATH } from './bodyModel';
import { CellPanel } from './CellPanel';
import { columnPathInfo } from './columnsModel';
import { ItemPanel } from './ItemPanel';
import { readItemView } from './itemView';
import { NoSelectionCard } from './NoSelectionCard';
import type { PlacementGeometry } from './placementGeometry';

export interface PropertyPanelProps {
  readonly controller: EditorController;
  readonly path: string | null;
  /** Host-supplied `fontFamily` suggestions (e.g. fonts the host installed). */
  readonly fontFamilies?: readonly string[];
  /** The engine's capability keys — a field whose wire feature the engine lacks
   * is hidden (undefined = show every field). Never version-sniff. */
  readonly capabilities?: readonly string[];
  /** The engine's format catalog — what each pickable spelling actually
   * RENDERS. `null` before the first answer, and permanently on a transport
   * that cannot answer: the picker then lists spellings with no samples. */
  readonly formatCatalog?: FormatCatalog | null;
  /** The engine-default floor for the cascade mirror (unset inherited style →
   * its real engine default). Threaded to the item panel. */
  readonly floor?: Readonly<Record<string, unknown>>;
  /** The EFFECTIVE definitions YAML (engineer schema, or the workshop mode stub). */
  readonly definitions?: string;
  /** The active sample params JSON — the picker's live sample values. */
  readonly params?: string;
  /** The canvas grid step (pt) — the box steppers' increment (0/off → 1pt). */
  readonly gridStep?: number;
  /** The resolved-geometry inputs for the placement tab's auto/fixed modes (inspect
   * boxes + margins + freshness); `null` when no fresh render backs them. */
  readonly geometry?: PlacementGeometry | null;
  /** Open the image import pipeline to REPLACE the `src` of the image at `path`. */
  readonly onReplaceImage?: (path: string, currentSrcLength: number) => void;
  /** Make the bound image at `path` fixed — write the `src` the panel remembers
   * dropping from it (size-gated), or pick a file when there is none. */
  readonly onFixImageSource?: (path: string, remembered: string | null) => void;
  /** workshop mode: open the create-data-field modal from a document-scope
   * data.key picker tail; the picker hands its commit up to bind the item. */
  readonly onCreateField?: (bindKey: (key: string) => void) => void;
  /** Open the horizontal column-editor sheet for a selected table. */
  readonly onOpenColumnSheet?: () => void;
  /** The source under a style field was clicked: the Designer clears the selection and
   * opens the document-settings view at the section that owns the resolved
   * value. */
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
  /** Open the glossary (a HelpHint's "learn more"). */
  readonly onOpenGlossary?: () => void;
  /** Open the fullscreen document-settings view (the no-selection card's CTA). */
  readonly onOpenDocument?: () => void;
  /** Jump the shared selection (the parent-container card's select-parent). */
  readonly onSelectPath?: (path: string) => void;
  /** Highlight a container on canvas (parent-card hover); `null` clears. */
  readonly onHighlight?: (path: string | null) => void;
  /** wrap-in-container — wrap the selected item in a new container (the
   * right-click's keyboard companion); present only for a wrappable selection. */
  readonly onWrap?: (path: string) => void;
  /** Publish the text field's in-progress edit so the canvas can render it
   * before commit (`null` withdraws). See `hooks/useDraftPreview`. */
  readonly onTextDraft?: (ops: readonly Op[] | null) => void;
}

export function PropertyPanel({
  controller,
  path,
  fontFamilies = [],
  capabilities,
  formatCatalog = null,
  floor,
  definitions,
  params = '',
  gridStep = 0,
  geometry = null,
  onReplaceImage,
  onFixImageSource,
  onCreateField,
  onOpenColumnSheet,
  onNavigateDefaults,
  onOpenGlossary,
  onOpenDocument,
  onSelectPath,
  onHighlight,
  onWrap,
  onTextDraft,
}: PropertyPanelProps) {
  const { t } = useI18n();

  const paletteGroups = useMemo(
    () => (definitions === undefined ? null : readDefinitionsView(definitions)),
    [definitions],
  );

  // The document is the subject — nothing selected, or a selection whose node is
  // gone — by the SAME predicate the layer tree marks its root row with, so the
  // two surfaces cannot disagree about what is current.
  const subject = readSubject(controller.read, path);
  if (subject === null) {
    // What the document IS, and the way into the document-settings view (the
    // settings themselves live there now, not in the panel).
    return <NoSelectionCard controller={controller} onOpenDocument={onOpenDocument} />;
  }

  // The body is a section, not an item: its own form, with no name field (a
  // body takes no `id:`) and the flow/placed switch.
  if (subject.path === BODY_PATH) {
    return <BodyForm controller={controller} geometry={geometry} capabilities={capabilities} />;
  }

  // A table column is never an item, whatever its `type:` says: `type: image`
  // (or a spelled-out `type: text`) is the column's KIND, and reading it as an
  // item's would open the image item's panel on a column.
  const view = columnPathInfo(subject.path) === null ? readItemView(subject.node) : null;
  if (view === null) {
    return (
      <CellPanel
        controller={controller}
        path={subject.path}
        groups={paletteGroups}
        params={params}
        capabilities={capabilities}
        formatCatalog={formatCatalog}
        floor={floor}
        onSelectPath={onSelectPath}
        onNavigateDefaults={onNavigateDefaults}
        fontFamilies={fontFamilies}
      />
    );
  }

  return (
    <aside data-tour={TOUR_ANCHORS.panel} className={PANEL_FLUSH} aria-label={t('panel.title')}>
      <ItemPanel
        controller={controller}
        path={subject.path}
        view={view}
        fontFamilies={fontFamilies}
        capabilities={capabilities}
        formatCatalog={formatCatalog}
        floor={floor}
        paletteGroups={paletteGroups}
        params={params}
        gridStep={gridStep}
        geometry={geometry}
        onReplaceImage={onReplaceImage}
        onFixImageSource={onFixImageSource}
        onCreateField={onCreateField}
        onOpenColumnSheet={onOpenColumnSheet}
        onNavigateDefaults={onNavigateDefaults}
        onOpenGlossary={onOpenGlossary}
        onSelectPath={onSelectPath}
        onHighlight={onHighlight}
        onWrap={onWrap}
        onTextDraft={onTextDraft}
      />
    </aside>
  );
}
