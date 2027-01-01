// The labeled colour swatch row of the banded rows: the label on the left, the swatch and
// its colour in words on the right. (The value control a picked field earns is
// `ValueControl`.)

import { FIELD_LABEL } from '../ui/chrome';
import { ColorValue } from './PanelColorRow';

export function SwatchRow({
  label,
  value,
  onCommit,
}: {
  readonly label: string;
  readonly value: string;
  readonly onCommit: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={`${FIELD_LABEL} mb-0 flex-1`}>{label}</span>
      <ColorValue label={label} value={value} onCommit={onCommit} />
    </div>
  );
}
