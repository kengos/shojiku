// A colour in the panel: the swatch picker and the words for its chip on one row,
// without the visible label. A closed picker's chip is the whole state of the
// field, so a reader who cannot tell two swatches apart would otherwise have to
// open the palette to learn what is set. Value in, value out.

import { useI18n } from '../i18n/context';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { PANEL_SWATCH_TRIGGER } from '../ui/chrome';
import { SwatchValueLabel } from '../ui/SwatchValueLabel';

/** The swatch and its words. */
export function ColorValue({
  label,
  value,
  bySide,
  onCommit,
}: {
  /** The swatch button's accessible name. */
  readonly label: string;
  readonly value: string;
  /** An empty `value` stands for one for each side of a box, not for none: the
   * chip has no words, and the caller says what the color is. */
  readonly bySide?: true;
  readonly onCommit: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <ColorSwatchPicker
        label={label}
        value={value}
        onCommit={onCommit}
        triggerClassName={PANEL_SWATCH_TRIGGER}
        customLabel={t('toolbar.color.custom')}
        clearLabel={t('toolbar.color.clear')}
      />
      {bySide && value === '' ? null : <SwatchValueLabel value={value} />}
    </div>
  );
}
