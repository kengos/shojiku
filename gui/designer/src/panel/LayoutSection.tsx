// The child-layout shell for a container: the arrangement segment (`ModeSegment`:
// side by side / stacked / grid) every mode shows, then the per-mode cluster — for a row or a
// stack the gap stepper, for a grid `GridSection` (count steppers, column widths
// and row heights, per-axis spacing, fill order) — the distribution dropdown
// (`JustifySelect`) where the arrangement has leftover space to share, the
// alignment row (`AlignRow`, its words following the cross axis), and for a row or
// a stack the ratio inputs (`RatioRow`), a row adding the split-by-ratio checkbox
// (`BasisCheck`). The add-slot button is for a non-grid container (a grid's
// structure is edited by its steppers). What the engine lacks of the gap, the
// distribution, the alignment and the ratios has no control, and shows its value and
// × while it is set (`UntakenFlow`). The parent-first wrapper that hosts these
// same controls for a child's parent is `ParentContainerCard`.
//
// Chrome vocabulary is the nontech-pm's everyday words (row/stack/grid, alignment) — never
// CSS jargon. Every edit dispatches named ops from the pure models (AI parity); a
// multi-key edit is one batch, so one undo reverts it.

import type { Op } from '@shojiku/designer-core';
import { useRef } from 'react';
import { readLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { BTN_SM } from '../ui/chrome';
import { IconPlus } from '../ui/icons';
import { AlignRow } from './AlignRow';
import { BasisCheck } from './BasisCheck';
import { boxTargetAt } from './boxTarget';
import { shapeDefault } from './engineDefaults';
import { takesKey } from './engineSupport';
import { GridSection } from './GridSection';
import { trackSupport } from './gridTracks';
import { JustifySelect, offersJustify } from './JustifySelect';
import type { ContainerLayout } from './layoutModel';
import { basisOps } from './layoutModeOps';
import {
  addSlotOp,
  alignItemsOp,
  GAP_STEP_PT,
  gapOp,
  gapStepOp,
  justifyContentOp,
  ratioOp,
} from './layoutOps';
import { ModeSegment } from './ModeSegment';
import { applyPanelBatch, applyPanelOp } from './model';
import { RatioRow } from './RatioRow';
import { StepperField } from './StepperField';
import { UntakenFlow } from './UntakenFlow';
import { baselineOffered } from './valueChoices';

export interface LayoutSectionProps {
  readonly controller: EditorController;
  /** The CONTAINER whose child layout these controls edit (the selected
   * container itself, or the selected item's parent in the card). */
  readonly path: string;
  readonly layout: ContainerLayout;
  /** The engine's capability keys; absent = the bundled engine (has them all). */
  readonly capabilities?: readonly string[];
}

export function LayoutSection(props: LayoutSectionProps) {
  const { controller, path, layout, capabilities } = props;
  const { t } = useI18n();
  const section = useRef<HTMLDivElement>(null);
  const box = boxTargetAt(controller.read, path);
  const takes = (key: string) => takesKey(box, key, capabilities);
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  const unsetGap = shapeDefault('OptBox', 'gap');
  const gapBase = layout.gap.trim() === '' ? unsetGap : layout.gap;
  const grid = layout.mode === 'grid';
  // Only the children the engine lays out by flex share a split — a positioned
  // child or a `line` gets no ratio input (a flex key on a line does not parse).
  const splitSlots = grid ? [] : layout.children.filter((child) => child.flexItem);
  return (
    <div ref={section}>
      <ModeSegment {...props} />
      {grid ? (
        <GridSection
          controller={controller}
          path={path}
          layout={layout}
          support={trackSupport(capabilities)}
        />
      ) : takes('gap') ? (
        <StepperField
          label={t('panel.layout.gap')}
          value={layout.gap}
          placeholder={unsetGap}
          unit="pt"
          unitHint={t('stepper.unitHint')}
          canStep={readLength(gapBase) !== null}
          onCommit={(value) => dispatch(gapOp(path, value))}
          onStep={(dir) => dispatch(gapStepOp(path, layout.gap, dir, GAP_STEP_PT))}
        />
      ) : null}
      {takes('justifyContent') && offersJustify(layout) ? (
        <JustifySelect
          layout={layout}
          onPick={(value) => dispatch(justifyContentOp(path, value))}
        />
      ) : null}
      {takes('alignItems') ? (
        <AlignRow
          mode={layout.mode}
          alignItems={layout.alignItems}
          baseline={baselineOffered(capabilities)}
          onPick={(value) => dispatch(alignItemsOp(path, value))}
        />
      ) : null}
      {takes('flexGrow') && splitSlots.length > 0 ? (
        <RatioRow
          axis={layout.mode === 'row' ? 'row' : 'column'}
          slots={splitSlots}
          onCommit={(childPath, raw) =>
            dispatch(ratioOp(boxTargetAt(controller.read, childPath), raw))
          }
        />
      ) : null}
      {layout.mode === 'row' && layout.children.length > 0 && takes('flexBasis') ? (
        <BasisCheck
          basis={layout.basis}
          onToggle={(on) => applyPanelBatch(controller, basisOps(controller.read, path, on))}
        />
      ) : null}
      <UntakenFlow
        controller={controller}
        path={path}
        slots={splitSlots}
        capabilities={capabilities}
        // The first field or button but the arrangement, which a key would change. The
        // rows are only there while the section is mounted.
        fallbackFocus={() =>
          (section.current as HTMLDivElement).querySelector<HTMLElement>(
            'input:not([type="radio"]):not(:disabled), button',
          )
        }
      />
      {!grid ? (
        <button
          type="button"
          className={`${BTN_SM} flex items-center gap-1`}
          onClick={() => dispatch(addSlotOp(controller.read, path, t('insert.defaultText')))}
        >
          <IconPlus size={12} />
          {t('panel.layout.addSlot')}
        </button>
      ) : null}
    </div>
  );
}
