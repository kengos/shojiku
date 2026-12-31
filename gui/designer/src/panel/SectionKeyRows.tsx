// The rows of a section of keys inside a `PanelSection`: once the last row goes
// away with its value, the focus goes to the heading of that section, or, where the
// section went with its last row, to what its host names.

import { useRef } from 'react';
import { sectionToggle } from './PanelSection';
import { KeyRows, type KeyRowsProps } from './schema/KeyRows';

export interface SectionKeyRowsProps
  extends Omit<KeyRowsProps, 'section' | 'fallbackFocus' | 'titleKeys'> {
  readonly section: string;
  /** What takes the focus where the section goes away with its last row. */
  readonly whenSectionGoes?: KeyRowsProps['fallbackFocus'];
}

export function SectionKeyRows({ whenSectionGoes, ...props }: SectionKeyRowsProps) {
  const rows = useRef<HTMLDivElement>(null);
  return (
    <div ref={rows}>
      <KeyRows
        {...props}
        fallbackFocus={() =>
          rows.current === null ? whenSectionGoes?.() : sectionToggle(rows.current)
        }
      />
    </div>
  );
}
