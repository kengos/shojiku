// Where a settings row has its control, as a test reads it off the screen.

/** The names of the rows in `root` whose control is below the label, at full
 * width. */
export function rowsBelow(root: ParentNode): readonly (string | null)[] {
  return Array.from(root.querySelectorAll('[data-field-row]')).flatMap((row) =>
    row.querySelector('.col-span-full.row-start-2') === null
      ? []
      : Array.from(row.querySelectorAll('[id$="-label"]'), (label) => label.textContent),
  );
}

/** The names of the rows in `root`, in the order they are shown. */
export function rowNames(root: ParentNode): readonly (string | null)[] {
  return Array.from(
    root.querySelectorAll('[data-field-row] [id$="-label"]'),
    (label) => label.textContent,
  );
}
