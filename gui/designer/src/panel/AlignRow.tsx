// The alignment cluster of the child-layout section: one icon button per engine
// cross-axis alignment value the CURRENT arrangement honours, the effective one
// pressed. The cross axis decides the words and the glyphs: a row and a grid align
// their children vertically (top / middle / bottom), a stack horizontally (left /
// center / right). `baseline` is offered only in a row, and only where the engine
// accepts it — a stack and a grid fall back to `start` for it. Chrome vocabulary
// is the nontech-pm's (an everyday word for alignment, not align-items); a re-pick
// of the active value authors nothing (minimal wire).

import { enumValues } from '@shojiku/designer-core';
import type { ComponentType } from 'react';
import { useI18n } from '../i18n/context';
import { FIELD_LABEL } from '../ui/chrome';
import {
  IconAlignBaseline,
  IconAlignBottom,
  IconAlignCenterEdge,
  IconAlignLeftEdge,
  IconAlignMiddle,
  IconAlignRightEdge,
  IconAlignStretch,
  IconAlignStretchH,
  IconAlignTop,
  type IconProps,
} from '../ui/icons';
import { TipBubble } from '../ui/TipBubble';
import type { LayoutMode } from './layoutModel';

/** How a value's button is named and drawn. */
interface AlignLook {
  /** The catalog key of the button's name (also its tooltip). */
  readonly label: string;
  readonly Icon: ComponentType<IconProps>;
}

interface AlignChoice {
  readonly value: string;
  /** Absent for a value this file has no words or icon for: its button shows
   * the value itself. */
  readonly look: AlignLook | undefined;
}

/** Vertical alignment — a row's and a grid's cross axis. */
const VERTICAL: Readonly<Record<string, AlignLook>> = {
  start: { label: 'panel.layout.align.start', Icon: IconAlignTop },
  center: { label: 'panel.layout.align.center', Icon: IconAlignMiddle },
  end: { label: 'panel.layout.align.end', Icon: IconAlignBottom },
  stretch: { label: 'panel.layout.align.stretch', Icon: IconAlignStretch },
  baseline: { label: 'panel.layout.align.baseline', Icon: IconAlignBaseline },
};

/** Horizontal alignment — a stack's cross axis. */
const HORIZONTAL: Readonly<Record<string, AlignLook>> = {
  start: { label: 'panel.layout.align.h.start', Icon: IconAlignLeftEdge },
  center: { label: 'panel.layout.align.h.center', Icon: IconAlignCenterEdge },
  end: { label: 'panel.layout.align.h.end', Icon: IconAlignRightEdge },
  stretch: { label: 'panel.layout.align.h.stretch', Icon: IconAlignStretchH },
};

/** The engine capability that admits `alignItems: baseline` (older engines
 * parse-reject the value). */
export const BASELINE_CAPABILITY = 'box.alignItems.baseline';

/** The buttons an arrangement offers, in the engine's order. */
function alignChoices(mode: LayoutMode, baseline: boolean): readonly AlignChoice[] {
  const looks = mode === 'column' ? HORIZONTAL : VERTICAL;
  return enumValues('AlignItems')
    .filter((value) => value !== 'baseline' || (mode === 'row' && baseline))
    .map((value) => ({ value, look: looks[value] }));
}

/** One icon button in the alignment row. */
function AlignButton({
  choice,
  active,
  onPick,
}: {
  readonly choice: AlignChoice;
  readonly active: boolean;
  readonly onPick: () => void;
}) {
  const { t } = useI18n();
  const { value, look } = choice;
  const name = look === undefined ? value : t(look.label);
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={active}
      className={`group/tip relative cursor-pointer rounded-md border px-1.5 py-1 leading-none ${
        active ? 'border-accent bg-accent/15 text-accent' : 'border-border bg-surface text-muted'
      }`}
      onClick={() => {
        // A re-pick of the active alignment authors nothing (minimal wire).
        if (!active) {
          onPick();
        }
      }}
    >
      {look === undefined ? value : <look.Icon size={15} />}
      <TipBubble text={name} />
    </button>
  );
}

export function AlignRow({
  mode,
  alignItems,
  baseline,
  onPick,
}: {
  readonly mode: LayoutMode;
  /** The EFFECTIVE alignment — a garbage authored value simply reads as no
   * active button (the engine is the validator). */
  readonly alignItems: string;
  /** The engine accepts `baseline` (`BASELINE_CAPABILITY`). */
  readonly baseline: boolean;
  readonly onPick: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mb-2">
      <span className={FIELD_LABEL}>{t('panel.layout.align')}</span>
      {/* biome-ignore lint/a11y/useSemanticElements: a toolbar-style button cluster — fieldset groups form fields, not buttons (the align-group precedent). */}
      <div role="group" aria-label={t('panel.layout.align')} className="flex gap-1">
        {alignChoices(mode, baseline).map((choice) => (
          <AlignButton
            key={choice.value}
            choice={choice}
            active={alignItems === choice.value}
            onPick={() => onPick(choice.value)}
          />
        ))}
      </div>
    </div>
  );
}
