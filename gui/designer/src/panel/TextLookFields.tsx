// The text-look controls that ride under the typography rows: letter spacing,
// the decoration lines (underline and strikethrough, `DecorationChecks`) and
// vertical alignment. Each
// is offered only on the types that take the key, and only when the engine
// declares it. Unset, each shows the value the item renders with and says under
// it where that value comes from, like every typography row above it.

import { enumValues, itemTakesStyle, type Op } from '@shojiku/designer-core';
import { isRelativeLength, readLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { DecorationChecks } from './DecorationChecks';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp, plainTextOp } from './model';
import { StepperField } from './StepperField';
import { StyleSelect } from './StyleSelect';
import { letterSpacingOp, letterSpacingStepOp } from './textLookOps';
import { UnsetField } from './UnsetField';
import { combinedDecorationOffered } from './valueChoices';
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
  // A table takes the key too, but its text section already has the control, with
  // the other alignment buttons (`TableBandFields`).
  const valignOffered =
    type !== 'table' &&
    itemTakesStyle(type, 'verticalAlign') &&
    hasCapability(capabilities, 'style.verticalAlign');
  return (
    <>
      {spacingOffered ? (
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
                dispatch(
                  letterSpacingStepOp(path, spacing.own, spacing.own, dir, spacingUnset.value),
                )
              }
            />
          )}
        </UnsetField>
      ) : null}
      {itemTakesStyle(type, 'textDecoration') &&
      hasCapability(capabilities, 'style.textDecoration') ? (
        <DecorationChecks
          path={path}
          controller={controller}
          ctx={ctx}
          combined={combinedDecorationOffered(capabilities)}
          onNavigate={onNavigate}
        />
      ) : null}
      {valignOffered ? (
        <StyleSelect
          styleKey="verticalAlign"
          effective={effectiveValueIn(ctx, 'verticalAlign')}
          initial={engineDefault('verticalAlign', type)}
          options={enumValues('VerticalAlign')}
          onCommit={(v) => dispatch(plainTextOp(path, ['style', 'verticalAlign'], v))}
          onSource={onNavigate}
        />
      ) : null}
    </>
  );
}
