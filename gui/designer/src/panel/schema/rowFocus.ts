// Where the focus goes when a row's own button removes the row's value. The
// button goes away with the value, and a browser then drops the focus to the
// page, so a keyboard user would start again from the top. The focus goes to
// the first control of the same row instead; where the row went away too, to
// the next row's; and where no row follows, to `fallback`.

import { flushSync } from 'react-dom';

/** Removes the value of the row at `index` among the rows of `section` (the
 * elements marked `data-field-row`), and moves the focus. */
export function clearRow(
  section: HTMLElement,
  index: number,
  clear: () => void,
  fallback: HTMLElement | null | undefined,
): void {
  // Drawn at once: only the new rows say which control there is to focus. A row
  // that went away leaves its index to the next one.
  flushSync(clear);
  const [control] = Array.from(section.querySelectorAll('[data-field-row]'))
    .slice(index)
    .flatMap((row) => row.querySelector<HTMLElement>('input, select, button') ?? []);
  (control ?? fallback)?.focus();
}
