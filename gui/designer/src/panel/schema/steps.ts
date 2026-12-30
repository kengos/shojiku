// How far one ▲▼ click moves a style key. The amounts are a matter of editing
// comfort, so they are the Designer's own; the range a value stays in is the
// engine's, read from the key catalog. `opacity` steps by percentage points
// (`textLookOps.ts`).

/** The keys a whole step is too coarse for: a whole point of spacing is a
 * visible jump at body sizes. */
const STEPS: ReadonlyMap<string, number> = new Map([
  ['lineHeight', 0.1],
  ['letterSpacing', 0.5],
  ['borderWidth', 0.5],
]);

/** The step of `key`, in pt for a length: 1 for a key without one of its own,
 * such as a key the engine adds. */
export function stepOf(key: string): number {
  return STEPS.get(key) ?? 1;
}
