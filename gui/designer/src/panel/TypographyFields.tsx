// The decoration tab's typography rows (text items, and a char_grid's subset):
// one row per typography key — a select for an enum, the family combo, a ▲▼
// stepper for a length or number. Unset, each shows the value the item renders
// with, steps from it, and says under it where it comes from. Split from
// `StyleTabFields`, which keeps the colour swatch row.

import { keyBounds, type Op } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import { readLength } from '../canvas/lengths';
import type { EditorController } from '../editor/useEditor';
import type { DefaultsSection } from '../hooks/useDocViews';
import { useI18n } from '../i18n/context';
import type { cascadeContext } from '../toolbar/cascade';
import { effectiveValueIn } from '../toolbar/effective';
import { ComboField } from './choiceFields';
import { engineDefault } from './engineDefaults';
import { TextField } from './fields';
import { applyPanelOp, lengthOp, numberOp, plainTextOp, stepValueOp } from './model';
import { StepperField } from './StepperField';
import { StyleSelect } from './StyleSelect';
import { STYLE_FIELDS } from './styleFieldSpecs';
import type { Translate } from './styleLabels';
import { UnsetField } from './UnsetField';
import { valueInEffect } from './valueInEffect';

/** The decoration tab's typography fields — the box-decoration fields
 * (`color` text glyph color, `backgroundColor` fill) are swatch pickers,
 * not free-text inputs. */
const TEXT_STYLE_FIELDS = STYLE_FIELDS.filter(
  (spec) => spec.key !== 'color' && spec.key !== 'backgroundColor',
);

/** Stepper increments. A font SIZE steps by 1pt (a grid jump is far too coarse
 * for type); a plain-number ratio (lineHeight) steps by 0.1. */
const FONT_SIZE_STEP_PT = 1;
const NUMBER_STEP = 0.1;

/** The per-row reads a surface overrides: the cascade context a row resolves
 * over, and how a select row names its options. */
export interface TypographyRows {
  readonly contextFor: (key: string) => ReturnType<typeof cascadeContext>;
  readonly optionLabel: (t: Translate, field: string, option: string) => string;
}

/** The text item's typography rows, one per `TEXT_STYLE_FIELDS` spec: a select
 * for an enum, the fontFamily combo when the host supplies families, a ▲▼
 * stepper for a length/number, else a plain field. */
export function TypographyFields({
  controller,
  path,
  type,
  fontFamilies,
  ctx,
  onNavigate,
  only,
  rows,
}: {
  readonly controller: EditorController;
  readonly path: string;
  readonly type: string;
  readonly fontFamilies: readonly string[];
  readonly ctx: ReturnType<typeof cascadeContext>;
  readonly onNavigate?: (section: DefaultsSection) => void;
  /** Restrict the rows to these keys (a `char_grid`'s glyph subset); absent =
   * every typography row. */
  readonly only?: readonly string[];
  /** How a surface whose rows do not all follow the item cascade reads them
   * (a `char_grid`); absent = every row over `ctx`, labelled as horizontal. */
  readonly rows?: TypographyRows;
}) {
  const { t } = useI18n();
  const dispatch = (op: Op | null) => applyPanelOp(controller, op);
  const contextFor = rows?.contextFor ?? (() => ctx);
  const specs =
    only === undefined ? TEXT_STYLE_FIELDS : TEXT_STYLE_FIELDS.filter((s) => only.includes(s.key));
  return (
    <>
      {specs.map((spec) => {
        const keys = ['style', spec.key];
        const effective = effectiveValueIn(contextFor(spec.key), spec.key);
        const value = effective.own;
        const initial = engineDefault(spec.key, type);
        const commitText = (v: string) => dispatch(plainTextOp(path, keys, v));
        if (spec.kind === 'select') {
          return (
            <StyleSelect
              key={spec.key}
              styleKey={spec.key}
              effective={effective}
              initial={initial}
              options={spec.options}
              wording={rows?.optionLabel}
              onCommit={commitText}
              onSource={onNavigate}
            />
          );
        }
        const unset = valueInEffect(effective, initial);
        // What the three inputs have in common: the item's own value, or the one
        // it renders with as the placeholder.
        const input = { label: t(spec.labelKey), value, placeholder: unset.value };
        let field: (describedBy: string | undefined) => ReactNode;
        if (spec.kind === 'length' || spec.kind === 'number') {
          // Capture the narrowed kind in a const — control-flow narrowing
          // does not carry into the deferred onStep/onCommit closures.
          const kind = spec.kind;
          const step = kind === 'number' ? NUMBER_STEP : FONT_SIZE_STEP_PT;
          const base = value === '' ? unset.value : value;
          const bounds = keyBounds('Style', spec.key);
          field = (describedBy) => (
            <StepperField
              {...input}
              describedBy={describedBy}
              canStep={readLength(base) !== null}
              unit={kind === 'number' ? undefined : 'pt'}
              unitHint={t('stepper.unitHint')}
              onCommit={(v) =>
                dispatch(kind === 'number' ? numberOp(path, keys, v) : lengthOp(path, keys, v))
              }
              onStep={(dir) => dispatch(stepValueOp(path, keys, base, dir, step, kind, bounds))}
            />
          );
        } else if (spec.key === 'fontFamily' && fontFamilies.length > 0) {
          field = (describedBy) => (
            <ComboField
              {...input}
              describedBy={describedBy}
              options={fontFamilies}
              listId="sj-font-family-list"
              onCommit={commitText}
            />
          );
        } else {
          field = (describedBy) => (
            <TextField {...input} describedBy={describedBy} onCommit={commitText} />
          );
        }
        return (
          <UnsetField
            key={spec.key}
            own={value}
            placeholder={unset.value}
            source={unset.source}
            onSource={onNavigate}
          >
            {field}
          </UnsetField>
        );
      })}
    </>
  );
}
