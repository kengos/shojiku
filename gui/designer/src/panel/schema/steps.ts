// How far one ▲▼ click moves a key. The amounts are a matter of editing
// comfort, so they are the Designer's own; the range a value stays in is the
// engine's, read from the key catalog. `opacity` steps by percentage points
// (`textLookOps.ts`).

/** By `shape.key`, the keys a whole step is too coarse for: a whole point of
 * spacing is a visible jump at body sizes, and a ruby is about half as large. */
const STEPS: ReadonlyMap<string, number> = new Map([
  ['Style.lineHeight', 0.1],
  ['Style.letterSpacing', 0.5],
  ['Style.borderWidth', 0.5],
  ['LineStyle.width', 0.5],
  ['Item.text.rubySize', 0.5],
  ['Item.char_grid.rubySize', 0.5],
]);

/** The step of `key` of `shape`, in pt for a length: 1 for a key without one of
 * its own, such as a key the engine adds. */
export function stepOf(shape: string, key: string): number {
  return STEPS.get(`${shape}.${key}`) ?? 1;
}

/** By `shape.key`, the keys whose unset value depends on another setting: no
 * number in the catalog says where a step would start. */
const NO_START_WHEN_EMPTY: ReadonlySet<string> = new Set([
  'Item.text.rubySize',
  'Item.char_grid.rubySize',
]);

/** Whether the ▲▼ of `key` of `shape` can start while the key is unset. */
export function stepsFromEmpty(shape: string, key: string): boolean {
  return !NO_START_WHEN_EMPTY.has(`${shape}.${key}`);
}
