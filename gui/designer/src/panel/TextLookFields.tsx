// The text-look controls that ride under the typography rows: letter spacing,
// the decoration lines (underline and strikethrough, `DecorationChecks`) and
// vertical alignment. Each
// is offered only on the types that take the key, and only when the engine
// declares it. Each shows its cascade-effective value
// with the shared origin line, like every typography row above it.

import { enumValues, itemTakesStyle, type Op } from '@shojiku/designer-core';
import { isRelativeLength, readLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { CascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { SelectField } from './choiceFields';
import { DecorationChecks } from './DecorationChecks';
import { engineDefault } from './engineDefaults';
import { hasCapability } from './itemPanelProps';
import { applyPanelOp, plainTextOp } from './model';
import { OriginBadge } from './OriginBadge';
import { StepperField } from './StepperField';
import { styleOptionLabel } from './styleLabels';
import { letterSpacingOp, letterSpacingStepOp } from './textLookOps';
import { combinedDecorationOffered } from './valueChoices';

/** A closed select's options plus the AUTHORED value when the list does not
 * carry it — a legal value from a newer engine or a hand edit must show as
 * itself, not as "not set" that the next pick silently overwrites. */
export function withAuthored(options: readonly string[], value: string): readonly string[] {
  return value === '' || options.includes(value) ? options : [...options, value];
}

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
  const select = (key: string, options: readonly string[]) => {
    const effective = effectiveValueIn(ctx, key);
    return (
      <div key={key}>
        <SelectField
          label={t(`panel.field.${key}`)}
          value={effective.own}
          options={withAuthored(options, effective.own)}
          noneLabel={t('panel.field.formatNone')}
          optionLabel={(option) => styleOptionLabel(t, key, option)}
          onCommit={(v) => dispatch(plainTextOp(path, ['style', key], v))}
        />
        <OriginBadge
          effective={effective}
          onNavigate={onNavigate}
          valueLabel={(v) => styleOptionLabel(t, key, v)}
        />
      </div>
    );
  };
  const spacing = effectiveValueIn(ctx, 'letterSpacing');
  const spacingShown = spacing.own;
  const spacingUnset = engineDefault('letterSpacing', type);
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
        <div>
          <StepperField
            label={t('panel.field.letterSpacing')}
            value={spacingShown}
            placeholder={spacingUnset}
            unit="pt"
            unitHint={t('panel.field.letterSpacing.units')}
            canStep={spacingShown === '' || readLength(spacingShown) !== null}
            stepHint={isRelativeLength(spacingShown) ? t('stepper.relativeUnit') : undefined}
            onCommit={(v) => dispatch(letterSpacingOp(path, spacing.own, v))}
            onStep={(dir) =>
              dispatch(letterSpacingStepOp(path, spacing.own, spacingShown, dir, spacingUnset))
            }
          />
          <OriginBadge effective={spacing} onNavigate={onNavigate} />
        </div>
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
      {valignOffered ? select('verticalAlign', enumValues('VerticalAlign')) : null}
    </>
  );
}
