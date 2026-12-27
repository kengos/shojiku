// An example panel of the gallery: its title over a box of a given width, and
// the widths the panels of the Designer give their rows.

import type { ReactNode } from 'react';

/** The width the rows get in the 280px property panel. */
export const PROPERTY_PANEL_WIDTH = 255;

/** The width the rows get in the property panel, in a card inside it, and in a
 * 460px dialog. */
export const PANELS = [
  { title: 'Property panel', width: PROPERTY_PANEL_WIDTH },
  { title: 'Card in the property panel', width: 237 },
  { title: 'Dialog', width: 410 },
] as const;

/** One example panel under its title. */
export function Panel({
  title,
  width,
  children,
}: {
  readonly title: string;
  readonly width: number;
  readonly children: ReactNode;
}) {
  return (
    <figure className="m-0">
      <figcaption className="mb-2 text-sm text-muted">{`${title} (${width}px)`}</figcaption>
      <div
        className="box-content border border-solid border-border bg-chrome p-3"
        style={{ width }}
      >
        {children}
      </div>
    </figure>
  );
}
