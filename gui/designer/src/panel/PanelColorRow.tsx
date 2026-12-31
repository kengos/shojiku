// A labeled panel colour row: the swatch picker and the words for its chip on
// one row. A closed picker's chip is the whole state of the field, so a reader
// who cannot tell two swatches apart would otherwise have to open the palette
// to learn what is set. Value in, value out: the decoration tab's cascade field
// draws the row, and the catalog section's colour widget `ColorValue` alone.

import { useI18n } from '../i18n/context';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { isHexColor } from '../ui/chipContrast';
import { FIELD_LABEL, PANEL_SWATCH_TRIGGER } from '../ui/chrome';
import { SwatchValueLabel } from '../ui/SwatchValueLabel';

/** A colour value the swatch and its words cannot show; `undefined` for one they
 * can, and for none at all. */
export function unreadColor(value: string): string | undefined {
  return value === '' || isHexColor(value) ? undefined : value;
}

/** The swatch and its words alone, without the visible label. */
export function ColorValue({
  label,
  describedBy,
  value,
  bySide,
  onCommit,
}: {
  /** The swatch button's accessible name. */
  readonly label: string;
  /** The id of the element that describes the button. A row that describes its
   * whole group leaves it out. */
  readonly describedBy?: string;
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
        describedBy={describedBy}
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

export function PanelColorRow({
  label,
  describedBy,
  value,
  onCommit,
}: {
  readonly label: string;
  /** The id of the element that describes the swatch button. */
  readonly describedBy?: string;
  readonly value: string;
  readonly onCommit: (value: string) => void;
}) {
  return (
    <div className="mb-2">
      <span className={FIELD_LABEL}>{label}</span>
      <ColorValue label={label} describedBy={describedBy} value={value} onCommit={onCommit} />
    </div>
  );
}
