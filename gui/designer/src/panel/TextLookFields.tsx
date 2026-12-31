// The letter spacing under the hand-made typography rows of a container and a
// table, offered only on the types that take the key, and only when the engine
// declares it. Unset, it shows the value the item renders with and says under it
// where that value comes from, like every typography row above it.

import { itemTakesStyle, type Op } from '@shojiku/designer-core';
import { isRelativeLength, readLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp } from './model';
import { StepperField } from './StepperField';
import { letterSpacingOp, letterSpacingStepOp } from './textLookOps';
import { UnsetField } from './UnsetField';
import { valueInEffect } from './valueInEffect';

export interface TextLookFieldsProps {
  readonly type: string;
  readonly path: string;
  readonly controller: EditorController;
  readonly ctx: CascadeContext;
  readonly capabilities?: readonly string[];
  readonly onNavigate?: (section: DefaultsSection) => void;
}

export function TextLookFields({
  type,
  path,
  controller,
  ctx,
  capabilities,
  onNavigate,
}: TextLookFieldsProps) {
  const { t } = useI18n();
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  const spacing = effectiveValueIn(ctx, 'letterSpacing');
  const spacingUnset = valueInEffect(spacing, engineDefault('letterSpacing', type));
  const spacingBase = spacing.own === '' ? spacingUnset.value : spacing.own;
  const spacingOffered =
    itemTakesStyle(type, 'letterSpacing') && hasCapability(capabilities, 'style.letterSpacing');
  return spacingOffered ? (
    <UnsetField
      own={spacing.own}
      placeholder={spacingUnset.value}
      source={spacingUnset.source}
      onSource={onNavigate}
    >
      {(describedBy) => (
        <StepperField
          label={t('panel.field.letterSpacing')}
          describedBy={describedBy}
          value={spacing.own}
          placeholder={spacingUnset.value}
          unit="pt"
          unitHint={t('panel.field.letterSpacing.units')}
          canStep={readLength(spacingBase) !== null}
          stepHint={isRelativeLength(spacingBase) ? t('stepper.relativeUnit') : undefined}
          onCommit={(v) => dispatch(letterSpacingOp(path, spacing.own, v))}
          onStep={(dir) =>
            dispatch(letterSpacingStepOp(path, spacing.own, spacing.own, dir, spacingUnset.value))
          }
        />
      )}
    </UnsetField>
  ) : null;
}
