// The corner-rounding field. It is the one border control whose value is an
// authored LENGTH rather than a pen state, so it commits through `radiusOps`
// (which preserves the authored unit) and steps only when the current text is
// something a step can safely rewrite.

import type { Op } from '@shojiku/designer-core';
import { HelpHint } from '../help/HelpHint';
import { useI18n } from '../i18n/context';
import { isRadiusSteppable, radiusOps, radiusStepOps } from './borderRadius';
import type { RadiusView } from './borderTypes';
import { StepperField } from './StepperField';

export interface BorderRadiusFieldProps {
  readonly radius: RadiusView;
  readonly path: string;
  readonly dispatch: (ops: Op[]) => void;
}

export function BorderRadiusField({ radius, path, dispatch }: BorderRadiusFieldProps) {
  const { t } = useI18n();
  return (
    // The explanation is behind the `?`, not beside the input. As a paragraph it
    // was four wrapped lines against a `w-32` field, which left the sentence's
    // tail — the list of units this key accepts — orphaned under the control and
    // the control itself crammed into a third of the row. The field now takes
    // the full width its `pt` badge and its `10.5` / `50%` values want, and the
    // sentence is carried verbatim by the same affordance `BorderDiagram` uses
    // one section above — the BODY is the same `border.radiusHint` string, so
    // the wording is unchanged; only the popover's own title is new.
    <div className="border-border border-t pt-2">
      <StepperField
        // Keyed by the value so undo / a selection change reseeds the
        // field, while a sibling commit leaves in-progress typing alone.
        key={radius.effective}
        label={t('border.radius')}
        value={radius.effective}
        unit="pt"
        unitHint={t('stepper.unitHint')}
        placeholder="0"
        canStep={isRadiusSteppable(radius.effective)}
        help={
          <HelpHint
            // The trigger names the TOPIC, not the field: the field's own label
            // is one element away, so repeating it would give a by-name query
            // two matches and a screen reader the same words twice.
            label={t('help.borderRadius.title')}
            title={t('help.borderRadius.title')}
            body={t('border.radiusHint')}
          />
        }
        onCommit={(next) => dispatch(radiusOps(path, radius, next))}
        onStep={(dir) => dispatch(radiusStepOps(path, radius, dir))}
      />
    </div>
  );
}
