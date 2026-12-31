// The rows of a section of keys inside a `PanelSection`: once the last row goes
// away with its value, the focus goes to the heading of that section.

import { useRef } from 'react';
import { sectionToggle } from './PanelSection';
import { KeyRows, type KeyRowsProps } from './schema/KeyRows';

export function SectionKeyRows(
  props: Omit<KeyRowsProps, 'section' | 'fallbackFocus' | 'titleKeys'> & {
    readonly section: string;
  },
) {
  const rows = useRef<HTMLDivElement>(null);
  return (
    <div ref={rows}>
      {/* Asked after a click on a row, so the rows are mounted. */}
      <KeyRows {...props} fallbackFocus={() => sectionToggle(rows.current as HTMLDivElement)} />
    </div>
  );
}
