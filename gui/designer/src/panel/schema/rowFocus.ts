// Where the focus goes when a row's own button removes the row's value. The
// button goes away with the value, and a browser then drops the focus to the
// page, so a keyboard user would start again from the top. The focus goes to
// the first control of the same row instead; where the row went away too, to
// the next row's; and where no row follows, or the whole section went with it,
// to `fallback`.

import { flushSync } from 'react-dom';

/** What takes the focus where no row is left that could; asked once the change is
 * drawn. */
export type FallbackFocus = () => HTMLElement | null | undefined;

/** What the values in `row` are edited with: not the `?` beside its label. */
function controlsOf(row: Element): HTMLElement[] {
  return Array.from(row.querySelectorAll<HTMLElement>('input, select, button')).filter(
    (control) => control.closest('[data-row-help]') === null,
  );
}

/** The first control of the first row in `block` that has one. */
export function firstControl(block: Element): HTMLElement | undefined {
  return controlsOf(block)[0];
}

/** Removes the value of the row at `index` among the rows of `section` (the
 * elements marked `data-field-row`), and moves the focus. `fallback` is asked
 * once the change is drawn, since that can take away what it would have named. */
export function clearRow(
  section: HTMLElement,
  index: number,
  clear: () => void,
  fallback: FallbackFocus | undefined,
): void {
  // Drawn at once: only the new rows say which control there is to focus. A row
  // that went away leaves its index to the next one. A section that went away
  // still holds its last rows, off the page.
  flushSync(clear);
  const rows = section.isConnected ? Array.from(section.querySelectorAll('[data-field-row]')) : [];
  const [control] = rows.slice(index).flatMap(controlsOf);
  (control ?? fallback?.())?.focus();
}
