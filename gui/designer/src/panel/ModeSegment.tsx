// How a container arranges its children: side by side, stacked or in a grid. The
// first control of the child-layout section (`LayoutSection`); what a switch changes
// is `layoutModeOps.ts`.

import { valueNeeds } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { IconLayoutColumn, IconLayoutGrid, IconLayoutRow } from '../ui/icons';
import { Segmented } from '../ui/Segmented';
import { supports } from './engineSupport';
import { trackSupport } from './gridTracks';
import type { ContainerLayout, LayoutMode } from './layoutModel';
import { modeSwitchOps } from './layoutModeOps';
import { applyPanelBatch } from './model';

/** The arrangement segment: each option carries the batch that switches to it,
 * and an option is disabled — with the reason as its tip — when the engine
 * cannot lay it out or the batch was refused. */
export function ModeSegment({
  controller,
  path,
  layout,
  capabilities,
}: {
  readonly controller: EditorController;
  /** The container's path. */
  readonly path: string;
  readonly layout: ContainerLayout;
  readonly capabilities?: readonly string[];
}) {
  const { t } = useI18n();
  const gridSupported = supports(capabilities, valueNeeds('BoxType', 'grid'));
  // A row keeps its look as a grid only through a column-track LIST (`fr`
  // shares and `auto` content widths); an engine without both gets the count.
  const tracks = trackSupport(capabilities);
  const options = { trackList: tracks.fr && tracks.auto };
  const option = (mode: LayoutMode, label: string, icon: ReactNode) => {
    const ops = modeSwitchOps(controller.read, path, mode, options);
    const unsupported = mode === 'grid' && !gridSupported;
    const tip = unsupported
      ? t('panel.layout.mode.gridUnsupported')
      : ops === null
        ? t('panel.layout.mode.refused')
        : undefined;
    return { value: mode, label, icon, tip, disabled: tip !== undefined };
  };
  return (
    <Segmented
      ariaLabel={t('panel.layout.mode')}
      value={layout.mode}
      options={[
        option('row', t('panel.layout.direction.row'), <IconLayoutRow size={15} />),
        option('column', t('panel.layout.direction.column'), <IconLayoutColumn size={15} />),
        option('grid', t('panel.layout.mode.grid'), <IconLayoutGrid size={15} />),
      ]}
      onChange={(value) =>
        applyPanelBatch(
          controller,
          modeSwitchOps(controller.read, path, value as LayoutMode, options),
        )
      }
    />
  );
}
