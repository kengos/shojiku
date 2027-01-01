// The panel for a selected sub-template FRAME — a grid's cell, a card, a table
// column's cell (`frameModel`). Each is a container with no `type:`, drawn once
// per data element, so the form says first that an edit reaches every one of
// them, then offers its name (`id:`, through the same `ItemIdField` every item
// has), for a repeat cell or a card its size and child arrangement
// (`FrameLayoutSection` — a frame is a container), its inner padding, and its
// style (`FrameStyleFields`). The fields are the ordinary path-generic ones
// pointed at the frame's path, so a frame edits exactly as any boxed item does. A
// way back out to the owner sits at the foot, because the tree places the frame
// between the owner and its fields.

import { useRef } from 'react';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import { BTN_SM, PANEL, SECTION_TITLE } from '../ui/chrome';
import { boxTargetAt } from './boxTarget';
import { EdgeFields } from './EdgeFields';
import { FRAME_PADDING_RULES } from './edgeRules';
import { takesKey } from './engineSupport';
import { FrameLayoutSection } from './FrameLayoutSection';
import { FrameStyleFields } from './FrameStyleFields';
import type { Frame } from './frameModel';
import { ItemIdField } from './ItemIdField';
import { NoEffectValues } from './NoEffectValues';
import { noEffectKeys } from './noEffectValues';

export interface FrameFormProps {
  readonly controller: EditorController;
  readonly path: string;
  readonly frame: Frame;
  readonly capabilities?: readonly string[];
  readonly floor?: Readonly<Record<string, unknown>>;
  readonly onSelectPath?: (path: string) => void;
  /** Open the document settings that own a value of the style. */
  readonly onNavigateDefaults?: (section: DefaultsSection) => void;
  /** The host's font families. */
  readonly fontFamilies: readonly string[];
}

export function FrameForm({
  controller,
  path,
  frame,
  capabilities,
  floor,
  onSelectPath,
  onNavigateDefaults,
  fontFamilies,
}: FrameFormProps) {
  const { t } = useI18n();
  const { kind } = frame;
  const form = useRef<HTMLElement>(null);
  const box = boxTargetAt(controller.read, path);
  return (
    <aside ref={form} className={PANEL} aria-label={t('panel.title')}>
      <h3 className={SECTION_TITLE}>{t(`panel.frame.title.${kind}`)}</h3>
      <p className="mt-0 mb-2 text-sm text-muted">{t(`panel.frame.every.${kind}`)}</p>
      {kind === 'columnCell' ? (
        <p className="mt-0 mb-2 text-sm text-muted">{t('panel.frame.columnNote')}</p>
      ) : null}
      <ItemIdField key={path} controller={controller} path={path} />
      {kind === 'columnCell' ? null : (
        <FrameLayoutSection
          controller={controller}
          path={path}
          kind={kind}
          capabilities={capabilities}
        />
      )}
      {takesKey(box, 'padding', capabilities) ? (
        <EdgeFields
          controller={controller}
          box={box}
          edgeKey="padding"
          rules={FRAME_PADDING_RULES}
        />
      ) : (
        <NoEffectValues
          controller={controller}
          values={noEffectKeys(t, controller.read, box, ['padding'])}
          fallbackFocus={() => form.current?.querySelector('input')}
        />
      )}
      <FrameStyleFields
        controller={controller}
        path={path}
        capabilities={capabilities}
        floor={floor}
        fontFamilies={fontFamilies}
        onNavigateDefaults={onNavigateDefaults}
      />
      {onSelectPath === undefined ? null : (
        <button type="button" className={BTN_SM} onClick={() => onSelectPath(frame.ownerPath)}>
          {t(`panel.frame.selectOwner.${kind}`)}
        </button>
      )}
    </aside>
  );
}
