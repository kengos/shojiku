// How far one ▲▼ click moves a key. The amounts are a matter of editing
// comfort, so they are the Designer's own; the range a value stays in is the
// engine's, read from the key catalog. `opacity` steps by percentage points
// (`textLookOps.ts`).

/** By `shape.key`, the keys a step of 1 does not suit. A whole point of spacing is
 * a visible jump at body sizes, and a ruby is about half as large. The height of a
 * band runs in tens, so a step of 1 would take many clicks. */
const STEPS: ReadonlyMap<string, number> = new Map([
  ['Style.lineHeight', 0.1],
  ['Style.letterSpacing', 0.5],
  ['Style.borderWidth', 0.5],
  ['LineStyle.width', 0.5],
  ['Item.text.rubySize', 0.5],
  ['Item.char_grid.rubySize', 0.5],
  ['Band.height', 4],
]);

/** By `shape.key`, the keys that move by the step of the canvas grid, as the size
 * they hold does. */
const GRID_STEPS: ReadonlySet<string> = new Set([
  'OptBox.minWidth',
  'OptBox.maxWidth',
  'OptBox.minHeight',
  'OptBox.maxHeight',
]);

/** The step of `key` of `shape`, in pt for a length: 1 for a key without one of
 * its own, such as a key the engine adds. `gridStep` is that of the canvas grid. */
export function stepOf(shape: string, key: string, gridStep?: number): number {
  const id = `${shape}.${key}`;
  return (GRID_STEPS.has(id) ? gridStep : STEPS.get(id)) ?? 1;
}

/** By `shape.key`, the keys with no number to start a step from while they are
 * unset: the size of a ruby then depends on another setting, and a band has no
 * height, where a step down from 0 would write a negative one. */
const NO_START_WHEN_EMPTY: ReadonlySet<string> = new Set([
  'Item.text.rubySize',
  'Item.char_grid.rubySize',
  'Band.height',
]);

/** Whether the ▲▼ of `key` of `shape` can start while the key is unset. */
export function stepsFromEmpty(shape: string, key: string): boolean {
  return !NO_START_WHEN_EMPTY.has(`${shape}.${key}`);
}
