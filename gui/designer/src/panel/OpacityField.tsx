// The item's paint alpha as a percentage — `opacity: 0.4` reads 「40%」. The
// field shows a CONVERTED view of the wire, so it never writes back what it
// merely displays: `opacityOp` refuses a commit that would author the value the
// item already carries, and the stepper's own changed-guard skips a
// tab-through. Not inherited: a named style is the only other place a value can
// come from. Unset, the field shows the value the item draws at as its
// placeholder, steps from it, and says under it which style made it. A `line` has not even that — its wire
// takes no `styleNames` — so in any document the engine accepts, the cascade
// reduces to its own key for one.

import type { ReactNode } from 'react';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { applyPanelOp } from './model';
import { StepperField } from './StepperField';
import {
  initialOpacity,
  opacityOp,
  opacityPercent,
  opacityStepOp,
  steppedOpacity,
} from './textLookOps';
import { UnsetField } from './UnsetField';
import { valueInEffect } from './valueInEffect';

export interface OpacityFieldProps {
  /** The item's type; left out for a repeat's cell or card, which has none. */
  readonly type?: string;
  readonly path: string;
  readonly controller: EditorController;
  readonly ctx: CascadeContext;
  /** The sentence behind the field's `?` — what the alpha reaches on this type. */
  readonly help?: ReactNode;
  readonly onNavigate?: (section: DefaultsSection) => void;
}

export function OpacityField({ type, path, controller, ctx, help, onNavigate }: OpacityFieldProps) {
  const { t } = useI18n();
  const effective = effectiveValueIn(ctx, 'opacity');
  const shown = opacityPercent(effective.own);
  const { value, source } = valueInEffect(effective, initialOpacity(type));
  const unset = opacityPercent(value);
  return (
    <UnsetField own={effective.own} placeholder={unset} source={source} onSource={onNavigate}>
      {(describedBy) => (
        <StepperField
          label={t('panel.field.opacity')}
          describedBy={describedBy}
          value={shown}
          placeholder={unset}
          unit="%"
          help={help}
          canStep={
            steppedOpacity(shown, 1, unset) !== null || steppedOpacity(shown, -1, unset) !== null
          }
          onCommit={(v) => applyPanelOp(controller, opacityOp(path, effective.own, v))}
          onStep={(dir) =>
            applyPanelOp(controller, opacityStepOp(path, effective.own, shown, dir, unset))
          }
        />
      )}
    </UnsetField>
  );
}
