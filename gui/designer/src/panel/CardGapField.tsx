// The space between a repeat_flow's cards (its own `gap`, not the card's): one
// stepper on the repeat_flow's content tab, under the data binding — the insert
// scaffold writes 8, and this is where that number becomes editable. The ingress
// is the n-up sheet's gap rule (`relativeGapOp`), since this gap may also be a
// `%` of the flowing region's height. Empty is the engine's default.

import type { Op } from '@shojiku/designer-core';
import { readLength, stepLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import { useI18n } from '../i18n/context';
import { readRecord } from '../wire/record';
import { shapeDefault } from './engineDefaults';
import { display } from './itemView';
import { applyPanelOp } from './model';
import { relativeGapOp } from './repeatGrid';
import { StepperField } from './StepperField';

/** One ▲▼ step of a gap, in pt. */
export const CARD_GAP_STEP_PT = 1;

/** What an unset `gap` puts between two cards. */
function defaultCardGap(): string {
  return shapeDefault('Item.repeat_flow', 'gap');
}

/** A ▲▼ step of a `gap` from its current value, or from `unset` when it is
 * empty; `null` when the value cannot be stepped (a relative or garbage one). */
export function cardGapStepOp(
  path: string,
  current: string,
  dir: 1 | -1,
  unset = defaultCardGap(),
): Op | null {
  const next = stepLength(current.trim() === '' ? unset : current, dir, CARD_GAP_STEP_PT);
  return next === null ? null : relativeGapOp(path, ['gap'], String(next));
}

export function CardGapField({
  controller,
  path,
}: {
  readonly controller: EditorController;
  /** The repeat_flow's path. */
  readonly path: string;
}) {
  const { t } = useI18n();
  const value = display(readRecord(controller.read, path)?.gap);
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  return (
    <StepperField
      label={t('panel.cards.gap')}
      value={value}
      placeholder={defaultCardGap()}
      unit="pt"
      unitHint={t('stepper.unitHint')}
      canStep={readLength(value.trim() === '' ? defaultCardGap() : value) !== null}
      onCommit={(raw) => dispatch(relativeGapOp(path, ['gap'], raw))}
      onStep={(dir) => dispatch(cardGapStepOp(path, value, dir))}
    />
  );
}
