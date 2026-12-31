// The ink controls of the manuscript-grid section: the ruling that draws the cells.
// The ruby size and the line-break rules are rows of the key catalog, under them.
//
// Split from `CharGridSection` along the same seam as the model — `charGrid.ts` owns
// how many cells and how big, `charGridInk.ts` owns what is drawn in them — rather
// than at whatever line the budget happened to bite. The two halves read different
// places on the wire and answer different questions, so a reader looking for the
// ruling is not walking past the geometry to find it.

import type { Op } from '@shojiku/designer-core';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n/context';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { FIELD_LABEL, PANEL_SWATCH_TRIGGER } from '../ui/chrome';
import { SwatchValueLabel } from '../ui/SwatchValueLabel';
import {
  type CharGridInkView,
  RULING_WIDTH_PRESETS,
  rulingColorOp,
  rulingWidthOp,
} from './charGridInk';
import { engineDefault } from './engineDefaults';
import { NumericComboField } from './NumericComboField';
import { FieldHelp } from './panelHelpers';

/** A rule drawn at `pt`, so a width row shows what it does rather than only what it
 * is called. Clamped for DISPLAY so a legal but absurd width cannot push the row out
 * of the popover; the value committed is untouched. Never called for `0` — the
 * no-ruling row is the one value whose sample would be an empty box, so it carries a
 * NOTE instead and is filtered out of the sampled presets by its caller. */
function rulePreview(pt: string): ReactNode {
  const drawn = Math.min(Math.max(Number(pt) * 2, 1), 8);
  return <span className="block w-full bg-current" style={{ height: `${drawn}px` }} />;
}

export function CharGridInkFields({
  ink,
  dispatch,
  path,
}: {
  readonly ink: CharGridInkView;
  readonly dispatch: (op: Op | null) => void;
  readonly path: string;
}) {
  const { t } = useI18n();
  const defaultWidth = engineDefault('borderWidth', 'char_grid');
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <NumericComboField
        label={t('panel.charGrid.rulingWidth')}
        help={<FieldHelp topic="rulingWidth" />}
        value={ink.rulingWidth}
        // An unset width still draws the engine's own, so the placeholder says so
        // rather than leaving the field blank and unexplained.
        placeholder={defaultWidth}
        unit="pt"
        presets={[
          {
            value: '',
            label: defaultWidth,
            note: t('panel.charGrid.rulingDefault'),
            sample: rulePreview(defaultWidth),
          },
          { value: '0', note: t('panel.charGrid.rulingOff') },
          ...RULING_WIDTH_PRESETS.filter((preset) => preset !== '0').map((preset) => ({
            value: preset,
            note: preset === '2' ? t('panel.charGrid.rulingThick') : undefined,
            sample: rulePreview(preset),
          })),
        ]}
        hint={
          ink.widthFromStyle === null
            ? t('panel.charGrid.rulingOffHint')
            : t('panel.charGrid.rulingFromStyle', { name: ink.widthFromStyle })
        }
        onCommit={(raw) => dispatch(rulingWidthOp(path, raw))}
      />
      <div className="mb-2">
        <span className={FIELD_LABEL}>{t('panel.charGrid.rulingColor')}</span>
        {/* The chip and the words it stands for, on one row. The chip alone says
            which FIELD this is and nothing about what is in it. */}
        <div className="flex min-w-0 items-center gap-1.5">
          <ColorSwatchPicker
            label={t('panel.charGrid.rulingColor')}
            value={ink.rulingColor}
            triggerClassName={PANEL_SWATCH_TRIGGER}
            customLabel={t('toolbar.color.custom')}
            clearLabel={t('toolbar.color.clear')}
            onCommit={(next) => dispatch(rulingColorOp(path, next))}
          />
          <SwatchValueLabel value={ink.rulingColor} />
        </div>
      </div>
    </div>
  );
}
