// The 「manuscript paper」 section: the `grid.*` geometry of a `char_grid` item and
// its ruling, with the rows of the key catalog (`schema/KeyRows`) under each: the
// writing direction, and the ruby size with the line-break rules.
//
// It renders inside the PLACEMENT tab, under the box fields, because that is
// where an author goes to change how big the thing is — and, for a char_grid,
// `box.w` is not the control that does it. `writingMode` sits here rather than
// with the content because it decides which axis `charsPerLine` runs along: it
// is geometry, not a content mode.

import type { Op } from '@shojiku/designer-core';
import { useRef } from 'react';
import { isRelativeLength } from '../canvas/lengths';
import { useI18n } from '../i18n/context';
import { SECTION_TITLE } from '../ui/chrome';
import { CharGridInkFields } from './CharGridInkFields';
import {
  type CharGridView,
  countOp,
  countStepOp,
  GRID_COUNT_KEYS,
  GRID_LENGTH_KEYS,
  gridLengthOp,
  gridLengthStepOp,
} from './charGrid';
import type { CharGridInkView } from './charGridInk';
import { shapeDefault } from './engineDefaults';
import type { ItemPanelProps } from './itemPanelProps';
import { applyPanelOp } from './model';
import { StepperField } from './StepperField';
import { KeyRows } from './schema/KeyRows';
import { firstControl } from './schema/rowFocus';

/** Fallback increment for the grid lengths when the canvas grid is off. */
const FALLBACK_STEP_PT = 1;

export function CharGridSection({
  view,
  ink,
  controller,
  path,
  gridStep,
  capabilities,
}: {
  readonly view: CharGridView;
  readonly ink: CharGridInkView;
  readonly controller: ItemPanelProps['controller'];
  readonly path: string;
  readonly gridStep: number;
  readonly capabilities: ItemPanelProps['capabilities'];
}) {
  const { t } = useI18n();
  const block = useRef<HTMLElement>(null);
  const step = gridStep > 0 ? gridStep : FALLBACK_STEP_PT;
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  const rows = (section: 'grid' | 'ink') => (
    <KeyRows
      target={{ surface: { kind: 'item', type: 'char_grid' }, path, base: [] }}
      section={section}
      controller={controller}
      capabilities={capabilities}
      // Asked after a click on a row, so the section is mounted.
      fallbackFocus={() => firstControl(block.current as HTMLElement)}
    />
  );
  return (
    <section ref={block} className="mt-3">
      <h3 className={SECTION_TITLE}>{t('panel.section.charGrid')}</h3>
      <div className="grid grid-cols-2 gap-2">
        {GRID_COUNT_KEYS.map((key) => (
          <StepperField
            key={key}
            label={t(`panel.charGrid.${key}`)}
            value={view[key]}
            canStep={(dir) => countStepOp(path, key, view[key], dir) !== null}
            onCommit={(raw) => dispatch(countOp(path, key, raw))}
            // Always one whole cell, never the canvas grid step (a 6pt grid
            // would step the cell count by six).
            onStep={(dir) => dispatch(countStepOp(path, key, view[key], dir))}
          />
        ))}
        {GRID_LENGTH_KEYS.map((key) => (
          <StepperField
            key={key}
            label={t(`panel.charGrid.${key}`)}
            value={view[key]}
            // A button is enabled exactly when its click writes something. A
            // legal `5%` or `0.4em` cannot be stepped by points, and neither
            // can an end of the range be passed.
            canStep={(dir) => gridLengthStepOp(path, key, view[key], dir, step) !== null}
            stepHint={isRelativeLength(view[key]) ? t('stepper.relativeUnit') : undefined}
            unit="pt"
            unitHint={t('stepper.unitHint')}
            // Both OPTIONAL keys state what their unset value means, the way
            // the placement tab's coordinates do: an unset cell side is
            // DERIVED (from the item's own width), an unset gap is a number the
            // engine states. The COUNTS above get no placeholder on purpose —
            // they are required keys, so an empty one is a broken document
            // rather than a meaningful default. Found by looking at the running
            // panel; jsdom shows an empty input either way.
            placeholder={
              key === 'cellSize'
                ? t('panel.charGrid.cellSizeAuto')
                : shapeDefault('CharGridSpec', key)
            }
            onCommit={(raw) => dispatch(gridLengthOp(path, key, raw))}
            onStep={(dir) => dispatch(gridLengthStepOp(path, key, view[key], dir, step))}
          />
        ))}
      </div>
      <div className="mt-3">{rows('grid')}</div>
      <CharGridInkFields ink={ink} dispatch={dispatch} path={path} />
      {rows('ink')}
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{t('panel.charGrid.hint')}</p>
    </section>
  );
}
