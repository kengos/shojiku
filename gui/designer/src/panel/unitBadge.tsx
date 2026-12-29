// The unit of a length input, which the text itself does not say: when a value has
// one, what the badge in the input reads, and when the badge invites another
// unit. The panel's text, stepper and seeded inputs and the grids' own cells draw
// it.

/** The small suffix badge inside a unit-bearing input. `aria-hidden`: it is a
 * reading aid for a value the field already contains, and it must not join the
 * control's accessible name. */
export function UnitBadge({ text }: { readonly text: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 rounded border border-border px-1 text-[10px] leading-tight text-muted"
    >
      {text}
    </span>
  );
}

// A value whose unit is INVISIBLE: a bare numeral, which the engine reads as
// points. A value that spells its own unit (`12mm`, `50%`) already says so on
// screen and must not be labelled `pt` — it is not one.
const BARE_NUMERAL = /^\s*-?\d+(?:\.\d+)?\s*$/;

/** Whether a field's shown text is a bare numeral, i.e. a length whose `pt`
 * unit is implicit. Exported for the raw-input call sites that cannot use the
 * shared widgets. */
export function unitIsImplicit(shown: string): boolean {
  return BARE_NUMERAL.test(shown);
}

/** Whether a unit-bearing field shows its unit HINT — the bubble inviting the
 * reader to type another unit.
 *
 * Three conditions, and each rules out a real field in this panel. The caller
 * must have passed one: `borderWidth` is `number (pt)` in the wire, not a
 * `Length`, so the border pen deliberately passes NONE and a `2mm` there is
 * dropped by its own commit guard. The field must carry a unit at all: a ratio
 * (`lineHeight`) has none. And the shown value must be the BARE numeral whose
 * `pt` is invisible — a value already spelling `12mm` needs no invitation. */
export function showsUnitHint(
  unit: string | undefined,
  shown: string,
  hint: string | undefined,
): boolean {
  return hint !== undefined && unit !== undefined && unitIsImplicit(shown);
}

/** The badge text for a unit-bearing field: the implicit unit, the caller's own
 * tag, or both. `undefined` when there is nothing to show. Shared with the
 * stepper/seeded widgets beside this file, which render the same badge. */
export function badgeText(
  unit: string | undefined,
  shown: string,
  tag?: string,
): string | undefined {
  const implicit = unit !== undefined && unitIsImplicit(shown) ? unit : undefined;
  if (implicit === undefined) {
    return tag;
  }
  return tag === undefined ? implicit : `${implicit} · ${tag}`;
}
