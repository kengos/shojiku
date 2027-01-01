# Code map — gui/designer — property panel + diagnostics

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.
> Area index + neighbors: [gui-designer.md](gui-designer.md). Granularity:
> file role + key exports + load-bearing contracts.

Covers `panel/` (incl. `panel/schema/`), `diagnostics/`. Shell + tree: [gui-designer.md](gui-designer.md).

Panel-wide postures: pure models never throw — hostile/unreadable nodes
degrade to unset/empty (and hostile list entries still yield rows so
indices stay true); every edit dispatches named designer-core ops (a
multi-part edit is ONE `applyAll` = one undo step); enum vocabularies are
read from the key catalog with `enumValues` at use, never guessed from CSS
(by hand still: column kinds, `textCombineUpright`);
free-text/number inputs are uncontrolled, commit-on-blur with a
changed-guard, keyed by value. **A field whose commit can fail to MOVE that
value additionally carries a reseed nonce** (`useReseedKey`), bumped after
every committing blur — otherwise the entry the commit did not take stays on
screen over a document that never changed. The rule is deliberately not
"reseed on refusal": the widgets ask nothing about how the commit went,
because a commit can LAND and still leave the value alone. A CLAMP does
exactly that (a negative gap to 0, an over-cap pen width), and so does
NORMALISATION (`lengthOp` running `40.0` through `Number`, `metaListOp`
trimming, `equalsLiteral` coercing a numeric `equals`); a landed/refused signal
strands the entry in every one of those cases. `OpResult.ok` and the revision
counter are wrong twice over, since `applyAll([])` reports ok and bumps the
revision for a commit that authored nothing. The only guard is the CHANGED
guard: an unchanged blur reseeds nothing, so a tab-through never remounts.
**The nonce is NOT ambient**: it comes with `StepperField` / `TextField`,
and a hand-rolled input must wire `useReseedKey` itself. Most of
the ones under `panel/` say so at their own entry below, but that is not a
census in either direction: some entries are silent about it, callers outside
`panel/` are described in the sibling maps, and nothing checks a list or a
count. Grep `useReseedKey(` when you need the real set. Inputs whose builder authors
the typed string VERBATIM need none — the value moves with the entry, which is
why `ComboField` and `IterableSourceSection` carry no nonce.
With ONE exception to the commit-on-blur posture itself, the static-text chip
editor: besides reporting its in-progress edit so the canvas can render it
before commit (which authors nothing — see `ContentSection` below), it also
commits on UNMOUNT, which no other panel field does. Leaving that field is not
always a blur: a tab switch or a selection change removes it while it still
holds focus, and the browser fires no blur for that, so without the unmount
path the reader's typing was discarded (`gui-designer-chrome.md` carries the
mechanism); capability gates are "undefined = show"
(the bundled engine has the feature), never version sniffs.

## Placement tab — placement + container layout

- `panel/gridStructure.ts` — pure grid column/row plans over the grid's CELLS
  (the flex items; a positioned child or a `line` is never moved, counted or
  dropped), in FILL order (`panel/gridLines.ts`: `relineOps` pads/trims every
  line, `resizeLinesOps` adds/drops whole lines — a column change is the first
  across-then-down and the second down-then-across, a row change the reverse):
  `gridColumnsPlan` (`box.columns` keeps its form — a count is rewritten, a
  track LIST gains copies of its last track or loses trailing ones),
  `gridRowsPlan` (an authored `box.rows` follows — a count is rewritten, a
  longer list trimmed), `gridRowCount`; `{ops, drops}` where `drops` flags
  content-bearing removals (the panel's confirm gate). The grid read they share
  (cells, fill order — through `readContainerNode`, so a frame grid steps
  too) is `panel/gridState.ts`. A grid with a SPANNING cell is
  never re-chunked: the panel withholds the steppers there (`GridSection`).
- `panel/gridTracks.ts` — the column-width / row-height model: `readTracks`
  (absent / a count / a list of `Track` = `auto` | `fr` | `fixed`, an
  unclassifiable entry shown as fixed with its text verbatim; `null` for a
  hostile value), `trackFormOp` (count ↔ list ↔ absent; a count becomes equal
  `1fr` columns or `auto` rows), `trackKindOps`/`trackValueOps` (ONE entry
  replaced in place by removeItem+insertItem — never a whole-list rewrite;
  ingress, `trackEntry`: a fixed length in the range and units of the catalog's
  `GridTrack`, an fr weight held to its lower end alone), `trackListResizeOps`,
  `mostTracks(axis, form)` (the most tracks the catalog states for a count or for a
  list), `trackSupport` (whether the engine has `fr` and `auto`), `trackCount`,
  `columnCount`, `shownCounts` (the column and
  row counts the panel shows for a number of cells).

The container-layout model is a READ/WRITE pair; the write side depends on
the read side, never the reverse.

- `panel/containerNode.ts` — `readContainerNode`, the ONE container
  classification (mode, `box`, child list, which frame it is, or `null` for a
  non-container / hostile `box.type` / unreadable subtree) that the view, the
  multi-key edits and the grid count plans (`gridState`) all read: a repeat
  `cell:` or a repeat_flow `item:` frame counts as a container (`holdsLayout`
  via `frameOf`), a table column's `cell:` does not.
- `panel/layoutModel.ts` — what the DOCUMENT says about a container, over
  `readContainerNode`: `parentContainerOf` (a frame is a parent too), `containerLayoutFor(read,
  path)` (mode/gap/align/justify/height — a repeat cell's slot height counts
  as definite —/column-count/track-list flag/
  split-by-ratio state/per-child `ChildSlot`s from the DOCUMENT alone, never
  the box index; an unset grow weight reads EMPTY, since the engine's default
  depends on whether it can measure the child), `inBasisPopulation` (the flex
  items without a `w` — the children the split-by-ratio checkbox reads and
  writes), `parentContainerOf`
  (direct parent only) and `containerKindLabel`.
- `panel/layoutOps.ts` — what a control AUTHORS, one key at a time: the
  value-parsing `gapOp`/`gapStepOp` (one ingress rule for `gap` and a grid's
  `columnGap`/`rowGap`, `GapKey`)/`ratioOp` (each refuses (null) rather than
  authoring what the engine would warn on or discard) beside
  `directionOp`/`alignItemsOp`/`justifyContentOp`/`addSlotOp`, which always
  author (a picked value, an always-valid append). The ranges are the catalog's.
- `panel/flexParticipants.ts` — which children the engine lays out by flex/grid
  (`isFlexItem`: a `FLEX_ITEM_TYPES` type with no `x`/`y` — never a `line`,
  `page_number`, `page_break` or repeat, several of which have no `box` on the
  wire, so a flex key on one is a parse error) and the grid column each would
  ask for (`trackFor`: its `w`, its weight as `"<n>fr"`, `"1fr"` for a kind the
  engine cannot measure (`UNMEASURED_TYPES`, or a text whose own `style` is
  `vertical_rl`), else `"auto"`).
  Both sets pinned to the engine source by `layoutWire.test.ts`.
- `panel/layoutModeOps.ts` — the edits that change SEVERAL keys as one batch
  (one undo): `modeSwitchOps` (row / stack / grid, never deleting or
  reordering a child — a row becomes a one-row grid with a column per flex item
  sized by `trackFor`, so it keeps its look, when the host passes
  `trackList` (`grid.fr` + `grid.auto`), else an equal column COUNT, which does
  not; a stack becomes a one-column grid and its horizontal alignment does not
  carry over; a grid going back drops the grid-only keys and the children's
  spans and carries the main-axis per-axis gap into `gap`) and
  `basisOps` (the split-by-ratio toggle over the flex items without a `w`:
  `flexBasis: 0` plus a weight of 1 where none is authored, because the engine
  weighs an unset grow on a zero basis as 0). Both refuse (`null`) over
  `MAX_BATCH_OPS` rather than doing part.

The child-layout surface is a shell + one module per control cluster.

- `panel/LayoutSection.tsx` — the shell: the arrangement (`ModeSegment.tsx`, a
  `Segmented`: row / stack / grid, every mode; an option disabled with its reason as the
  tip when the engine lacks `box.grid` or the batch is refused), then a row's
  or a stack's gap stepper or a grid's `GridSection`, the per-mode clusters,
  and the add-slot only a NON-grid container shows. Takes the host
  `capabilities` (absent = the bundled engine): the gap, the distribution and the
  alignment ask for `box.flex`, the ratios for `box.flexGrow`; what is set of those
  the engine lacks shows its value and × (`UntakenFlow.tsx`).
- `panel/GridSection.tsx` — the grid half: count steppers, column widths and
  row heights (`GridTrackEditor` per axis, over `readTracks` of the layout
  view's `box`; an absent `columns` reads as one column, a hostile one gets no
  column controls; while any cell spans more than one cell the count steppers
  are replaced by a note naming the child fields that bring them back), then
  `GridGapFields`.
- `panel/GridTrackEditor.tsx` — one axis: a form `Segmented` (columns: equal
  count / per column; rows additionally all-fit-content = no key), the list
  form's `GridTrackRow`s (kind `Select` + a value input for fr / fixed; a kind
  the engine lacks — `grid.fr` / `grid.auto` — is left out unless it is the
  entry's own), and for rows: 「すべて同じ高さ」 disabled with the reason when the
  container has no `h` (the engine drops equal rows there with `percent_of_auto`),
  plus a note when shares or an authored equal count meet no `h`.
- `panel/GridGapFields.tsx` — a grid's `columnGap`/`rowGap` (the shared `gap`
  as placeholder and step base, else the engine's own gap from the key catalog) and the fill-order `Segmented`
  (`gridFillOrderOp`: `column` writes `box.direction`, `row` removes it).
- `panel/GridSpanFields.tsx` — a grid child's `columnSpan`/`rowSpan` steppers
  (`spanOp`: clamped to the column count / the most the catalog states FIRST, then 1 removes the key and
  an unchanged value authors nothing; `spanStepOp`: one ▲▼ click through it,
  offered while `spanSteppable`), hosted under the parent card by `GridSpanSection` only for a flex item in a grid parent.
  Without `grid.span`, or `table.box` for a table, a set span is in `NoEffectValues`.
- `panel/JustifySelect.tsx` — the distribution dropdown (`justifyContent`):
  a row and a stack always, a grid only over a column-track LIST
  (`offersJustify`); the first three choices named for the main axis; an
  out-of-vocabulary authored value kept as a verbatim option; a note under it
  in a stack with no height of its own.
- `panel/GridSteppers.tsx` — the grid column/row cluster over `gridStructure`
  plans (`typedTrackCount` reads the typed count), with the content-drop confirm Modal. Its non-commits — an emptied
  field, a non-finite count, a typed count that rounds to the current one, and
  a typed shrink the confirm then CANCELS — all reseed the stepper, because the
  blur reseeds unconditionally. It used to carry a partial `seed` nonce of its
  own that bumped only on the confirm path; that was the precedent the shared
  mechanism generalized, and it is gone. A ▲ or ▼ whose plan does nothing (at one
  track, at the most, or past it with rows the document already has) is off.
- `panel/AlignRow.tsx` — the alignment icon row, its words and glyphs
  following the CROSS axis (`alignChoices`: vertical for a row and a grid,
  horizontal for a stack; `baseline` in a row only, behind
  `box.alignItems.baseline`). A re-pick of the active value authors nothing.
- `panel/BasisCheck.tsx` — the row-only split-by-ratio checkbox (checked /
  mixed / unchecked / disabled when every child has its own width), behind
  `box.flexBasis`; one batch through `basisOps`.
- `panel/RatioRow.tsx` — the ratio inputs of a row (width) or a stack
  (height), one per flex item (the shell passes only those) + the fixed-size
  chip for a child authoring that axis; an unset
  weight is an empty input whose placeholder is "auto" in a row and `0` in a
  stack (what the engine does with it there). Each weight input is its own `RatioInput` component
  so its reseed hook has a fixed home (the slot list is variable-length). Its
  weights stay hand-rolled rather than going through `StepperField`, and the
  reason is the ROW: a ratio is read as `2 : 3 : 1`, so each weight is a bare
  `w-10` box between colons under one shared label, where the stepper renders a
  labelled full-width block with a ▲▼ column beside it. A one-off by design,
  not drift. (It is not the only numeric input outside the stepper — the column
  sheet's width cell, `PointField`'s line coordinates, `NumericComboField` and
  the toolbar's font size are each hand-rolled or stepper-less for their own
  stated reason.)
- `panel/ParentContainerCard.tsx` — the parent-first tinted card hosting
  the same shell for the parent (capabilities threaded through): select-parent
  jump + hover canvas highlight, titled by the frame's own name when the parent
  is a repeat cell / card frame; given the selected child's path it also hosts
  that child's grid spans just below the card (`GridSpanSection`).

## Placement tab — the n-up repeat grid

A `repeat` has no `box:`, so its placement tab carries its SHEET instead
(`panelTabs.placementBody` → `repeatGrid`); its content tab is the shared
`IterableSourceSection`.

- `panel/repeatGrid.ts` — the pure read/write model. `readRepeatGrid` (hostile
  shapes and a throwing read degrade to the engine defaults; an unknown
  `direction` is not echoed as selected). Counts are OPTIONAL
  on the wire (default 1), so unlike `charGrid`'s an emptied count CLEARS its
  key; `gridCountOp`/`gridCountStepOp` refuse a non-integer or a value
  outside `countRange` (the key's range, and no more than leave the sheet at
  `maxCellsPerSheet()` cells alongside the OTHER axis as authored), all read from
  the key catalog; a step starts from the EFFECTIVE value, so unset ▲ gives 2, and
  from the end of `countRange` where the value is past it.
  `gridGapOp`/`gridGapStepOp` (per-axis; unit-kept, empty clears; a `%` gap is
  legal on this wire, a negative authors 0, anything else goes through
  `keyLengthOp`, and ▼ lands on 0 and stops there); `fillOrderOp` never authors
  the default (row order REMOVES the key). The `gap` shorthand is read, not edited: it is
  what an unset axis gap falls back to, and an axis edit wins over it exactly
  as the engine reads it.
- `panel/RepeatSection.tsx` — the 「grid on each page」 section over
  `ItemPanelProps`: columns/rows (count steppers, placeholder `1`; at the cap
  ▲ alone is disabled; the hint names the cap), column/row gap (length steppers by the canvas grid step, placeholder = the `gap`
  shorthand or `0`), the fill-order `Segmented`, then the rows of the key catalog
  (`KeyRows`, section `grid`): `breakBefore` and `cutMarks`. After the last of
  those the focus goes to the section's first control. The grid itself needs only
  `repeat`.

## Placement tab — the char_grid grid

`char_grid` has a content and a decoration tab, but `hasBorderBox` is false
for it (it takes no `borderStyle`): its `borderWidth` is the GRID RULING width (`0`
turns the ruling off), a different property under the same spelling, so the
border cluster's per-side model must not reach it. Its decoration tab carries
the glyphs' text keys, the fill and the opacity (`StyleSections`, which gets no
row for the two keys in `charGridInk.RULING_KEYS`);
the ruling stays here with the grid.

- `panel/charGrid.ts` — the pure read/write model. `readCharGrid` (a
  non-map `grid`, a container where a scalar belongs, or a throwing read
  all degrade to unset). `countOp`/`countStepOp` are NOT the shared
  `numberOp`: `CharGridSpec.chars_per_line`/`.lines` are REQUIRED,
  non-`Option` `usize`, so "empty clears the key" would author a template
  the engine cannot parse — empty, non-integer and outside the key's range in
  the key catalog all author NOTHING, and
  an empty count does not step.
  `gridLengthOp` keeps the optional keys' clear-on-empty (clearing
  `cellSize` is what returns it to the derived size) and writes the rest through
  `keyLengthOp`; `gridLengthStepOp` steps them, not past the range, and from its end where the
  length is outside it.
- `panel/CharGridSection.tsx` — the 「manuscript grid」 section, rendered
  in the PLACEMENT tab under the box fields (that is where an author goes
  to change how big the thing is, and for a char_grid `box.w` is not the
  control that does it). Counts step by one whole cell, never by the
  canvas grid; lengths step by the canvas grid. No field is a bare empty
  box — an unset cell side shows `auto` (derived), an unset gap shows `0`
  (the wire default). Under the lengths and under the ruling stand rows of the key
  catalog (`KeyRows`, sections `grid`: `writingMode`, and `ink`: `rubySize`,
  `kinsoku`). Capability-gated on `char_grid`. The INK half is a
  sibling component, not more lines here — see below. Its named-style
  picker used to sit at this section's foot, when the type had no
  decoration tab; it now lives in the decoration tab's Styles section like
  every other type's, so the item has one picker.
- `panel/charGridInk.ts` — the ruling model, split from
  `charGrid.ts` because it reads a different place on the wire: the ruling
  is a STYLE property (`style.borderWidth` / `style.borderColor`) a named
  style can also supply, not part of the item's `grid` map. Written against
  three engine facts, each read from the source and each deciding what an op
  may author: `push_grid_rects` takes `grid_border.unwrap_or(0.5)` and
  returns early on `width <= 0.0`, so an ABSENT key is a 0.5pt ruling and an
  explicit `0` is none; the width is a scalar or a per-side map's TOP side and
  own-before-named by key PRESENCE, which `uniformBorder.ts` (see the form-marks
  section) works out; and `authored()` consults `styleNames`
  (later name wins) then the item's own style and NOTHING below — no
  defaults, no inheritance — so a control here must not badge an effective
  value from anywhere else. An over-cap width (the `borderWidth` range, 1000)
  authors nothing rather than a value the engine answers with a diagnostic
  and ignores. **Empty CLEARS the width**: an absent key IS the documented
  default, so clearing returns the ruling to it, and without that an
  authored width could never be undone except by retyping `0.5`.
- `panel/CharGridInkFields.tsx` — the ruling's two controls. The width is a
  `NumericComboField` whose rows carry a SAMPLE (a rule at that width) and a
  NOTE, which is how `0` becomes a labelled "no ruling" choice instead of a magic
  number an author has to know to type. The ruling
  colour is the shared `ColorSwatchPicker` plus `ui/SwatchValueLabel`,
  which is what says WHICH colour is set while the popover is closed.
  The CHARACTERS' ink (`style.color`, a different property from the ruling
  colour here) and their face/weight/size are on the decoration tab's Text
  section, not in this cluster. The format toolbar
  still offers nothing for this type (`readToolbar` keys off
  `hasBorderBox`).
- `panel/NumericComboField.tsx` — type a value, or open the ▼ and pick a
  common one; the word-processor font-size box, shaped like `FormatPicker`.
  NOT a `StepperField` with a menu: stepping walks a value you already have,
  while this reaches one you cannot spell — a field has either, never both.
  Typing commits on blur, a row commits on click, both through one callback,
  and neither commits when the value did not change. Enter commits by
  blurring and is guarded on `isComposing`, or an IME confirming a
  conversion would write a half-composed value. The input reseeds on every
  commit so a value the model REFUSED does not linger as though accepted.
  The caller owns what empty means, because that differs per key.

## Decoration tab — borders + fill

The border cluster is five pure modules; the write side depends on the
read side, never the reverse.

- `panel/borderSides.ts` — a value given PER SIDE: `SIDES` (the engine's
  map order), `Side`/`SideMap`, and the primitives every border module
  builds on (`uniform`/`allBlank`/`allEqual`/`sameSides`/`sparseMap`/
  `withSide`). No-import leaf.
- `panel/borderStyleChoices.ts` — `borderStyleChoices(capabilities)`: the line
  styles the pen offers (the catalog's `BorderStyleKind`,
  less the ones an older engine refuses, by `valueNeeds`).
- `panel/borderTypes.ts` — what a border IS: `hasBorderBox(type)` (the type
  takes `borderStyle` in the key catalog; false for the THREE insertable types whose stroke is not a border box — `line` and the two form
  marks), `borderEditorKeys(capabilities)` (the style keys the
  border editor edits on this engine, the corners aside; `BorderPen` offers its
  line types by it), the editor-local `Pen`, the
  resolved `BorderProp`/`BorderView`/`RadiusView`.
  The vocabulary the panel and the toolbar share.
- `panel/borderModel.ts` — what the DOCUMENT says: the non-inherited
  cascade (own > named styles; hostile registry names own-property
  guarded) + the scalar-or-per-side parse. `readBorder` (effective
  per-side state + origin + the below-own cascade), `hasAnyBorder`, and
  the cascade primitives `borderRadius` reuses.
- `panel/borderOps.ts` — what an edge click or preset AUTHORS:
  `edgeOps` (an edge exactly matching the pen clears; anything else
  takes it) / `presetOps` (all-sides / none) over a wire layer that writes the
  item's OWN keys in the SIMPLEST form — all-equal → scalar, partial →
  a non-blank-sides-only map, own-already-a-map → per-side leaf ops, so
  untouched sides stay byte-exact; an all-blank WIDTH over an inherited
  border authors an explicit `0` override.
- `panel/borderRadius.ts` — the `borderRadius` property end to end: one
  authored length through the same cascade (`readRadius`), and
  `radiusOps` keeping the authored form (`50%` round-trips; clearing a
  style-supplied radius authors an explicit `0`; one the key catalog's range or
  units rule out writes nothing: `keyLengthOp`), `radiusStepOps` its ▲▼ (the typed
  decimals kept, down to 0, a value past the range from its end; `[]` turns the
  button off).
- `panel/linePoints.ts` + `panel/LinePointsEditor.tsx` + `panel/PointField.tsx`
  — the line's
  GEOMETRY, which is its `from`/`to` endpoints rather than a box (a
  `box:` key on a line is an engine parse error, and
  `canvas/manipulate` refuses to drag one, so these four fields are the
  ONLY way to move a line). `readLinePoints` shows a value only if it
  could write it back; `linePointOps` writes what `lengthEntry` takes
  under the units and the range of the key in the catalog (`PointSpec.x` / `.y`:
  the last drawable position on each side) and REFUSES anything else — a coordinate endpoint's two
  axes are both required on the wire, so there is no key-removal state
  and an empty entry writes nothing — `PointField` takes that rejected entry
  back off the screen by reseeding after every committing blur, which is also
  why it does not consult the apply result: that reports ok and bumps the
  revision for `[]`. The ANCHORED arm
  (`{ item, edge?, offset? }`, capability `line.anchor`) is rendered from the WIRE
  — `isAnchored` reads whether the endpoint carries `item`, never a UI
  mode flag, so an externally-authored document displays honestly — and
  `lineArmOps` switches arms in ONE transactional op list (one undo step,
  never the mixed shape the engine rejects), dropping only the keys the
  document actually carries because removing an absent key refuses the
  whole batch. Both anchored values PICK from closed sets — the five edge
  keywords, and the document's items through `panel/AnchorTargetSelect.tsx`
  (shared with the ellipse; an unnamed target is named in the same batch).
  The attach control renders whenever `line.anchor` is on, DISABLED with its
  reason when nothing can be named. An endpoint's `item` is read and written
  under the name field's own rule (`ids/idEdit` `isIdText`), exact and never
  trimmed, so a name in any script reads back and re-picks. Attaching
  picks its target in the same action: switching first would write
  `item: ''` and the line would vanish before the user chose anything.
- `panel/lineOffset.ts` + `panel/LineOffsetFields.tsx` — an ANCHORED
  endpoint's `offset: { x, y }`, as two `StepperField`s under its row
  (rendered only when the wire carries `item`: an offset without it is a
  parse error, so nothing here writes to a coordinate endpoint). The wire
  takes bare pt NUMBERS only — a unit or numeric string fails the parse and
  refuses the whole document — so a commit writes a number, refuses a unit,
  exponent or sign-only entry, and the field carries no mm/cm/in hint and a
  decimal keypad. The catalog states no range for a shift: the engine caps the
  point it lands on, not the shift. Zero is the normal form of absence: an empty, `0` or `-0`
  entry removes the axis, and the last axis removes `offset` (never
  `offset: {}`). The reader keeps a present-but-unreadable value (`"2mm"`,
  `offset: 5`) apart from absent so it can be shown and replaced; a bare
  `offset:` is NOT one of them — the engine reads it as no shift, and an axis is
  written under it. Any other non-map offset is replaced whole in one batch on
  the first write.
  A numeral `canvas/lengths.plainNumeral` cannot spell is refused. ▲▼ step by
  the canvas grid (1pt when off) through the same builder, so a step onto 0 removes too.
- `panel/BorderEditor.tsx` — the Excel-style border editor shared by the
  decoration tab + toolbar popover; keyed by path at each host so the pen
  resets on selection change. The SHELL only: pen state, the
  `style.border.sides` / `style.borderRadius` gates (no `radius` prop = no corner
  field, for a host with a row for it and for a table, which draws none), the
  all-sides/none presets, and the ONE `applyAll` per action (one undo step). Its
  clusters:
  - `panel/BorderDiagram.tsx` — the 96×64 paper diagram: per-edge SVG
    painting the effective line (real dash pattern, a second offset
    stroke for `double`, a faint dotted placeholder when off) + the four
    hit buttons (a 10% wash on hover — the edges ARE the control, and a
    5% one was invisible on paper this light). The paper is a FIXED tint
    (`#f0eee9`) rather than a token, for the reason `styles.css` gives
    for the canvas grid and margin guide: it previews an engine-rendered
    page, which is white in either scheme, so an authored colour must
    read against white here exactly as it will there. It is a step down
    from the near-white it was, and wears the hairline `border-border`
    ring every other control does — at `#fcfcfa` it was indistinguishable
    from light chrome and the brightest object in the panel in dark. It also
    casts the page's own `--sj-paper-shadow`, so it says "sheet" by depth
    rather than by brightness: a fresh reader shown both schemes called the
    same box too loud in dark and hard to find at all in light.
    It also carries the named-style/table notes and the `?` holding the
    WHOLE explanation — that an edge is clickable, and that the order is
    pen-then-edges. There is no always-visible hint line (it was folded in
    to give a cramped panel its line back), so this popover is the only
    place the edge-click affordance is stated. It lives HERE rather than
    at the section heading so all three hosts of the editor carry it —
    decoration tab, canvas context menu, format toolbar. It reports WHICH
    edge was clicked (`onEdge`); it knows nothing about ops.
  - `panel/BorderPen.tsx` — the pen row (width stepper / colour /
    line-style select) and the two line-style capability gates. The width a
    typed entry or a ▲▼ click sets is `panel/penWidth.ts`'s. Editor
    state only — nothing here writes the document. All three columns are
    top-aligned and take the SAME `FIELD_LABEL`: the row used to bottom-align
    them while only the stepper carried its own `mb-2`, and only the stepper's
    label went through the shared class, so the three labels sat on different
    baselines (pinned by a test).
  - `panel/BorderRadiusField.tsx` — the corner-rounding field: commits
    through `radiusOps` (authored unit preserved) and steps only on a
    bare numeral or an empty field. It takes the FULL row and carries
    `border.radiusHint` behind the stepper's `?`; as a paragraph beside a
    `w-32` field the sentence wrapped to four lines and orphaned its own
    list of accepted units. The BODY is the same `border.radiusHint` string —
    the wording did not change — behind a `help.borderRadius.title` the
    trigger needs so its accessible name differs from the field's own label
    one element away (repeat it and a by-name query matches two elements,
    and a screen reader says the words twice).

## The hyperlink (`link: { url }`)

The wire carries `link` on THREE structs — `TextItem`, `ImageItem` and `Span` —
so on the panel's vocabulary it is TWO item types plus a rich-text fragment.
All three now have a surface: the item-level pair through `LinkField.tsx`, the
fragment through `SpansSection.tsx`'s per-fragment field. `qr_code` and
`char_grid` are separate structs and take none. `render-png` still paints no
annotation, so the preview itself shows nothing — but the box index now carries
a per-placement `linked` flag, which the canvas overlay draws as a chain badge
beside the item's ink (`canvas/linkBadge.ts` + `OverlayShapes`'
`LinkBadgeLayer`). So the canvas answers "which ITEMS carry a link"; these
fields remain the only place the URL itself is readable, and the only surface
that answers it per FRAGMENT.

- `panel/linkModel.ts` — the READ side plus the two pure predicates.
  Which item types take a link is the key catalog's (`itemKeyFacts(type,
  'link')`: `text`/`image`). `LINK_CAPABILITY` (`link.url` — an older
  engine parse-REJECTS the key, so the field is capability-gated the way
  `VisibilitySection` is). `readLinkUrl` degrades a hostile `link` to `''`
  (`Link.url` is required, so `link: {}` is a parse error rather than a link
  the panel is hiding). `linkUrlProblem` mirrors
  `engine/layout/src/engine/link.rs::check_link_url` — trim (`trimLinkUrl`:
  the JS `trim` set plus U+0085, so Rust's `str::trim` leaves the value the
  panel writes unchanged; `linkOps`/`spanLinkOps` write that value), the
  2048-**BYTE** cap, Cc control characters, the `http`/`https`/`mailto`/`tel`
  allowlist under ASCII-only case folding, then any non-ASCII character
  (`notAscii`), a `URI_EXCLUDED` character, the space included
  (`invalidCharacter`), and an `@` in the `http`/`https` authority
  (`userinfo`) — with ONE branch that is not in the engine and is the
  load-bearing one: **a URL containing `{` is always passed through**,
  because `resolve_link` interpolates before it gates and all TEN bundled
  examples that author a link interpolate it, none carrying a scheme of its
  own (the eleventh `link: { url:` in `examples/` is a literal inside the
  showcase's code panel, not an authored link).
  `linkWire.test.ts` derives the allowlist, the cap, the `URI_EXCLUDED` set,
  the gate ORDER and the carrier set from the Rust rather than restating
  them (it does not check how `http_authority` splits the authority); the
  one list it restates is Unicode White_Space, because link.rs calls
  `str::trim` without spelling the list out (a case checks link.rs still
  calls `str::trim`).
  `spliceAt` normalises an input's `number | null` selection bounds.
- `panel/linkOps.ts` — the WRITE side. `linkWireOps` has no presence flag and
  does not need one: the changed-check runs first, so the `removeKey` arm is
  reached only when the CURRENT url is non-empty, which can only have come from
  a `link.url` the document carries — a presence flag beside that guard would
  have an arm nothing can reach. (The check compares the typed URL with the
  STORED url as stored, untrimmed, so a stored URL that starts or ends with a
  character Rust does not trim, such as U+FEFF, is replaced when the user types
  the URL without that character.) `linkCommitOps` pairs that write with
  `text/declCommit`'s shared `declarationBatch`, handing it `linkSurfaceNames`
  (the item's `text:` + spans) — NOT `otherSurfaceNames`, which returns the URL
  being edited and omits the text.
- `panel/LinkUrlField.tsx` — the control ITSELF, shared by both surfaces. It
  does NOT use the shared `TextField`: clicking the insert menu is a blur, and
  `TextField` would commit the half-typed URL and remount the input, destroying
  the caret the insertion needs. So the commit decision asks WHERE focus went
  first (into the field's own menu row = not a commit), the `text/TextEditor`
  shape — and it lives on the WRAPPER, never the input: focus moving input →
  button is correctly not a commit, but then the input never blurs again, and a
  handler on it would strand the typed value for good. The input element is
  STATE rather than a ref, so the menu renders only once it exists and the pick
  handler closes over something non-null. A refused URL authors nothing and says
  why; an empty batch is never dispatched, because `applyAll([])` reports ok and
  bumps the revision. `id`, `label`, `insertLabel` and `otherNames` are all
  per-HOST, because two of these on one surface must answer to different
  accessible names and carry different DOM ids.
- `panel/LinkField.tsx` — the ITEM-level host of that control, rendered from
  `ItemPanel`'s content tab as a SIBLING of `ContentSection` (that section
  routes by early return, so an `image` never reaches its bottom). What is left
  here is the two gates and the `linkSurfaceNames` wiring.

## Ruby (`ruby:` / `rubySize` on a text item)

- `panel/rubyModel.ts` (pure) — the read and the write builders. READ keeps
  ABSENT apart from UNREADABLE: a present non-list `ruby` is `unreadable`
  (cleared by `clearRubyOp`), an entry the engine cannot parse (not a map, a
  missing or non-string side, or any other key — `RubyPair` is
  `deny_unknown_fields`) is a row with `readable: false` so later indices stay
  true. WRITE returns `null` rather than author
  what the engine skips with a warning: an empty side, a side over
  `maxRubyChars()` (counted in code points like Rust's `chars().count()`),
  an entry past `maxRubyEntries()`; both come from the key catalog. `addRubyOp` creates the list
  (`putValue`) or appends (`insertItem` — listed order is the match order);
  `editRubyOp` is ONE targeted `setScalar` on `ruby[i]`, so siblings keep their
  bytes and comments; `removeRubyOp` takes the key with the last entry. Also `RubyRowsContext`, the rows' input bundle.
  `rubyWire.test.ts` (node env) reads how a side is counted, the two `TextItem` fields, the
  `text.ruby` capability and the length grammar from the engine source.
- `panel/RubySection.tsx` — the content-tab section (see `ItemPanel` for why a
  sibling): gates on type `text` (the only struct with `ruby`) + capability
  `text.ruby`; a fixed sentence that readings never push lines apart and that
  the FIRST line's readings stick out of the box (naming the line-height and
  padding fields by their label keys); the rows, or an unreadable list's clear button; the length
  refusal's message; the size as a row of the key catalog (`KeyRows`, section
  `ruby`). On an engine without `text.ruby` only that row is left, and only while
  the document sets the size: its value and the ×, after which the focus goes to
  the tab's first field.
- `panel/RubyRows.tsx` — one row per entry: two uncommitted-until-blur inputs
  keyed by value + reseed nonce (a refused commit puts the value back),
  Enter blurs outside an IME composition, emptying is refused (the row's own
  button removes); an unreadable entry shows as such with its remove button.
- `panel/RubyAddRow.tsx` — the add row: a DRAFT in component state (never in
  the document until both sides are filled and the button or Enter asks), no
  blur handler at all, so leaving an input keeps the draft; disabled at the
  cap with the reason. Owns `ENTRY_INPUT`, shared with the rows.

## The text circle (`mark:` on a text item)

- `panel/textMarkModel.ts` (pure) — the read and the write builders for
  `TextMark` (`engine/core/src/template/marks.rs`: `data` / `padding` /
  `styleNames` / `style`, every one optional, `deny_unknown_fields`). READ keeps
  ABSENT (no key, or `null` — serde's `None`) apart from UNREADABLE (any other
  non-map, cleared by `clearTextMarkOp`); a map's presence is `readMark` at
  `<item>.mark` (`static` → always, `bound` → bound); a present `padding` that
  reads as nothing is `paddingUnreadable`. WRITE: `textMarkPresenceOps` is one
  batch per switch — on is `putValue mark {}` (or `{ data: { key: '' } }`), off
  removes the whole mark, and a bind/unbind over an existing map is
  `bindMarkOps` / `unbindMarkOps` at `<item>.mark`, so unbinding leaves
  `mark: {}` (`removeKey` prunes the maps its `keys` name, never the one at its
  `path`). `markPaddingOp` writes a non-negative length (a bare number as a
  NUMBER) and refuses a sign itself (user decision — the engine shrinks the oval
  into the glyphs); `keyLengthOp` refuses garbage and an absolute length past the
  key's range, where the engine would silently draw the default; a
  `padding: null` reads as unset (serde's `None`), not unreadable; `%`/`em`/`rem` all resolve against the text's own
  font size in `pad_pt`, so a percentage is safe here, unlike `rubySize`.
  `textMarkWire.test.ts` (node env) reads the four fields, the one `mark` on
  `TextItem`, the `text.mark` capability, `DEFAULT_PAD_EM`, `pad_pt`'s basis,
  and the unit list `parse_length_text`
  reports in its error message, from the engine source.
- `panel/TextMarkSection.tsx` — the content-tab section, a sibling after the
  ruby one (the user placed everything in ONE section, content tab): gates on
  type `text` + capability `text.mark`; an unreadable mark gets a sentence and
  its clear button and nothing else; otherwise the none/always/bound select, the
  bound arm (`MarkBindingFields` at `<item>.mark`), and — only while the mark is
  a map, because every op inside it addresses `<item>.mark` and the document
  refuses an op over an absent path — the clearance (`NumericComboField`,
  the engine's default from the key catalog named in the placeholder, refusal in its hint), the
  rows of the circle's style (`panel/TextMarkRows.tsx`: `styleRows` with `part:
  'mark'`, one list in the order of the decoration tab, a key of no section last)
  and `StyleNamesPicker` at `<item>.mark`. Never
  `keys: ['mark', …]` from the item: unticking the last named style that way
  would prune `mark: {}` — the always-drawn circle — with it. A vertical block
  draws no circle (`vertical_text_unsupported`), so while the mark is present
  and the effective `writingMode` is `vertical_rl` it shows
  `panel/MarkVerticalNote.tsx`, the sentence the vertical-text section of a text
  shows too.
- `panel/MarkBindingFields.tsx` — the BOUND arm of any `MarkBinding`
  (`FieldPicker` + `ValueControl` + the document-scope note, with the stale-
  `equals` and scope reconciliation of `repointMarkOps`), taking the map that
  carries `data:` — the item for a form mark, `<item>.mark` for a text — and the
  value's label. `MarkSection` and `TextMarkSection` both mount it.

## Inline rich text (`spans:`)

`spans` takes PRECEDENCE over `text`/`data` when non-empty
(`engine/core/src/template/items.rs`), so the content tab's text/data pair was
editing a key the engine ignores for such an item — and authoring one makes the
document report `span_content_conflict`. `ContentSection` therefore routes a
`text` item with `view.hasSpans` to its own section instead, keyed by path so
the selected fragment resets with the selection.

`spans:` are CREATED on the canvas, not here: a plain static text opens the flow
surface too, and the first mark converts it (`panel/spanConversion.ts`).

- `panel/spanConversion.ts` — creating `spans:` from a plain `text:` item.
  `flowSeed` decides what a double-click opens (flow surface for a spans item;
  for a plain static text when the engine declares `text.spans`, plus
  `style.writingMode.surfaces` for a vertical block; else the plain editor).
  `plainFlowCommitOps`: nothing marked → the plain `text:` write (an unchanged
  edit authors nothing); anything marked → ONE batch of `putValue spans` + a
  presence-guarded `text:` removal + the declaration batch, leaving `bindings:`,
  `ruby:`, `mark:`, `link:` and the block style where they are.
  `combineOffered` gates the per-fragment tate-chu-yoko toggle.
  Which capabilities vertical spans and that toggle need is the catalog's answer
  (`surfaceNeeds`: `writingMode` of a text with spans, `textCombineUpright` of a
  span).
- `panel/conversionCauses.ts` — `conversionCauses` names what the engine
  treats differently once an item holds spans (`shrink` / `ellipsis` — the item's one `textOverflow` value, where the
  catalog's `inertValues` of a text with spans lists it →
  `span_overflow_unsupported`; `hanging` where
  the key's `styleKeyCondition` does not hold for a text with spans in this direction).

- `panel/spansModel.ts` — the READ side. `narrowSpans` degrades every hostile
  shape (non-array `spans`, a non-map entry, a non-string `text`/`url`, a
  non-map `link`) to "unset" rather than throwing. The one thing that does NOT
  degrade is `SpanView.index`: it is the WIRE position the write addresses, so
  a skipped entry leaves a GAP rather than renumbering its neighbours — and the
  gap is load-bearing on the write side too, since a plan then has fewer entries
  than the sequence has elements (`panel/spanOps` counts positions in wire slots
  for exactly this reason). It also carries `styleNames` and the `metrics`, the
  panel's half of a fragment's style, and a bound fragment's `format` /
  `placeholder` / `dataScope` (the same `Binding` an item's `data:` is).
  `bound` is the presence of a `data:` map, not a non-empty key — an emptied
  key stays bound (and keeps its picker), as `itemView`'s `hasData` does.
  `maxSpans()` is the key catalog's; it bounds the DISPLAY only.
- `panel/spanWire.ts` — one fragment's MARKS as wire keys. A mark that is OFF
  authors a REMOVAL, not the engine's explicit `normal`/`none` keyword (minimal
  wire), and every removal is presence-guarded — `removeKey` on an absent key
  fails and `applyAll` then discards the whole batch. What a split copies onto
  the new half is three narrowed pieces: `inheritedKeys` (`styleNames`/`link`),
  `inheritedStyle` (`INHERITED_STYLE_KEYS` — fontSize, fontFamily,
  letterSpacing: the span-honoured keys — the key catalog's `Span`
  `x-shojiku-style-keys` — minus `MARK_KEYS` and the combine key, pinned
  against the committed catalog by `spanWire.inert.test.ts`), and
  `inheritedBinding` (a BOUND run's
  format/placeholder/scope from a source bound to the same key — a defence: no
  measured edit re-inserts a bound fragment). `spanOps.insertValue` lays the
  run's marks over the inherited metrics in ONE `style:` map. Tate-chu-yoko is the
  fifth mark and is compared as a TOKEN (`combineOps`): an untouched
  `{digits: N}` or unreadable value is never rewritten; `all` is a scalar, a
  digits token a `{digits: N}` map (`putValue`), an unreadable token writes
  nothing (`textCombine.combineWire`).
- `panel/spanOps.ts` — a run plan → ONE batch, and the ORDER is the whole
  subtlety: updates first (they address original indices), then removals
  DESCENDING, then inserts ASCENDING against a SIMULATED sequence. The
  simulation is what makes a malformed entry harmless: it is invisible to the
  plan and very much present in the file.
- `panel/spanLinkOps.ts` — the WRITE side, composed from the two existing
  halves rather than branching either, because they address DIFFERENT nodes:
  the `link:` write lands on `<item>.spans[i]` and the declarations it may
  reference live in the ITEM's `bindings:`. `clearIgnoredContentOps` is the
  presence-GUARDED removal of the `text:`/`data:` such an item still carries —
  unguarded, a `removeKey` for an absent key returns `key_not_found` and
  `applyAll` discards the whole batch silently.
- `panel/SpansSection.tsx` — master-detail: a row per fragment (its content, and
  a link mark for the ones that carry one) over ONE `LinkUrlField` for the
  selected row. Not a field per fragment: the largest bundled example holds
  eighteen, and N fields would be N controls answering to one accessible name
  in a ~255px column.
  A fragment's TEXT and its MARKS are NOT edited here — those are the FLOW
  surface's (`text/SpansFlowEditor`, on the canvas), where a selection can point
  at them. What is left is everything a selection cannot point at, and
  `panel/SpanInspector.tsx` is that: the METRIC style keys, `styleNames:`, and a
  bound fragment's binding (atomic in the flow — deletable, not retypable).
- `panel/SpanInspector.tsx` — the per-fragment inspector described above. A
  bound fragment mounts `BoundContent` (`contentBound.tsx`) aimed at
  `<item>.spans[i]` — key picker (with the document-scope section inside a row
  scope), format, blank placeholder — every label scoped "… for fragment N".
  A size or family is written by `typographyOps`'s `spanMetricOp`.
  Its metric list is `spansModel`'s `SPAN_METRIC_KEYS` intersected with
  `styleFieldSpecs`'s registry, by FILTER rather than lookup-or-throw: the first
  cut threw at module scope for a key the registry lacks and took 29 unrelated
  suites down at import time. `letterSpacing` is the key in question — the
  engine allows it per span and the item panel has a row for it, but the registry the inspector draws from has no
  entry for it, so a fragment has no control yet (a split still keeps an
  authored value — `spanWire.inheritedStyle`). Every commit is changed-checked,
  because `applyPanelOp` takes `Op | null` precisely so the caller decides
  whether a write is owed.
- The declaration name set is the THIRD member of the family in
  `text/declModel.ts` (`spanLinkSurfaceNames`), and neither sibling is usable:
  each omits one of the item's own two surfaces and each includes the span URL
  being edited. It is uncapped, unlike the display list above.

## The two form marks (`ellipse` / `checkbox`)

Their surfaces are split the way the wire is: the PRESENCE is content (the
engine says so — "a mark's *presence* is content"), the outline is decoration,
and the anchor is placement. All three are their own modules rather than
arms of the existing ones, because a mark's paint is not a border box and its
presence is not a text binding.

- `panel/markModel.ts` — the READ side of `data:` / `checked:`. `data:` is the
  SAME `{ key, equals?, scope? }` predicate `visible:` uses (`visibility.rs`
  says so: "no second grammar"), so `valueFormFor` is re-exported rather than
  restated. Unlike `readVisible` it never returns `null` — every mark HAS a
  presence, so the section always has something true to show; a non-map `data`
  reads as the STATIC form, since there is no row to edit and the engine's
  parse error is the honest report. `hasChecked` is separate from `checked`
  because an absent key and an authored `false` are different documents and
  the ops must not remove one that is not there; `conflict` reports a document
  carrying BOTH (the wire calls them mutually exclusive, the engine warns and
  `data:` wins).
- `panel/markOps.ts` — the WRITE side. Every mode switch drops the other key in
  the SAME batch, so the document is never in the shape the wire forbids and it
  is one undo step; unset never serializes (unticking REMOVES `checked` rather
  than writing `false`); an unchanged pick returns `[]`, so re-picking authors
  nothing and mints no undo step. `repointMarkOps` reconciles a stale `equals`
  and the scope into the same batch, exactly as `visibilityOps` does.
- `panel/MarkSection.tsx` — the content tab for both types: ONE control with
  three states for a checkbox and two for an ellipse (the difference is only
  that a checkbox's static form can be ticked), plus `MarkBindingFields` for the
  bound arm (shared with the text circle). Takes the house `props` + `chips` shape
  (`BoundContent`/`ImageContent`), so `ContentSection`'s route is one element.
- The outline is on the decoration tab: `StyleSections` draws the rows of the
  keys a mark takes (fill, `borderWidth`, `borderColor`, opacity). It has no
  picture of a border, since THREE of the four things `BorderEditor` authors do
  not reach a shape: a per-side map reduces to its top side
  (`shape_border_sides_ignored`), and `borderRadius` and `borderStyle` draw
  nothing (`border_radius_ignored`, `shape_style_ignored`). A document that has
  them shows a row with their value and the ×. `marks.test.tsx` and
  `shapeRows.test.tsx` drive it.
- `panel/uniformBorder.ts` — how the engine reads the border of a `char_grid`,
  whose ruling is one line and not four bands (`push_grid_rects`). `topSide` (a
  scalar outright, else a per-side map's TOP side — reading through the generic
  cascade would flatten a map to unset and report a set ruling as blank) +
  `resolveUniform` (own value of ANY shape wins by key PRESENCE, then the named
  styles, later name winning; nothing below). What an absent key means is the
  caller's, `charGridInk.ts`.
- `panel/ellipseAnchor.ts` + `panel/EllipseAnchorField.tsx` — the `anchor:`
  that turns a free-floating oval into "circle this answer". Attaching PICKS
  its target in the same action (switching first would write `anchor: ''`,
  which resolves to no item and the oval would vanish before the user chose
  anything) and DROPS `box.x`/`box.y` in the same batch — the engine stops
  reading them, and `canvas/manipulate` already refuses to drag an anchored
  ellipse for that reason. Only the coordinates the document carries are
  dropped: removing an absent key refuses the whole batch. `anchorHidesCoords`
  is what `OwnPlacement` consults to withhold the two coordinate fields, and it
  is deliberately NOT capability-gated — `EllipseItem` is
  `deny_unknown_fields`, so an engine that does not know `anchor:` REJECTS the
  document rather than ignoring the key. The capability (`ellipse.anchor`)
  gates the OFFER to attach and never the reading of a file that already is
  (the `line.anchor` rule). Targets come from `AnchorTargetSelect`, as the
  line's do; the row stays visible and disabled with its reason when the
  document has no item an oval can circle.
- `panel/useAnchorTargets.ts` + `panel/AnchorTargetSelect.tsx` — the ONE
  target list both anchor pickers render. The hook reads the document's id
  namespace (`ids/idIndex`, memoized on `revision`) and `ids/anchorTargets`'
  candidates for the picking item — never the preview's box index, so the list
  needs no render and includes unnamed items. The select keys options by PATH
  (`p:<path>`; an authored value outside the list is a verbatim `v:<id>`
  option, display-clipped by `anchorLabel`, value exact), groups them by
  section once there is more than one, shows the prompt only while nothing is
  chosen, marks a verbatim value NO holder carries with `panel.anchor.missing`
  (never on a partial namespace, which cannot prove it), and hands the caller
  `pickTarget`'s `{id, ops}` — the naming ops run first in the caller's one
  batch. Option TEXT is `panel/anchorOptions.ts` (`optionTexts`): the layer
  tree's label with the kind (`label (kind)`, the LABEL clipped, never the
  kind), else the kind alone, and options that would read the same numbered in
  document order (`panel.anchor.ordinal`).
- `panel/AutoNamedNote.tsx` — `useAutoNamed` + `AutoNamedNote`: after a pick
  that NAMED its target, a one-line `role="status"` note gives the name, shown
  only while that slot (the ellipse's anchor, a line end) still names it and
  only for the item it was picked on — an undo, a re-pick, or selecting another
  item forgets it (reset during render on a path change), so coming back does
  not bring it back.
- `panel/OwnPlacement.tsx` — the item's own placement at the top of the placement
  tab: heading with its `?`, the auto⇄fixed segment or the caption, the ellipse's
  anchor, `BoxAxisGrid`; on an engine that takes no `box` on the item (a table
  without `table.box`), `NoEffectValues` or one line in their place. `BoxSection` composes it with the parent's card, the
  sections below and the item's child layout.
- `panel/BoxAxisGrid.tsx` — the four box fields and which of them the placement
  kind makes read-only, split out of `BoxSection.tsx` when the anchor control
  pushed it past the per-file budget. Carries the `noCoords` case (withhold x
  and y entirely — an anchored ellipse's position is not its box) and the
  `flat` case (authored-only, no resolved seeding).

- `panel/boxTarget.ts` (pure) — the boxes as the rows and the fields made by hand
  address them (`BoxTarget`, a `KeyTarget`): `boxTarget(path, type)` with the `needs`
  of `itemKeyFacts`, so its keys ask for the capability of the `box` too;
  `boxTargetAt(read, path)` for an item whose type is in the document or a frame;
  `regionTarget(path)`, the body's. `takesObject` / `takesKey` (`engineSupport.ts`) ask
  the capabilities.
  `removeBoxKeyOp(box, ...keys)` removes a key; whether the emptied `box` goes too is
  designer-core's rule (`removeKey`, `keyOps.ts`), the same for every op.
- `panel/noEffectValues.ts` (pure) + `panel/NoEffectValues.tsx` — the values of a
  `box` that have no field where the item stands: `noEffectKeys` (a key the engine
  lacks, those of the child layout included, or a padding with nothing to inset) and
  `noEffectSides` (the sides a table directly in a flowing body does not use), one
  `NoEffectRow` each with its ×.

## Panel model + field widgets

- `panel/itemView.ts` — the READ side: `readItemView` → `ItemView`
  (incl. `dataScope`, `hasSrc` — key presence, apart from the
  display `src`), the `display` narrowing,
  `registryNames`, `BOX_AXES`, `imageSourceSummary` (format + KiB — the
  raw `src` never reaches a field). Also the ONE home for the two BOXLESS
  sets, which answer different questions and are deliberately different
  sizes. **`BOXLESS_TYPES`** (`line`/`page_break`) is the CANVAS/placement
  set: `placementModel`'s classifier, `canvas/manipulate`'s `noBox` refusal
  and `insert/bandPlacement`'s band-placement branch read it. It stays at two
  because its `noBox` arm short-circuits before the reorder classification, so
  admitting the repeaters would take canvas drag-reordering away from two
  types that have it in a flow body. **`takesNoBox(type)`** is the WIRE truth
  — the four item types without a `box` in the key catalog (`line`,
  `page_break`, `repeat`, `repeat_flow`) — because a box written on any of them
  is a `deny_unknown_fields` parse error. Its mirror, **`requiresBox(type)`**
  (`rect`: the one item invalid without its box), is read by `insert/wrap`,
  which must not delete a box it emptied. **`takesStyleNames(type)`** is the
  other wire gate, read by `StyleSection` before it mounts the named-style
  picker: a `line` has a decoration tab and no such key, and one tick there
  stopped the whole document parsing. All three read `itemKeyFacts`. And the ONE home for
  **`MARK_TYPES`**
  (`ellipse`/`checkbox` — the two form marks): they share a wire family,
  a presence predicate, and a paint rule that is emphatically NOT the
  border box's, so `ItemPanel`'s content and decoration gates, the
  content router, the decoration tab and `bandPlaced`'s full-width
  exemption all read this instead of spelling the pair out.
- `panel/styleFieldSpecs.ts` — the style keys the panel edits, as data
  (`STYLE_FIELDS`: widget kind + enum options read from the engine's key
  catalog). A leaf shared by item
  panel / defaults / registry / capture / format toolbar.
- `panel/formatModel.ts` — `formatOptions`: the bound field's DECLARED
  variants first (`declared`, from `PickerOption.displayFormats`; see
  `declaredFormatOptions.ts`), then registry names, then
  **the catalog's own variants for the bound type** (`catalogVariants`),
  then the closed builtin spellings per display type (localized labels);
  own-property-guarded; currency variants capability-gated. **Every
  SAMPLE comes from the engine's format catalog** — the hand-written
  table this module used to own is gone, because a sample the GUI
  computed could drift from what the page shows. The catalog is now a
  NAME source too, for the pack/builtin half only: a locale pack's own
  vocabulary (`wareki` on a ja date binding) was previously unreachable
  from an item panel, because a curated table here cannot know what a
  pack declares. Registry rows are excluded from that union on purpose —
  for those the catalog stays a pure FILTER over the document's list, so
  it can still never add a row for an entry the document does not
  declare. `default` is left out of the union (the empty state already
  means "no pick"). `FormatOption.dropsTime` rides through from the
  catalog. A row the catalog did NOT describe reports false, with one
  knowable exception the criterion depends on: the curated `date` override on
  a `datetime` field re-types the value to a date, which has no time, so it is
  marked without asking anyone (`overrideDropsTime`). Where the bound type is
  unresolved nothing knows a time exists to lose, and the mark stays off. **The
  registry half is
  type-filtered through that same catalog** (`pickableRegistry`): a
  `formats:` entry declares a KIND, and the engine lists it under a type
  only where the two agree, so a date pattern is no longer offered on a
  money field (where the pick warns) or on a text one, where a field with no
  declared `enum` labels ignores it SILENTLY — that arm has no variants of its
  own (a labelled field does warn). The DOCUMENT's list is
  what gets walked and the catalog only says yes or no, so a catalog can
  never add a name the document does not declare; `origin` is read too, so
  a `formats:` entry legally spelled `symbol` shows on a CURRENCY binding as
  the builtin row it really is there (`money.rs` matches that name without
  consulting the registry), while on a date binding the same entry is the
  registry reference it really is there. Two states have nothing to filter
  with and keep the full list: no catalog, and an unresolved field type (types
  come from `definitions`, so a document without them resolves none).
  Typing stays open either way — the picker's input is free text, so
  narrowing what is OFFERED never rewrites what is AUTHORED. Also
  `variantOptions` (a `defaults.formats` row's vocabulary — the catalog's
  own list for that type, MINUS `default`, which the picker's leading
  clear-the-key row already offers), `isFixedType` (the engine's answer to
  "does this type have a real choice") and `variantSamples`. The engine
  stays the validator. A TEXT field offers NO builtin either (naming
  `date` on one overrides the type and the engine then fails to parse the
  value as a date — that is an error, not a format), so wherever the engine
  answered its picker is empty and the spelling is typed; with no catalog it
  still lists the document's names, as the paragraph above says.
- `panel/declaredFormatOptions.ts` — what a field's declared variants change in
  `formatOptions`: `declaredRows` (origin `declared` — so their own heading —
  only when the engine answered, unheaded like every other row without a
  catalog; no row for an empty id; the author's `label` shown verbatim as
  `FormatOption.label`, else the chrome label for a known spelling or a
  labelled type name, else the bare id; sample and `dropsTime` from the catalog when it
  lists that spelling for the bound type, none otherwise — a declared id the
  engine does not list is still offered) and `allowedUnder`, the engine's
  `unknown_format` predicate mirrored from `validate/bindings.rs` (declared
  id, type name, registry name, the money formats on currency/number; the
  `value` escape is not mirrored because the picker never offers it). Once a
  list exists, every later row it fails leaves the list — the pick would be
  an ERROR that refuses the render. One `seen` set dedupes across all four
  sources. Pinned against the engine in `integration/wasm.test.ts` (every
  offered row validates clean, every dropped one is refused).
- `panel/formatCatalogReads.ts` — the catalog lookups `formatOptions` needs,
  split out of `formatModel.ts` for the line budget. NOT a shared seam, and
  the entry says so because the name invites the assumption: every export has
  exactly one caller. The document-defaults side (`variantOptions` /
  `isFixedType` / `variantSamples`) reads the catalog with its own inline
  `types.find(…)` and cannot route through here without importing
  `FormatOption` back and making the pair circular. `sampleFor` (a
  spelling that names a TYPE is an override, so its sample is that type's
  own `default` rendering; anything else is a variant OF the bound type),
  `resolvedType` (the `symbol`/`name`-on-a-number coercion, mirrored from
  `format.rs`), `pickableRegistry` (the document's list, FILTERED by the
  catalog), `catalogVariants` (the catalog's pack/builtin variants as a
  NAME source, registry rows and `default` excluded) and `originOf`. Every
  lookup walks real ARRAYS — a spelling can be a document-derived registry
  name, so `constructor`/`__proto__` must never resolve to an inherited
  value.
- `panel/formatLabels.ts` — pure: wire spelling → chrome-catalog key for
  the KNOWN variants, and origin → group-heading key. A closed
  own-property-guarded table, never an interpolated
  `format.label.${spelling}`: a registry name is document-derived. A
  spelling the table does not carry displays as its BARE WIRE SPELLING
  (user decision), which is how a newer locale pack's variant and every
  author-defined name are shown.
- `panel/FormatOptionList.tsx` — the rows inside a format picker's
  popover, shared by the binding-level picker and the defaults rows. Its
  one job beyond rendering is the ORIGIN GROUPING: a heading above each
  run of options, so a document's own `formats:` entry is visibly a
  different KIND from a locale variant (only the former breaks on
  rename). A heading appears where the origin CHANGES (the first row
  counts as a change, so a single-origin list carries just the one heading)
  and only when the engine answered — the `declared` heading
  (「このデータ項目の書式」) included, though the GUI reads those rows itself. A row's `label` (a declared variant's own words) wins over its
  `labelKey`. A row whose
  variant the engine marks `dropsTime` carries the date-only chip
  (`format.dropsTime`) in the panel's existing neutral badge idiom: the
  pick is honoured and warns about nothing, the sample shows the RESULT
  but not that anything was lost, and the picker is the last place the
  loss can be read.
- `panel/StringListField.tsx` — the metadata list rows. Each row is its own
  `ListEntryInput` so the reseed hook has a fixed home (the rows are a
  variable-length map): `metaListOp` TRIMS, so `"  alpaca  "` over `alpaca`
  authors the same list and only the nonce can clear the padding.
- `panel/useReseedKey.ts` — `[key, reseed]` for an uncontrolled
  commit-on-blur input: the committed value plus a reseed nonce, with the
  nonce LEADING so `<nonce>#<value>` has an unambiguous split point (a
  trailing counter lets `("20#1", 0)` and `("20", 1)` collide and silently skip
  a reseed). Read the panel-wide posture above for when a field bumps it.
- `panel/model.ts` — the WRITE side: `applyPanelOp` (the shared dispatch
  guard) + op builders `keyLengthOp` (a typed length held to the range and the
  units the key catalog states for a key, `null` when refused: the builder for a
  length a hand-made control writes) / `lengthOp` (writes what was typed) /
  `numberOp`/`plainTextOp` (item-scoped
  or root-addressed)/`bindingKeyOp`/`bindingPickOps` (a document pick
  authors `data.scope: document` — the only spelling the GUI writes; a
  row pick clears it only when present)/`formatOp`/`placeholderOp`/
  `stepValueOp` (one ▲▼ click, held to the `bounds` the caller gives and started
  by `boundedStart`), and `stepNumeral` (a bare numeral moved by a signed step,
  rounded at the larger decimal count of the two and spelled by
  `canvas/lengths.plainNumeral`; `null` when it cannot move or be spelled).
- `panel/contentSwitch.ts` — `switchContentOps`, the text ⇄ data switch as one
  batch. It CARRIES the binding across: a text of one expression becomes that
  `data:`, a `data:` becomes `{key:format}` text, and what the text cannot say
  (placeholder, `scope: document` out of a row, a key or format outside the
  grammar) goes to the item's `bindings:` and comes back from it. Which name
  the text uses, a declaration already there or a new one, is
  `text/declMint.ts`'s `planReference`. Only mixed text (`{customer.name} 様`)
  is dropped, and `ContentSection` keeps it for the way back. When the document
  refuses the batch, `ContentSection` says so under the select until the
  document changes or another item is selected, except for `aliased`, which
  the strip above the page reports (`hooks/useEditNotice`).
- `panel/imageSourceOps.ts` — an image's source switch as pure plans:
  `imageSourceMode` (the same `hasData` the arms branch on, so both keys read
  as bound), `imageToDataOps`/`imageToFixedOps`, and `planImageSwitch` →
  `ops` (apply now), `restore` (a remembered `src`, written by the host after
  the size gate) or `pick` (no `src` to be had — the host opens the picker).
  Every plan leaves exactly one of `src`/`data` (both or neither is a
  validation error that refuses the render) and lands as one `applyAll`.
  `ImageMemory` is what the switches dropped for ONE path (the `src`, and the
  binding's key + scope — not its format/placeholder, which an image ignores);
  `ContentSection` holds it beside the text pair's dropped text, because
  selecting an item of another type unmounts `ImageContent`. Both memories
  are keyed by PATH, so `ContentSection` drops them on any committed change
  `keepsItemPaths` rejects — an op that can move an item (insert, remove,
  move, duplicate, a renamed or replaced map) or an undo/redo, which restores
  a snapshot — rather than offer one item's content to whatever now sits at
  its old path.
- `panel/styleNamesOps.ts` — the `styleNames` LIST edits every named-style
  checklist authors and the toolbar's style picker toggles: `styleNamesOp(path,
  names, keys = ['styleNames'])` (an empty list REMOVES the key; `keys` names a
  table band's slot — `header`/`row` `styleNames`, `row.alternateStyleNames` —
  which are map keys under the table, not paths) and `toggleStyleName`. Split
  from `model.ts` as its own concern: a list of references, not a leaf.
- `panel/fields.tsx` — the base widgets: `Field` (label wrapper),
  `LabelAbove` (the label above a control, tied by `htmlFor` and not by
  wrapping; the block owns the bottom margin so none lands inside the control's
  row; an optional `help` is a SIBLING of the label, since nested in the
  `<label>` it would join the input's accessible name and hand its clicks to the
  input), `TextInput` (the text box alone) and `TextField` (it under
  `LabelAbove`), and
  **`SideButtonInput`** (an input BESIDE a button — the pickers' ▼:
  `items-stretch` gives the button the input's
  height. The house shape, `StepperInput`'s ▲▼ row; the button itself wears
  `PICKER_TOGGLE_FLUSH` — `PICKER_TOGGLE` plus the squared left corners and
  `border-l-0` that make it flush, paired with a `rounded-r-none` input.
  **The flush pair is its OWN constant, and that is the point**: flushness
  belongs to the PAIRING, not to the toggle. `PICKER_TOGGLE` has a fourth call
  site with no input beside it (`FormatDefaultRow`'s row ▼, alone in a `gap-2`
  row of text spans), and baking the flush classes into the shared constant drew
  that one as a three-sided open box — green through every gate, since nothing
  in the repo reads CSS. `DefaultsFormatFields.test.tsx` pins it detached.
  **The panel's one rule for a button beside an input, stated in `fields.tsx`
  and pinned from both sides: a button that is PART of the control is flush; a
  button that ACTS ON THE ROW is detached.** `StringListField`'s trash is the
  second kind and keeps its `gap-1` — a destructive row action welded to an
  input reads as belonging to it, which is what makes it easy to press by
  mistake), **`FieldGroup`** (the same row WITHOUT the `<label>` — a `<label>`
  forwards every click inside it to its implicit control, and a
  contenteditable is not labelable, so the text field's label reached
  past the editor to the insert-a-field button beside it: clicking the
  text pressed that button instead of placing a caret),
  and, in `panel/unitBadge.tsx`,
  `UnitBadge` + `unitIsImplicit`/`badgeText` (the implicit
  `pt` badge shows only while the text is a bare numeral) and
  `showsUnitHint` — whether the field invites ANOTHER unit, which is
  OPT-IN per site because the WIRE decides. Among the fields that carry it:
  box coordinates, corner radius, column width in BOTH the form and the
  sheet, per-side page margins, flex/grid gap, char-grid cell size + line gap,
  `fontSize` on both style surfaces, the padding/margin sides, the size bounds,
  and letter spacing (whose bubble names `em`, not `cm`: its own
  `panel.field.letterSpacing.units`); several deliberately do NOT, each
  for its own reason — a band's height and the two custom PAGE dimensions
  among them (the page cluster states its unit in the `<select>` one cell
  away), and three whose reason is worth spelling out: the border PEN's width is `borderWidth`, `number (pt)` in the
  wire and dropped by its own commit guard; the UNIFORM margin cannot hold
  `25mm` because the WIRE refuses it there (`uniformMarginOp` takes a bare
  numeral, and a unit under `page.margin` is an engine parse error) — the field
  is an ordinary text input like every other stepper, so nothing in the browser
  stops the typing; and a unitless ratio (`lineHeight`) has no badge to hang it
  on. The
  bubble rides the input's WRAPPER, not the badge — the badge is
  `pointer-events-none` and cannot be hovered. Every site but one reaches it
  through the shared fields' `unitHint` prop;
  `TableTextCells`'s `ColumnWidthCell` renders its own input and its own
  `UnitBadge`, so a sweep for the `unit=` PROP does not see it — it was
  missed exactly that way, and it writes the same `lengthOp(path,
  ['width'])` as the column form. A widget-shaped sweep missed it a SECOND
  time over the reseed nonce, for the same reason: both sheet cells now carry
  their own `useReseedKey`, because their caller keys them by a value that a
  normalising commit does not move. Its text is deliberately
  TERSE (`mm, cm, in too`): a sentence needed 325px and a bubble is bounded at
  `max-w-64` (256px), so it was the only truncating tooltip in the Designer.
  The figure this used to cite — 123px of usable width on a LEFT-column field,
  before the panel column's `overflow-y: auto` cut the rest — is no longer the
  bound: a bubble now anchors to the side that fits, so the width available to
  it is its own cap rather than its distance to the nearest clipping edge.
  The TERSENESS still stands on the cap, and on the bubble's job. The bubble sits beside the `pt`
  badge, so naming alternatives is its whole job; `em`, `rem`, `%` and the
  caveats (`%` resolves against a different axis per field and drops with
  `percent_of_auto` under an auto-height parent) live in the glossary's
  `units` term and in `border.radiusHint`, which have room for them.
- `panel/stepperNames.test.ts` — the node-env source GATE over the stepper
  labels (`<StepperField` and `<StepperInput`), in the shape `ui/chromeConvention` set. The ▲▼ accessible name is
  built FROM the field's label (`stepper.increment` takes `{field}`), which
  makes the label an a11y surface: it must be catalog text, never a document
  value. The rule the walker enforces is "a `t(…)` call, or a bare parameter the
  component was handed" — the second covers `BoxAxisField`'s `label` and
  `CustomSizeFields`' `dimension(field, label)`, whose own call sites pass
  `t(…)`. Carries a positive control, because a sweep asserting an EMPTY list
  passes when the matcher accepts everything.
- `panel/valueInEffect.ts` (pure) — `valueInEffect(effective, initial)` →
  `{ value, source, bySide }`: what removing the item's own value leaves, and the place in
  the document that made it (`style` with its name / `header` / `row` / `table` /
  `container` / `document`; `null` for a value of the engine or one that cannot
  be told); `sourceOf(effective)` is the place alone; `cascadeOr` / `withInitial`
  put the engine's initial value under a resolved one. `panel/sourceName.ts` is
  the place in words, shared with the toolbar's tooltip, and `sourceText`, the
  sentence with what the field cannot show: the value as written (`unread`), or
  that each side has its own (`bySide`); the source line and a closed section
  (`styleSectionSummary`) say the same one.
  `panel/SourceLine.tsx` draws the source: a
  button to the document settings for a style and the defaults
  (`DefaultsSection`, `hooks/useDocViews.ts`), text for the others.
  `panel/UnsetNote.tsx` — what is said under an unset field: the placeholder's
  value as a hidden description (not every screen reader reads a placeholder)
  and the `SourceLine`; `hasUnsetNote` tells whether there is anything to say, `hasVisibleNote`
  whether one can see it. `panel/UnsetField.tsx` puts that note under a
  hand-made field and describes the control with it. Suite:
  `itemValueSources.test.tsx`, through the real panel.
- **A field = a label layout + an input component that draws no label.** The
  layout ties the two by id: `StepperInput`, `TextInput`, `FieldPickerInput` and
  `FormatPickerInput` and `CheckInput` take a required `id`; `SelectInput` an
  optional one (`SelectField` wraps it in the `<label>`); `ColorValue` names
  its own button with `label`. All take
  `describedBy`, the id of the element that describes them (a `ui/PanelRow` group
  describes itself, so its controls leave it out). `StepperField`, `TextField`, `SelectField`,
  `FieldPicker` and `FormatPicker` are those inputs with the
  label above; the catalog-driven section puts the inputs in `ui/PanelRow`.
  `panel/labellessInputs.test.tsx`: what each input draws in each
  state.
- `panel/StepperInput.tsx` (+ `panel/StepperField.tsx`, it under `LabelAbove`
  with the optional `?`) — length/number input + ▲▼, the numeric primitive
  both the property panel and the document-settings page reach for (one step op
  per click = one undo step; the column sits FLUSH against the input — no gap,
  the input's right corners squared, the column pulled back a pixel so the pair
  shares ONE border — because a spinner separated from its field reads as two
  controls, which is what macOS/HIG and the gdoc numeric box both avoid; a commit-on-blur changed-guard that reseeds the input
  from the document after every committing blur, so anything the commit did
  not take is snapped back; the nonce rides the INNER input, never this component,
  because remounting the widget between the ▲'s mousedown and mouseup
  destroys the button mid-click; optional `tag`
  suffix badge; no key-repeat — an
  op remounts the panel body). **Each button NAMES its field** —
  `stepper.increment`/`.decrement` take a `{field}` ICU arg fed the label —
  because one view renders several steppers (the placement tab maps x/y/w/h;
  page setup in custom mode renders three) and a bare "Increase" repeated
  leaves a screen reader with identical controls. Two OPT-IN slots: the field's
  `help` — the slot
  `NumericComboField` already had, so the panel has ONE shape for "this field
  needs a sentence"; and the input's `inputMode`, withheld by default because most call
  sites take length strings a decimal keypad cannot type, passed only where the
  WIRE refuses units (the three page-setup numerals). `canStep` is one answer for both
  buttons or one for each `dir`, for a field whose range ends. `stepHint` is the
  bubble shown while NEITHER can step, and the CALLER owns the string: only it knows which
  unsteppable state the field is in (a relative unit, empty, garbage, a
  count below 1), so a message naming `%`/`em` would be a lie over the
  others. The bubble rides the ▲▼ COLUMN, not the buttons — a disabled
  button is an unreliable hover target.
- `panel/choiceFields.tsx` — the choice widgets: `SelectField` (`SelectInput`
  is the select alone) +
  `CheckboxList` (controlled, commit-on-CHANGE) vs `ComboField`
  (free-text + datalist, uncontrolled commit-on-blur). `CheckboxList`
  names its `<fieldset>` by `aria-label` rather than leaving it to the
  legend: a fieldset is otherwise named by its legend's whole SUBTREE, so
  the optional `help` node it renders there would fold its own accessible
  name into the group's.
- `panel/StyleNamesPicker.tsx` — the named-style multi-select, as one leaf
  over `CheckboxList`, mounted by the decoration tab's Styles section
  (`styleNamesSection`) and nowhere else for a non-table item. Options are the registry's names UNION the ones
  the item already carries, so a name deleted from the registry still
  renders ticked and can be removed; a plain OWN-VALUE read, with no
  cascade and no source line, because `authored()` looks nowhere else.
- `panel/pickerModel.ts` — pure binding-picker model: `bindingScopeFor`
  (the enclosing row scope; unparseable → document scope),
  `pickerOptions` (rows with live sample values via `sampleValueFor`,
  own-property-guarded, carrying the field's `displayFormats` through for
  the format picker), `filterOptions` (plain includes, never a
  RegExp), `scopeAuthorable` (the ONE home for the `binding.scope`
  capability — gates OFFERING/AUTHORING, never reading).
- `panel/FieldPicker.tsx` — the `data.key` editor (`FieldPickerInput`): the closed control
  (free entry + a FLUSH ▼ toggle), the offer derivation and what a pick
  COMMITS. `panel/BoundFieldLine.tsx` is the line UNDER it — split out when the
  file hit the line budget — carrying `BoundField`: the document-scope badge
  when the binding carries one, and the bound key's name / localized type /
  live sample (the popover row's three facts shown WITHOUT opening it, absent
  for a key no offer matches). The badge moved there from between the input and
  the ▼: those two are one control now and share one border, and a rounded
  accent pill can be flush against neither. Row-scoped pickers split
  row/document sections (free entry never re-scopes). Typed entry remounts
  the input after its commit (`useReseedKey`), so a commit the caller
  refuses puts the input back on the value. `panel/PickerPopover.tsx` — the open popover, shared
  with the chip editor's field menus (`text/FieldMenuButton`) so the two
  surfaces cannot drift into two looks: search, the three offer states,
  the rows (label / key / localized type / sample / document badge) and
  the optional `onCreateField` tail (workshop mode, document scope only;
  the chip menus pass none). A pick hands back the OPTION, not just its
  key — every consumer needs the row's label/sample anyway.
- `panel/FormatPicker.tsx` — the `data.format` editor (`FormatPickerInput`): free entry +
  popover of `formatOptions` rendered through `FormatOptionList`; shown
  only once a data key is picked.

## The router + per-item tabs

- `panel/CellPanel.tsx` — the panel for a selection with no `type:` of its
  own. Neither a table COLUMN, a header GROUP, a header/footer BAND nor a
  sub-template FRAME (a grid's `cell:`, a card's `item:`, a column's
  `cell:`) is an item, but selecting one (a canvas click on a cell, a
  layer-tree click on a band) hands over its structural path, so this
  routes to the form for what was actually clicked and falls through to
  the unsupported card when the path resolves to none of them. A sibling router to
  `PropertyPanel`, not a section: the sections all take `ItemPanelProps`,
  and a cell has no `ItemView` to build one from. The BAND arm is tried
  first — an exact two-segment string match, no document read.
- `panel/frameModel.ts` (pure) — `frameOf(read, path)`: which of the three
  sub-template frames a path is — `cell` (`…items[n].cell` under a
  `repeat`), `card` (`…items[n].item` under a `repeat_flow`),
  `columnCell` (`…columns[n].cell`) — with the owner to jump back to. The
  owner's TYPE decides, not the key's spelling (a `cell:` under a container
  is not a frame); non-maps and a throwing read answer `null`.
- `panel/FrameForm.tsx` — `CellPanel`'s frame arm: a heading by kind, the
  "every cell/card/row uses this frame" line, a column cell's note (the
  lines between cells are the table's; `cellPadding` does not reach a
  container cell), then the ordinary path-generic fields pointed at the
  frame — `EdgeFields` (padding, `FRAME_PADDING_RULES`) and `FrameStyleFields` —
  and the jump back to the owner.
  The padding is capability-gated (a set one is then in `NoEffectValues`); the frame's NAME
  (`ItemIdField`, first) is not — the engine reads a frame's `id` everywhere.
  A repeat cell or a card then gets `FrameLayoutSection.tsx`: its size
  (`BoxAxisField` w/h with an "Auto" placeholder and an always-visible line
  saying what empty means for that kind — shown whatever the arrangement; a
  hostile `box.type` withholds only the layout controls) and the container
  `LayoutSection` pointed at the frame path; a column cell gets neither (the
  table sizes it).
- `panel/FrameStyleFields.tsx` — the style of a frame: `StylePlaceRows` over its
  `styleRows`, with `ItemBorder` as the picture. A source below a row opens the document
  settings (`onNavigateDefaults`, handed down from `PropertyPanel`).
- `panel/StylePlaceRows.tsx` — the rows of a style in a form without sections (a frame,
  each of a table's rows, a named style, `defaults.style`): the usual ones first
  (`usualFirst`), then the picture where the place has one, and the others in
  `SchemaDisclosure`. A row says in its `?` what its key does there
  (`styleWords.withPlaceHelp`). After the × of a last usual row the focus goes to the first
  control under it, to the first row where there is none, and to `fallbackFocus` where no
  row is left.
- `panel/styleSurfaces.ts` (pure) — which text-and-box control a type is
  offered. Whether a type takes a style key is the engine's key catalog's
  answer (`surfaceFields` for the types drawn as rows, else `itemTakesStyle`), read by
  `overflowKeyOf` here. The catalog also
  answers `opacityDecorationOnly(type)` (`decorationOnly`: a QR code and a
  container fade only their own fill and border) and
  `paddingOffered(type, capabilities)` (the type has a `box` and not
  `ignoresPadding`, which rect and the marks have; with `box.padding`). `TEXT_INHERIT_TYPES`
  (container) is the types whose text keys only reach what they hold. Plus `openingSection`, and
  `sectionHelpKey(id, type)`, the `?` of a section of the tab (the text of a
  list, a container and a table, the typesetting of the last two, the overflow of the type's key, the opacity's, that a check mark is painted in the border color, and where the
  lines of manuscript paper are set), and `sectionHelp(t, id, type)`, its text.
  `controlsByType.test.tsx` spells out the decoration tab's labelled controls for
  the twelve item types that have one (colour rows aside; of a table, its text
  section), so a key the engine adds to a type changes that list;
  `keyCatalog.test.ts` holds that set against the catalog.
- `panel/engineDefaults.ts` (pure) — what an unset style key means, read from
  the key catalog: `engineDefault(key, type?)` (the root initial value, or the
  item type's own: a table's middle-aligned cells, a form mark's 1 pt outline, a
  char_grid's ruling; designer-core's `itemStyleInitial` decides which),
  `surfaceDefault(surface, key)` (the same for any place a style is written),
  `engineStyleDefaults()` (every inherited field but the
  host-derived `fontFamily`) and `buildStyleFloor`. A control that writes
  nothing for the default asks it too (`toolbar/wire`'s alignments, the border
  pen). The keys of
  every other shape are asked by shape and key: `shapeDefault(shape, key)` (the
  display text) and `shapeFlag(shape, key)` (a switch). Where
  a field's placeholder and its ▲▼ both need the value, they ask the same
  function (`tableSettingsModel`'s `defaultRowMinHeight()`).
  `unsetValues.test.tsx` spells out what each empty field shows and where its
  first ▲ goes; `engineShapes.test.tsx` replaces the catalog reads and checks
  that the fields follow.
- `panel/engineSupport.ts` (pure) — `supports(capabilities, needs)`: whether
  the engine declares every capability in a list that designer-core's
  `styleKeyNeeds` / `surfaceNeeds` / `keyNeeds` / `valueNeeds` read from the key catalog;
  `takesObject(target, capabilities)` and `takesKey(target, key, capabilities)`: whether it
  takes the object of a `KeyTarget` (a `box`), and a key in it, which needs what the
  object needs too; and
  `offeredValues(capabilities, choice)`: the values of a named choice that the
  engine takes, which the pickers below are made from. A
  gate on one whole control still names its capability itself
  (`hasCapability`).
- `panel/valueChoices.ts` (pure) — which values of a choice the engine takes,
  for the values that came later than their key; the capability of each is the
  catalog's (`valueNeeds`): `fitChoices`
  (`cover`/`none`), `combinedDecorationOffered` (an underline and a
  strikethrough at once; the catalog section and the inline editor ask it) and `baselineOffered` (`alignItems: baseline`; that only a
  row offers it is `AlignRow`'s). The line styles are `borderStyleChoices.ts`, the
  tokens of `textCombineUpright` `textCombine.combineOptions`.
  `engineSupport.test.ts` spells out, for each item type, a text with spans, a
  span and an unknown type, what these functions and `styleSurfaces` /
  `spanConversion` and the rows of the typesetting keys (`testkit/typesetting.ts`) offer with every capability, with none
  and with each one missing. It calls no table, so it holds whatever they read.
  `engineReads.test.tsx` replaces the catalog reads and checks that they follow.
- `panel/engineBounds.ts` (pure) — the range the key catalog gives stroke
  widths, `borderWidthBounds()`, and `capped(value, bounds)`; and the most a key
  takes: `mostItems`, `mostEntries`, `mostCharacters` and `mostCells` (`Infinity` where the
  catalog states none). `engineLimits.test.tsx` changes one limit of the catalog
  at a time and types at it in every editor that holds a value to one.
- `panel/charGridText.ts` (pure) — `charGridVertical` (the grid's own
  `writingMode` field). `styleLabels.verticalOptionLabel` names `textAlign`
  top/middle/bottom for a vertical grid. What a grid inherits is the catalog's
  order alone.
- `panel/typographyOps.ts` (pure) — what the size fields write:
  `sizeStepOp` (▲▼ of a table band's), `spanMetricOp` (a text fragment's size, through `keyLengthOp`,
  or family).
- `panel/styleTab.ts` (pure) — the decoration tab of an item, before
  it is drawn: `styleTab(i18n, props)` → the rows (`styleRows`), one section per style
  section of the surface (`sectionsFor`) that has a row or the picture of the border,
  each with what it says while closed, and the fields in no section. Of a table that is
  its own style, without the fill. The picture needs the capability of the item's `style`,
  as each row does (`pictureKeys`, the keys it edits, which have no row).
- `panel/StyleSectionBody.tsx` — what one section holds: the fill's row, the picture of the
  border where the section has it, and the other rows, with where the focus goes after an ×
  (`PanelSection.headingAt` names the heading). `StyleSections` and
  `TableDecorationSections` draw it.
- `panel/StyleSections.tsx` — draws `styleTab` of an item other than a table: each section, then
  the named styles, then `SchemaDisclosure` for a key in no section. The fill section of a
  border box (`hasBorderBox`) has the fill, `ItemBorder` (`borderEditorKeys` are its
  keys, so they get no row), then the corners. Of a char_grid the fill is alone
  there. After the × of the fill
  the focus goes to the first row under the picture; after that of a last row, to
  the heading of the section, of the one that took its place, or of the last one
  where none follows (a line has no named styles). A text's typesetting section ends
  with `MarkVerticalNote`.
- `panel/styleSectionSummary.ts` (pure) — what such a section says while closed:
  `closedSummary` over its rows and over the words it has for some of the keys
  (`textParts` of `itemSectionSummaries.ts`; an opacity, a choice and the decoration
  lines are in the words of their row, `valueWords.valueWords`). Those words
  are made from a value that a control of the key could show; any other value is
  named as its row names it ("Color red" for a `red` that has no effect, not "Text
  red"). Words of no row: "Border on", where the picture of the border is, and for the
  one outline of a line or a form mark a named style's value and the source of a value
  by side. `wholeStyleParts` is the words for a style that is in one section as a whole
  (a table's rows). Where the picture shows a value it has no words for (`borderWidth: abc`, a color
  without a width), the section has none, not "Not set".
- `panel/ItemSectionList.tsx` — `ItemSection`, one section as data, and a list of
  them drawn as `PanelSection`s,
  the one `openingSection` names open first. `panel/styleNamesSection.tsx` — the
  named styles' section, for a type that takes `styleNames`.
- `panel/ItemBorder.tsx` — `BorderEditor` under the word 「枠線」 over an item's own
  keys, or a frame's. The corners are a row beside it.
- `panel/PanelColorRow.tsx` — `ColorValue`, a swatch and its words, value in / value out: the
  catalog section's colour widget and `ruleInputs.SwatchRow`'s; `unreadColor`, a value
  they cannot show.
- `panel/styleCondition.ts` (pure) — `conditionHolds(condition, vertical)`: whether
  the direction of a text meets a key's catalog condition (`vertical: undefined`
  meets all), and `verticalIn(cascade)`, that direction: the cascade's
  `writingMode`, `undefined` where a layer this Designer does not know may give it.
- `panel/textCombine.ts` (pure) — `textCombineUpright` as one token a select works in:
  `combineOptions(capabilities)` (the tokens an engine takes, by the catalog's
  `valueNeeds`), `combineToken` (`{ digits: N }` → `digitsN`;
  absent is unset, and any other PRESENT shape the engine cannot parse is
  `UNREADABLE_COMBINE`) and `combineWire` (a
  token → the wire value, `null` for the unset and the unreadable one). The catalog
  section's `TextCombineUpright` editor and a fragment's marks (`spanWire`) use it. The
  other typesetting keys are plain choices of the catalog; the rows of all six, on every
  type that takes one, are `typesettingRows.test.tsx`'s.
- `panel/textLookOps.ts` (pure) — `opacityPercent` (the 0..1 alpha as the percentage a
  field shows) and `fractionFromPercent` (a typed percentage back), which the catalog section's
  `percent` control uses, `steppedOpacity`, and `toggledDecoration` (one decoration
  checkbox's next value, the catalog section's `TextDecoration` editor).
- `panel/edgeModel.ts` (pure) + `panel/edgeOps.ts` (pure) — `box.padding` /
  `box.margin` as an all-sides number plus four verbatim sides (`readEdge` →
  none/uniform/perSide/other), and what a field authors: a leaf op on one side
  of a map (siblings byte-exact), a ONE-batch `putValue` expanding the
  all-sides number into a map of the sides the engine uses there, the all-sides
  number over any form; empty clears a side, the last side clears the key. The
  ranges and the units of the number and of a side are the catalog's
  (`uniformBounds`, `sideBounds`, `sideUnits`). `EdgeRules` carries what the place
  decides: the sides the engine uses, and `auto` only on the sides `edgeRules.ts`
  offers, on an engine with `margin.auto` — `autoSides(placement)`: flow body
  left/right, an unpinned container child every side, else none; `horizontalOnly`: a
  flow-body table uses left/right only.
- `panel/EdgeFields.tsx` — the editor: an all-sides stepper (withheld for a
  flow-body table) and a 2×2 of sides; an `auto`-capable side is a
  `NumericComboField` with an **Auto** row, an authored `auto` the placement
  cannot use is shown with a line NAMING the side(s) that count as 0. Sides step in their
  own absolute unit, in the range (`edgeModel.steppedEdge` over `boundedStart` and
  `canvas/lengths.stepLength`);
  a relative one gets the `stepper.relativeUnit` hint.
- `panel/SpacingSection.tsx` — the placement tab's **Spacing** (padding on
  the types `styleSurfaces.paddingOffered` names, margin) section, gated on
  `box.padding`/`box.margin`. What is set and has no field ends it (`NoEffectValues`),
  so it is there while either is offered or set; `BoxSection` mounts it, and the next.
- `panel/SizeLimitsSection.tsx` — its **Size limits** section: the rows of the four
  limits of the `box` (`SectionKeyRows`), ▲▼ by the canvas grid. It is there while
  one of them has a row, so on an engine without `box.minmax` only for the ones that
  are set.
- `panel/boxKeyRows.ts` (pure) — which rows of the `box` stand where:
  `sizeLimitRows(target, horizontalOnly)` does not offer the two heights to a
  flow-body table. The keys the engine has added since are not in it: `BoxSection`
  draws them last, in `KeyRows` with a title of its own.
- `panel/closedSummary.ts` (pure) — what a section with rows says while closed, made
  from the rows: `closedSummary(i18n, rows, parts, empty)` joins `saidParts`: the words of
  `parts`, then each set row (`setRows`) that no part with words names, as the row says it
  (`valueWords.settingWord`), or for a value the row cannot show its label and why in
  short (`schema/unshown.ts`; over words in `parts` of that key). So a value with a row is
  never left out, and no sentence is in it. The chips of a rule are made of `saidParts` too.
- `panel/summaryPart.ts` (pure) — `SummaryPart`, the words of ONE key made from that
  key's own value (`ownPart`), or words without a `key` for what no row says
  (`KeyPart` always has one);
  `unshown` marks those that say why the value cannot be shown.
- `panel/BandForm.tsx` — the form a band opens: the rows of the key catalog
  (`KeyRows` on the shape `Band`), its section `band` (`repeat`, `height`, a plain
  number of points) and then the keys in no section. The ONLY surface that edits
  them. A band that is no map has no rows, so it keeps its name and its delete
  button: a row never creates a band. Ends
  with `BandDelete.tsx`: one `removeKey ['sections', band]` (one undo brings
  the band back whole) and the selection cleared — at once for an empty band,
  behind a Modal stating the item count otherwise. The band's own button, not
  the Delete key: every list-entry delete path is unchanged.
- `panel/bodyModel.ts` (pure) — the flowing body: `bodyMode`,
  `leftBehindOps` (the keys of the body that only the kind it leaves has, by the
  key catalog's shapes `Body.flow` and `Body.absolute`; the engine refuses them in
  the other kind, so both switches remove them),
  `toAbsoluteOps` (fresh geometry required; pins each boxed child at its page-1 border rect
  − margin origin − its own margin, rebases each unanchored line, and
  DELETES the children that start after page 1 — an absolute body draws
  every item on its one page, so they would land on top of page 1; it
  COUNTS everything that changes for the confirm (`AbsoluteLoss`): those
  deletions, children that continue past page 1, children the preview did
  not draw (hidden under the sample data) or whose position cannot be written
  (kept, at the top of page 1),
  `repeat`/`repeat_flow`/`page_break`, and the tables whose
  `TABLE_PAGINATION_KEYS` it removes — they act only on a table directly in
  a flowing body). `'tooMany'` over `MAX_BATCH_OPS`, `null` without fresh
  geometry.
- `panel/bodyFlow.ts` (pure) — `toFlowOps`, the way back: the keys
  only an absolute body has removed (`leftBehindOps`), stable top-to-bottom reorder
  by y then x via `moveItem`, each `y` dropped, each line rebased to its top
  endpoint, and a region from `bodyRegion.topRegion` so the topmost child keeps its `y`
  instead of landing under a header band. `'tooMany'` over the cap.
- `panel/bodyLines.ts` (pure) — a `line` in the switch: its `from`/`to` are
  cursor-relative in a flow and margin-relative in an absolute body, so the
  switch rebases them (`linePinOps` by the preview's placed box, `lineFlowOps`
  by the top endpoint); an anchored line is absolutely placed in both and is
  left alone; `%`/em endpoints cannot be rebased and are counted. Values are
  written through `canvas/lengths.formatLength`; one it refuses writes nothing.
- `panel/bodyRegion.ts` (pure) — the body region is a WHOLE `BoxSpec` on the
  wire (x/y/w/h all required; a partial one is a parse error): `regionOps`
  completes a one-axis field edit with the whole-margin-box values
  (`REGION_DEFAULTS` 0/0/100%/100%) and removes the region once every axis
  is back at them; `topRegion` is the switch-back region — from the topmost
  child's `y` down to the footer band (the engine does not keep a flow out
  of the bands), `null` when the page height is not exact or the region height is not
  finite. `BODY_STEP_PT` is the step of the region's fields.
- `panel/BodyForm.tsx` — what `sections.body` opens (routed by
  `PropertyPanel` before the item arm, so the body never shows the name
  field — a body takes no `id:`): the flow / fixed-position `Segmented` (the
  other option disabled with a reason — no fresh preview yet, or too many
  items for one batch; a confirm listing only the changes that happen), the mode's hint, and for a flowing
  body `BodyRegionFields.tsx` (`gap`, a row of the key catalog (`KeyRows`, section
  `flow`), and the region's
  x/y/w/h through `BoxAxisField` with `complete` = `regionOps`, w/h
  placeholders `100%`, a hint saying empty = inside the margins). Last, on either
  kind of body, the keys with no place (`KeyRows` on `Body.flow` /
  `Body.absolute`); after a × with no row left the focus goes to the placement in
  use, since the other one can be disabled.
- `panel/PropertyPanel.tsx` — the thin router: the body → `BodyForm`, item → `ItemPanel`,
  anything with no `type:` of its own — and any table column, whose `type:`
  names its KIND, not an item's → `CellPanel` (which picks
  `BandForm` / `ColumnForm` / `GroupForm` / `FrameForm` / the unsupported
  card),
  none/ghost (`readSubject` null) → `NoSelectionCard`; the origin jump wires through
  Designer's `navigateDefaults`.
- `panel/NoSelectionCard.tsx` — the panel when the document is the subject
  (still filed under the historical `NoSelectionCard` name and
  `panel.noSelection.*` keys): the sentence naming its subject (the whole
  document — what the tree's root row marks too, never "nothing"; it claims
  nothing about what the card shows, so it holds when both facts are withheld,
  and nothing about items existing), the document's page and margin, and the
  open-document-settings CTA. `documentGlance(read)` is the pure half — both
  facts come from the readers `PageSetup` already uses (`readPageView` +
  `pageSummary`, `readMarginView`), so there is no second walk of the document,
  and each DECLINES rather than guesses: `pageSummary` is null for a size this
  build cannot name, and the margin is withheld for any wire form whose single
  value would be an invention (a scalar the reader normalises to the 25pt
  default is exactly that). A read that throws degrades to both null and the
  card disappears; a per-side value is carried verbatim in CSS order and
  `clip`ped. It deliberately does not fill the column — an empty state orients
  and offers, it does not pad.
- `panel/panelTabs.ts` — the panel's type→surface TABLE, framework-free:
  `PanelTab`, `applicableTabs` (content / decoration / placement, fixed
  order), `placementBody(type)` (`box` | `points` for `line` | `repeatGrid`
  for `repeat`) and `tabLessNoteKey(path)`. **The placement tab is withheld
  from BOX-LESS types** (`itemView.ts`'s `takesNoBox` — `line`,
  `page_break` and BOTH repeaters; all four wire structs are
  `deny_unknown_fields` and take no `box:`, so offering the box fields
  authored a parse error) UNLESS the type has its own placement editor:
  `line` gets its ENDPOINTS, `repeat` its GRID (`RepeatSection`, below).
  `repeat_flow` gets only its content tab (the data source). Exactly one wire
  type ends up with NO tab — `page_break`, which takes only `id` and
  `visible:` — and the suite walks the engine's `Item` enum to keep that true,
  which is what lets `ItemPanel` render the tab-less branch's note
  unconditionally.
- `panel/ItemPanel.tsx` — the content/decoration/placement tab SHELL only
  (renders `panelTabs`' answer; active tab clamped on type change).
  `VisibilitySection` renders OUTSIDE the tabs — it applies to every type, so
  it must not appear and disappear as the reader changes tab — and BELOW
  them, after the tab bodies (or after a single-tab body, or after the name
  field alone for the tab-less `page_break`). The page break earns a one-line note above the
  presence binding (`tabLessNoteKey` — `panel.pageBreak.note`, or
  `panel.pageBreak.noteFirst` at index 0, where the engine COLLAPSES the break
  and the general sentence would promise an effect the file does not have),
  because its empty panel is the whole item. The NAME field (`ItemIdField`,
  below) sits with `VisibilitySection` for the same reason — every type
  carries an `id` — and is never capability-gated, so no type's panel is ever
  empty (the old `panel.noEditable` placeholder was retired with it). The two
  FORM MARKS (`MARK_TYPES`) take ALL THREE: they are boxed, their
  presence is content, and their outline is decoration — reached through
  `isStyled` (`hasBorderBox`, or one of `line`, the marks and
  `char_grid`)
  rather than through the border set. Tab
  bodies live beside it. The CONTENT tab is four siblings, not one — the
  section, `LinkField.tsx` (self-gates on the catalog's `link`), `RubySection.tsx` and
  `TextMarkSection.tsx` (each self-gates on `text`, keyed by path) — because `ContentSection` routes by
  early return: an `image` never reaches its bottom, and a `spans` text leaves
  at the spans editor, so a field added INSIDE it would appear for plain `text`
  and silently not for the other carriers. Last on that tab, or above the name on
  a type without it, come the keys no control edits (`schema/KeyRows.tsx`).
  `ContentSection.tsx` (per-type
  routing ONLY — the plain-text surface is `contentText.tsx`
  (`TextContentField`), split out when the rich-text route left the router
  carrying more body than routing; the image's surface is `contentImage.tsx`
  (`ImageContent`: the text pair's content-source select, `fixed` ⇄ `data`
  through `imageSourceOps.ts`, then the source's own fields, then the shared
  `fit` row (`KeyRows`) on BOTH arms — the engine fits a bound image as it fits a fixed
  one — and no format/placeholder on the bound arm, since an image binding
  reads only its key), the page-number surface `contentParts.tsx`, the bound-mode half in `contentBound.tsx`
  (`BoundContent` — the data-key picker plus the two options that ride a
  binding, `format` and `placeholder`, aimed at a `BindingTarget` (path + the
  binding's current values, `panelHelpers.itemBindingTarget` for the item) so
  a rich-text fragment's inspector mounts the same component; `boundFormatRows`
  is the one format-row builder both use. Both live on the BINDING
  (`data.format`/`data.placeholder`), not at the item root, so every
  data-bound type takes them — a `char_grid` included, whose `data:` is the
  same `Binding` and whose content resolves through the same
  `resolve_content`)), `StyleSection.tsx` (a router: a table to
  `TableDecorationSections`, anything else to `StyleSections`),
  `BoxSection.tsx` (+`OwnPlacement.tsx`, +`boxFields.tsx`, whose axis writes are `boxOps.ts`,
  +`CharGridSection.tsx`,
  +`SpacingSection.tsx`, +`SizeLimitsSection.tsx`), or a type's own
  placement editor (`LinePointsEditor`, `RepeatSection`); shared prop contract in
  `itemPanelProps.ts` (`ItemPanelProps` + `hasCapability`); shared
  helpers in `panelHelpers.tsx` (`HelpfulHeading` over the `HelpTopic`
  vocabulary — `content`/`spans`/`style`/`placement`/`placementChild`/`ruby`/`textMark`, each value
  also the catalog SEGMENT `help.<topic>.title`/`.body`, so a topic is two
  strings rather than another branch; `FieldHelp` over the parallel
  `FieldHelpTopic` vocabulary — `rulingWidth`/`styleNames`/`link` — for the `?` on ONE field rather than a section heading,
  attached on the criterion that the field's NAME does not let a reader
  with little IT background infer what it does (`Cell size` is excluded
  by that criterion, not by oversight); `chipsFor`,
  `documentScopeCreateField`, `scopePickerProps` — which takes an optional
  `BindingTarget`, so the pick lands on a fragment while the row scope is still
  asked of its item) — no section imports
  another for a helper.
  - The static-text content field is the shared `text/TextEditor` chip
    editor over the SAME `text/chipContext.ts` context the canvas
    overlay uses; commit = `text/declModel` `commitOps` via `applyAll`.
    Its `onDraft` runs through that SAME `commitOps`, handing the ops up
    as `onTextDraft` (→ `usePreviewSession.setDraftOps`), so what the
    canvas shows while typing cannot drift from what blur will write — a
    staged chip's declaration included. Nothing is authored: the ops are
    applied to a throwaway document (`preview/draftTemplate`).
  - The placement tab composes PARENT-FIRST (`ParentContainerCard`, then the
    item's own placement, then a container's own `LayoutSection`). Its
    heading is a `HelpfulHeading` in BOTH arms (plain and classified), but
    WHICH FRAME it names follows the placement kind: `x`/`y` are an offset
    from the PARENT BOX ORIGIN (`docs/engine/box.md`), which is the margin
    box only for a band / absolute-body child and for a flow child's x —
    those get `placement` (the rectangle `canvas/marginGuide` outlines is
    literally where their numbers start, and the SHEET is what warns).
    A container child and a sub-template item measure from their container
    and are bounded by `child_overflow`, so they get `placementChild`,
    which names the container and explicitly disowns the drawn rectangle.
    One topic for all four would re-create the very misconception the guide
    exists to remove, one nesting level down. It is
    placement-mode-aware via a pure pair split by SOURCE OF TRUTH —
    `panel/placementModel.ts` reads/authors the DOCUMENT (so it stays
    correct when a render fails) and `panel/placementGeometry.ts` needs
    the render: `placementFor` classifies pinnable/flow/coordinate/plain
    from the document alone — a repeating sub-template is `plain`, asked
    through `tree/subTemplate`'s NARROW `insideSubTemplate` (the
    frame itself needs no widening here because it has no trailing index, so
    `tree/itemsPath`'s `ownerPathOf` answers `null` for it) — and
    `pinOps`/`unpinOps` write back exactly
    the `box.x`/`box.y` keys it reads as `pinned` (x+y in one batch;
    unpin removes only present keys), while `resolvePlacement` turns
    LAST-GOOD inspect boxes into display/pin values (displays stay
    stable across a render cycle; `geometry.fresh` gates only the PIN
    action) over `childMarginInset` (the engine ADDS a child margin when
    placing, so the pin math subtracts it; `%`/garbage margins disable
    the toggle). A pinnable
    child gets the auto⇄fixed `ui/Segmented` (native-radio segmented
    control); unset w/h seed resolved sizes into dimmed steppers.
  - The decoration tab of a non-table item is collapsible sections
    (`StyleSections`, `PanelSection` + the `item.*` `SectionId`s): Text,
    Overflow, Fill and border (a `line`'s is its stroke, titled "Line"), Opacity, Styles; the first section starts open, except that a
    container opens on its fill, not on the text it only hands down, a
    section with no control this type honours is not rendered, and each shows
    a closed summary (`itemSectionSummaries`). WHICH type gets which control is
    `styleSurfaces.ts`, read from the layout source. A **table** leaves it
    altogether: `StyleSection` routes it
    to `TableDecorationSections` (the collapsible sections below). The engine
    paints no `style.backgroundColor` on
    a table (asserted in `engine/layout/tests/e2e/table/style.rs`), so the fill
    has a row only while the document carries one, with its value, the sentence that
    says where to shade rows instead, and the ×. It stands in the table-style section,
    which exists whenever a fill does, with or without `table.style`. Each unset style field shows
    the value the item renders with IN the field and, under it, only the place in
    the document that made it.
- `panel/TableColumnsSection.tsx` — the body of the 「Columns」 section for a
  selected table (no heading of its own): source rebinding via the array-group
  picker, then per-column label / ▲▼ reorder / delete / a plain-text kind
  label on a non-text column (switching is the column form's), then label-only add
  beside the column-sheet opener — each ONE op over
  `panel/columnsModel.ts` (`readColumnsView` — whose row carries the column's
  `kind`, `fit` and `data.placeholder` too —
  `columnPathInfo`/`addColumnOp`/`removeColumnOp`/`moveColumnOp`/`columnWidthOp`
  (the column form's width field and the sheet's), plus
  **`readSelectionView`**: the view the FORMAT TOOLBAR resolves a selection
  through. `readItemView` requires a string `type`, which a column carries only
  when its author spelled the default out — so the toolbar used to appear for
  `type: text` columns and vanish for the ones the scaffold emits, the same
  column either way. A column's default type IS `text`, supplied here (spread +
  literal key, so a document `__proto__` stays inert data); a column that is not
  a map still gets nothing, since the op layer would refuse the write). Because
  the view reads as a `text` item, the column's bar carries the full text control
  set — typography, the style picker (`styleNames` is a real column key) and the
  item border control — not only the alignment the change was motivated by;
  A column authoring `type: qr_code`/`image` reads as THAT item here, so its
  bar is the image/QR one (fill, style picker, border) while `ColumnForm`
  offers fill and the header-label alignment — the two surfaces differ
  deliberately by what each owns.
  `toolbar/cascade.ts` supplies the layers that make those values TRUE for a cell
  (`row.style` over the table's own style, mirroring the engine's
  `resolve_row_style`), which a `container`-only ancestor walk did not.
- `panel/sourceScope.ts` — the source-picker wiring shared by the table
  section and `IterableSourceSection` (props + a commit callback, not a
  pure model): `sourceOptions` (the TOP-LEVEL array groups as picker
  options), `rowSourceOptions` (the arrays the enclosing row itself
  carries, keyed row-relatively) + `sourceScopeProps` — inside a row
  scope the row's own arrays stay element-scoped offers while the
  top-level ones move to the document section and author
  `scope: document`, since only those need the escape. A `repeat_flow`
  or `repeat` is passed no groups: both are flow-body-only and layout skips
  one nested in a cell, so a row-relative offer there would author a source
  that never draws.
- `panel/ColumnBindingFields.tsx` — the binding pair a column earns
  (`FieldPicker` for `data.key`; `FormatPicker` once a key is picked,
  its options type-resolved through the row options), shared by the
  columns section and `ColumnForm`. A `cell:` column gets neither, and an
  image column no format (the engine ignores one there) — those guards are
  this component's whole contract.
- `panel/columnKinds.ts` (pure) — what a column RENDERS (`ColumnKind`: a value
  of the engine's `ColumnType`, or `cell`; `columnKindLabel`, which shows a value
  without wording by its spelling; `columnKindOf`, `cell` winning over
  `type` as layout draws it, hostile shapes reading as text) and
  `offeredKinds` — `table.column.type` / `table.column.cell` plus the kind the
  column already has. `panel/columnKindOps.ts` (pure) — `kindSwitchOps`, ONE
  batch per switch: between bound kinds only `type` moves, plus `fit` when
  leaving image (the key the engine warns on); `format`/`placeholder` stay,
  hidden on an image column. Into a `cell:`, the binding moves into one item
  (`carryBinding`: the wire's four keys, own strings only), a text item where the
  column's type is no item type — a QR code or
  image item with a 100%×100% box, since a box-less one draws nothing — in a
  frame from `panel/carriedCellFrame.ts` (pure): `box.padding` = the table's
  `cellPadding` (4 when unset) and `box.justifyContent` = the column's
  effective vertical alignment through `toolbar/cascade`, the two things a
  container cell does not get from the table; out of
  one, `cellSummary` (top-level count + types, the first bound item
  depth-first, bounded in depth and nodes) lends its binding back. Removals
  are emitted only for keys present (`removeKey` fails on an absent key).
- `panel/useColumnKindSwitch.tsx` — the one door both column surfaces switch
  through: applies the batch, or holds a switch OUT of a `cell:` that has
  items behind a `ui/Modal` naming the column, the item count and kinds
  (`tree/labels` `kindName`), what carries, and the platform's undo key
  (`help/shortcutsModel`). `panel/ColumnContentFields.tsx` — `ColumnForm`'s
  content block: the kind picker — a `ui/Select`, not segments, since four kind
  names do not fit the panel in every locale (absent when only text is
  offered; a per-kind hint in the description channel, as a Headless `Field` +
  `Description`), `ColumnBindingFields`, the
  blank-row placeholder on a BOUND text/QR column (`binding.placeholder`; a
  placeholder without a key would be a binding the engine refuses), and
  `FitField` on an image column. `panel/FitField.tsx` — the `fit` picker,
  `FitSelect` alone in an image item's row (`schema/composites.tsx`) and
  `FitField` with its label for an image column: `ui/Select` options naming each
  `ImageFit` mode by its result with a drawn glyph, the default row clearing
  the key, `cover`/`none` where `fitChoices` lists them.
- `panel/IterableContent.tsx` — the content tab of `repeat_flow`, `repeat` and
  `list`: the section below with what the type has beside its data source (the
  frame to open, its catalog rows), and a list's `ListBindings` under it.
- `panel/IterableSourceSection.tsx` — `repeat_flow`/`repeat`/`list` source
  rebinding (+ a list's per-entry `text:` template): every scaffolded
  kind stays editable. For the cards and the grid it also offers the jump
  INTO the per-element frame (`frame` + `onSelectPath`, computed by
  `IterableContent` through `frameOf`; none for a `list` or a frame the
  document does not carry as a map), and a kind-specific `footer` after the
  binding — a `repeat_flow`'s own `gap`, a row of the key catalog (`KeyRows`,
  section `content`).
- `panel/ListBindings.tsx` — under a `list`'s source section (mounted by
  `IterableContent`): the list's `bindings` to `BindingsDisclosure`, where the
  engine has the key.
- `panel/BindingsDisclosure.tsx` — 「差し込みの設定（{n}件）」, n = the
  declarations (existence, kept while open): the intro line, one
  `BindingCard` per declaration, and the add button / `BindingAddForm`. Data
  keys offered = the list entry's fields (`pickerOptions` over the list's
  `data.key`), formats = `boundFormatRows` for each card's key.
- `panel/BindingCard.tsx` — one declaration: `{name}` read-only (no rename),
  the use line or the 使われていません chip + note, the entry fields through
  `SchemaFields` (`fieldEditOp` at `bindings.<name>`; an entry that is not a
  map draws no fields), and 削除 behind an inline confirm whose sentence has
  four arms (unused / reads the document / key == name / key != name).
  `ContentSection` keys the mount by path, so an open form or confirm never
  follows the selection to another list.
- `panel/BindingAddForm.tsx` — data key FIRST (`FieldPicker`), the name
  filled from `suggestedName` while the author has not typed one, the charset
  hint, the refusal reason under the field, 追加 disabled until both are set
  and the name is free; one `putValue` per add.
- `panel/bindingsModel.ts` — `entryFields` (the catalog's declaration fields,
  the required `key` first), `readDeclarations`, `usesOf` (the `{name}` count
  through `parseSegments`), `suggestedName` / `nameProblem` (the charset is a
  `chipWire` round trip, never a regex), `addDeclarationOp` (an entry in
  the map, or the whole map where `bindings:` holds none; over a null the op
  keeps the comments there) and
  `deleteDeclarationOp` (the whole entry, the map with the last one — never
  `key` alone).
- `panel/ColumnForm.tsx` — the single-column form a canvas click on a
  `…columns[n]` cell opens (a `cell:` column adds the jump into its
  `…cell` frame): label, the content block (`ColumnContentFields`), the
  column's NAME (`ItemIdField` — a column `id` is one box-index placement per
  cell and a host asset policy's key for its dynamic images), width
  (scope via `bindingScopeFor`), then the column's OWN cell style — the same
  `TableBandFields` at `columns[n].style`, over `cascadeFor`, which
  is how a money column becomes right-aligned. On a QR code or image column
  the band drops its type controls (`BandFieldsHost.typography: false` —
  nothing there carries text) and the hint says the content is centred; on a
  `cell` column it says that the vertical alignment reaches the label alone. It says so: a column's `textAlign`/`verticalAlign` also wins
  for that column's own header LABEL over the header row's, and where the column
  sets neither and the header row has another value, a `?` beside the control
  names it (`schema/styleWords.ts` `helpFor`)
  ([table.md](../engine/table.md)).
- `panel/groupModel.ts` — pure model for table `headerGroups` editing
  (columnsModel's sibling): `readGroupsView` (hostile-tolerant
  `{label, span}` rows, indices true), `groupPathInfo` (trailing
  `.headerGroups[n]` recognizer), `groupCoverage` (which columns a group
  sits over — the engine's floor-at-1 + clamp accumulation mirrored, so
  the panel reports what the render draws; `null` = dropped group), and
  `spanOp` (NUMBER literal at the group's own path; refuses
  empty/0/non-integer/out-of-range rather than clearing a required key;
  `spanStepOp` steps the covered count through it).
- `panel/GroupForm.tsx` — the single-group form a canvas click on a
  `…headerGroups[n]` cell opens: label (blur-commit) + span
  (`StepperField` stepping from the RESOLVED coverage) + a hint naming
  the covered columns via `formatList` (impact scope before the edit),
  and a remove button (`removeHeaderGroupOp`) whose selection travels the
  way the Delete key's does, to the table once the last group is gone (the
  Delete key itself routes a group through the same `removeHeaderGroupOp`, so
  both leave the same file). Under
  it, as the button's description, a notice that the LATER groups move left —
  shown only when there are later groups and this one covers columns, since a
  group has no start column of its own.
  Between the hint and the button sits the group's 「書式」 part,
  `panel/GroupStyleFields.tsx` (`GroupStyleContext`, gated on
  `table.headerGroups.style.fill`): `TableBandFields` at the group's own
  `style.*` over `cascadeFor` — a group resolves over the
  TABLE, not the header band (`engine/layout/src/engine/table/span.rs`) — with
  vertical alignment (a group honours it) and an unset fill shown as the
  engine's `#ededed` — the group row's band resolves from an EMPTY style, so the
  header band's fill never reaches it — then its `styleNames` via
  `AdvancedStyles`. The form's
  host inputs (`fontFamilies`, `capabilities`, `floor`) arrive as one `host`
  bundle threaded from `CellPanel`.
  Adding a group lives in the table's settings section below — there is no
  group to select before the first exists.

A selected table's two tabs are COLLAPSIBLE SECTIONS (Google Docs' 「Table
properties」 shape), not the flat tabs every other type gets:

- `panel/PanelSection.tsx` — one section: `<h3><button aria-expanded>` (chevron
  rotated when closed, title, and — only while CLOSED — a two-line-clamped
  summary) with the section's one `HelpHint` as a SIBLING of the toggle (no
  nested buttons; its accessible name is `panel.section.helpLabel`, its bubble's
  lead line the title). The toggle's accessible NAME is the title alone
  (`aria-labelledby`); the summary is its DESCRIPTION (`aria-describedby`) — it
  always resolves and can carry document text. A closed body is not rendered.
  Takes a `SectionId`. `sectionToggle(inside)` = the heading's button of the
  section an element is in, for a body whose last row went away.
- `panel/sectionOpenState.tsx` — `SectionOpenProvider` + `useSectionOpen(id,
  defaultOpen)`: Designer-local UI state (never in the template, never
  persisted). The provider is mounted in `Designer.tsx` because the tab bodies
  UNMOUNT on a tab switch (Headless UI `TabPanel`) and `PropertyPanel` swaps its
  body per selection branch, so section-local state would die on a tab switch
  alone; with no provider a section keeps state of its own. `SectionId` is a
  closed union.
- `panel/TableContentSections.tsx` — the content tab: 「Columns」 (open at
  first), 「Rows and cells」, 「When the table crosses a page」 (absent when
  `pageMode` is `null`), 「Blanks」, 「Header groups」 (`table.headerGroups`).
- `panel/TableDecorationSections.tsx` — the decoration tab, in the engine's
  layer order: 「Table style」 (open at first; `table.style`, or an ineffective
  fill or a setting of the banded rows to show), then the sections of the table's own style from `styleTab`, as
  `table.*` ids: 「文字（表全体）」/"Text (whole table)" and the
  typesetting (what every cell inherits), 「Border」 (the `BorderEditor` with
  `isTable` and without the corners, whose own `?` and table note serve the section, so
  its heading has none), and an overflow or an opacity only while the document sets one, which
  does nothing there. A section no key of which has an effect has no `?`. Then
  「Header row format」/「Body row format」 (`TableBandSections.tsx`, each where it has a row: always
  with `table.style`, else while the document has a style there), 「Conditional
  formatting」 (`TableConditionsSection` in `RowConditions.tsx`, which owns its
  own `PanelSection` and gate, `table.row.conditionalStyles`), 「Named styles」, and
  `SchemaDisclosure` for a key of the style in no section. The rows are
  `tableStyleRows.test.tsx`'s, and those of the header row, the body rows, the banded rows
  and a rule `tableRowStyles.test.tsx`'s.
  The flat tab's 「Style」 heading is not rendered for a table. The body band's
  `?` composes the titles of 「Table style」 and 「Conditional formatting」 into its
  sentences (`{section}`, `{conditions}`) rather than retyping them.
- `panel/tableContentSummaries.ts` / `panel/tableDecorationSummaries.ts` /
  `panel/tableBorderSummary.ts` (`borderParts`, what the picture of the border says) (pure) —
  the closed-section summaries, over the SAME read models the bodies render from,
  with ONE deliberate extra wire read (`borderWidthRaw`, below): lengths as `lengthText` (bare number → pt, else
  verbatim), parts joined by `panel.tableSection.sep`; `bandNamesPart` names the named styles of the header row or the body rows; the border names grid (one
  number, default 0.5pt when unset) vs outer frame by the RAW wire FORM
  (`borderWidthRaw` — a per-side map is a frame even with four equal sides, which
  the parsed side map cannot tell; a hostile shape gets no words), then the line's type and
  color where there is a line; the type only where the picture edits it, and a key it
  has no field for is named by its row. No picture, no words.
  `helpText` joins a section's `?` lines, dropping empty ones, so a control's line is passed only while that control is
  on screen (the column-sheet line: the host passed `onOpenColumnSheet`; row and
  header heights: `table.row.height`; keep-together: flow + capability; merge,
  hide-header: capability; the table-style text only when `table.style` is there
  at all); EVERY line that explains one control goes through `controlHelp`, which
  leads it with the control's OWN label key via `panel.tableSection.helpLine`, so
  help and label cannot drift. The Border section is the one without a `?` of its
  own (the border editor carries one).
- `panel/tableClosedSections.ts` (pure) — what a table's sections with rows say
  while closed: `closedRows`, `closedPages`, `closedEmpty`, `closedStyle` and
  `closedBand` (the header row or the body rows, with its named styles where
  `takesStyle`), each
  `closedSummary` over `keyRowList`, `minHeightRow`, `tableFillRow`, `stripeRows` or `styleRows`,
  with the parts of the first two modules above or `wholeStyleParts`. A switch that is off, and a key the engine or the place of the table
  does not take, has no words there, so it is named as its row is.

The table's ROW and PAGE settings are sections of the content tab, under the
columns, over a pure read model and a pure op module:

- `panel/tableSettingsModel.ts` (pure, READ) — `readTableSettings`: the row
  mode (`fixed` exactly when `row.height` is set; `~` is not) and the three
  heights as verbatim text, for the height fields; and, for the summaries
  alone, `cellPadding`, `emptyBehavior` (any word, as spelled) and the four
  switches read
  STRICTLY against the engine defaults (`autoPageBreak`/`repeatHeader` on unless
  a real `false`, `keepTogether`/`mergeEmptyCells` off unless a real `true`).
  Own-key reads; a hostile table degrades to the defaults. The engine's
  defaults come from the key catalog (`defaultRowMinHeight()`,
  `defaultCellPadding()`, `defaultEmptyBehavior()`, `defaultFlag(flag)`).
- `panel/tableSettingsOps.ts` (pure, WRITE) — every builder returns `null` for
  an entry the wire should not get. `rowLengthOp`/`rowLengthStepOp` (absolute
  lengths only and no 0 for a fixed height; the range is the key catalog's, and a step from
  outside it starts at its end),
  `rowModeOps` (fixed seeds `row.height` from the authored minimum, where the
  height field would take it, and leaves `row.minHeight`, which still holds up a
  header row whose height is auto; auto removes `row.height`),
  `uncoveredColumns`/`addHeaderGroupOp` (a new group spans every column
  still uncovered, via `groupCoverage`) and `removeHeaderGroupOp` (the last group
  takes the `headerGroups` key with it).
- `panel/TableSettingsSection.tsx` — two section BODIES over one
  `TableSettingsContext` (path, controller, capabilities, `onSelectPath`), the
  context every table-settings body takes: `TableRowsBody` (the row heights
  above, then the `cellPadding` row, then the keys of `row` and of `header` with
  no control, `schema/KeyRows.tsx`) and `TableEmptyBody` (the rows of
  `emptyBehavior` and `mergeEmptyCells`). No heading, no `?` on a switch — the
  section around each body carries both.
- `panel/SectionKeyRows.tsx` — `schema/KeyRows` for one `section`, inside a
  `PanelSection`: once the last row goes away with its value, the focus goes to
  the section's heading, or to `whenSectionGoes` where the section went with it. The
  table's sections and the size limits use it.
- `panel/tableKeyRows.ts` (pure) — `TABLE_KEY_ROWS`: which rows each of those
  sections has, for its body and for its closed summary: `rows` (`cellPadding`), `pages` (none of them offered to a table
  drawn as one block), `empty`, and `style` of its `header` (`visuallyHidden`).
  The keys the engine has added since stand in "More settings" and are in none
  of these. `minHeightRow` is the one answer to whether the `row.minHeight` row
  of fixed rows stands (rows fixed, and `table.row.height`), and what it is.
  `tableFillRow` is the row of the table's own fill (`TABLE_FILL`), with a sentence of its
  own where the table styles are there (`takesTableStyle(capabilities)`: `takesStyle` of a
  table, which whoever offers something of the table's look asks). `stripeRows` is those of the banded
  rows' style, without the fill while the switch and the swatch show it.
- `panel/TableRowHeights.tsx` — the auto⇄fixed `ui/Segmented` and the height
  fields, behind `table.row.height` — deliberately coarse: the key names the
  FIXED heights, but `row.minHeight` and `header.height` shipped in the same
  engine release, so no engine has `table` without it. An empty header height
  steps from the body rows' floor. An authored `%`/`em` height is shown
  verbatim with the ▲▼ disabled and the field's own hint
  (`panel.tableSettings.relativeHeight` — not the shared `stepper.relativeUnit`,
  whose "type it instead" this field would refuse). While the rows are fixed, a
  `row.minHeight` in the document is one row under their height
  (`panel/MinHeightOfFixedRows.tsx`, which draws what `minHeightRow` gives): its value, what it still does (the context's
  `removableNote`) and the ×. `applyRowMode` is the mode
  pick, exported so its re-pick guard is pinned below the UI. `TableRowHeights.test.tsx`
  = the fields over a `header:` or `row:` whose value is null.
- `panel/TablePageFields.tsx` — `pageMode`: `flow` when the table sits DIRECTLY
  in the flow body (`insertTargetOwner` on its parent list), `bounded`
  elsewhere, `null` when the panel cannot tell (no list entry, or a parent read
  that throws — `insertTargetOwner` would answer `container` there, and the note
  would assert a render fact nobody established). `TablePageFields` is the page
  section's body and takes that answer: the rows of `autoPageBreak`,
  `repeatHeader` and `keepTogether`, which under `bounded` come below the note
  and are `notOffered`, so each is there only while the document sets it, to be
  removed; on `null`
  `TableContentSections` renders no page section at all.
- `panel/TableGroupList.tsx` — the 「Header groups」 section's body: one row per
  group (label, or 「unnamed」, + the RESOLVED coverage via `groupCoverage`, so a
  crowded-out group says 0 columns) that selects `…headerGroups[n]`, then the add
  button (`table.headerGroups` gates the whole section), which selects the new
  group, with its disabled reason. Removing a group lives on `GroupForm`; it is
  not gated, since it only ever takes the key away.

The table's BAND styling is section bodies + two pure modules + a data module, ordered
the way the engine layers the bands (grid → header → body base → zebra → the
conditional rules the next section owns).

- `panel/tableStyleModel.ts` (pure, READ) — `readBand` (one band's eight
  properties — alignment, fill, colour, weight, family, size, italic, vertical
  alignment — out of whatever sits at `<owner>.style`, the table's own `style` too;
  a bare numeric size reads as its numeral; a non-map band or style degrades to
  unset) and `readTableStyle` → `{header, zebra,
  hiddenHeader}` (`hiddenHeader` reads `=== true`, so a document putting
  `"true"`/`1`/`{}` there cannot light the control up). Colours
  are reported VERBATIM — the render site decides what may become CSS.
- `panel/tableStyleOps.ts` (pure, WRITE) — `bandStyleOp` (one leaf
  `setScalar`/`removeKey` at `header.style.*` / `row.style.*` /
  `row.alternateStyle.*`, over `plainTextOp` so "empty clears" has one home),
  `zebraToggleOp` (takes the CURRENT value, not a desired on/off — the
  checkbox's state is derived from that value, so a boolean would create a
  can't-happen leg; it is therefore total). Removing
  the last band property prunes the emptied maps, so a band edited and cleared
  round-trips byte-identical (pinned over a real `Editor`).
- `panel/tableStylePresets.ts` — Excel's table-style gallery as six looks over
  a FIXED owned key set (header fill/colour/weight, zebra fill, grid width).
  Applying one authors what it declares and REMOVES the owned keys it does not,
  in one batch; anything outside that set (a hand-set alignment, a row colour)
  is never touched. `matchPreset` derives the active entry from the WIRE each
  render, so the gallery holds no selection state. Lookup is a `Map`, never a
  plain-object index — a preset id is a string from a click handler, and a
  `Record` lookup would answer `constructor` with an inherited function.
- `panel/TableStyleSection.tsx` — the 「Table style」 body over a
  `TableStyleContext` (`StyleRowsProps`: what the rows of a style are made from)
  rather than `ItemPanelProps`: `TableStyleBody`
  (miniature, gallery, the zebra switch with — only while banded — the stripe
  colour swatch at `row.alternateStyle.backgroundColor`, `StripeFields`, the row of the header's
  `visuallyHidden`).
  `panel/StripeFields.tsx` is the disclosure of the banded rows' other keys
  (`stripeRows`), which an engine without `table.style` has alone in the section.
  `panel/TableBandBody.tsx` is the two band sections' body over the same
  context (`band: 'header'`, with the hidden-header note, or `'row'`): `TablePartFields`,
  then `AdvancedStyles` where the engine takes a style there (`takesStyle`; the body band's
  with the even rows' `alternateStyleNames` list beside its own).
  `panel/TablePartFields.tsx` is the rows of one style of a table that is no item:
  `StylePlaceRows` over `styleRows` of a path and a `part`, its edits written at the
  place's `base` (`styleEdit`). The header row, the body rows and a rule draw it. These bodies assume
  nothing about the panel's ~255px column: appearance editing is expected to
  move into a modal sheet, and a test mounts the bodies standalone so that move
  stays a change of render site. The caller gates `TableStyleBody` on `table.style`.
  `gridWidthOf` (the preset-owned grid
  width, `custom` for a per-side map) lives in `tableStyleModel.ts`, where the
  summary reads it too.
- `panel/HiddenHeaderNote.tsx` — the note that keeps the header band honest
  while `header.visuallyHidden` is on, in the header-row section beside the band
  fields it names. The switch itself is a row of the table-style section, beside
  the zebra switch (both are table-level decisions, and Excel puts this one at
  the top), and what it means is that section's `?`. The row asks the
  capability (`table.header.visuallyHidden`; an older engine parse-rejects the
  key), the note the authored value alone: a document can carry the key against
  an engine that would not offer it. The fields stay editable: the
  engine paints none of them while the row is hidden, but disabling would hide
  values the document really carries.
- `panel/TableStyleGallery.tsx` — the two pictures: `TableMiniature` (the live
  banding — it takes `hiddenHeader` and draws the header row ink-free but
  full-height, because a miniature that kept painting the band would contradict
  the checkbox directly above it) and `TableStyleGallery` (the thumbnails). FIGURES, not renders — the
  canvas carries the real engine preview — drawn over a fixed paper-white ground
  in BOTH schemes, because the page they depict is paper.
- `panel/schema/styleTarget.ts` (pure) — WHICH place a style is written:
  `styleTarget(read, path, part?)` → `StyleTarget` (`path` of the node, `base`
  and `names` = where its keys and named styles are under it, and the key
  catalog's `surface`), `null` for a node that holds no style. `StylePart` names
  a part written under another node's path (a form mark's own style, a table's
  header row, body row and alternate row), and `styleBase(part?)` is the `base` alone,
  which the node has no say in.
  `toolbar/cascade` reads the document at the answer.
- `panel/listEntryPath.ts` (pure) — `segmentsOf(path)` and
  `listEntryPath`: a path that ends in an entry of a list, as the owner's path
  and the index. `columnPathInfo`, `groupPathInfo` and `ruleTablePath` are made
  from it.
- `panel/bandInk.ts` (pure) — what the MINIATURE draws of a band: `bandFill(ctx)`
  (an unset header row is the engine's `#ededed`) and `bandInk(ctx)` (effective,
  not authored).
- `panel/TableBandFields.tsx` — the controls of a column's style and of a header group's, in Google's
  format-toolbar order: family + size (`panel/BandTypeFields.tsx`), bold, italic,
  text colour, background, horizontal alignment, vertical alignment
  (`{ctx, path, keys}`). The HOST decides what the set includes through one `BandFieldsHost
  {fontFamilies, verticalAlign, typography}` bundle: vertical alignment only where it
  reaches the page (`TABLE_VALIGN_CAPABILITY`, `headerValignOffered`). A cell's vertical alignment falls back through the row band to the
  table by the catalog's list, so a column over a `top` band shows `top` and
  re-picking `middle` authors it. The
  shared parts — `AlignSegment`, `VAlignSegment` (unset = `middle`, via
  `shownAlign`'s `fallback`), `BandLabel` (a segment's name and its `?`),
  `BandToggle`, `BandField` (a control and the
  `UnsetField` note under it, the source as text) — live in `panel/bandFieldParts.tsx`. Every
  control shows its CASCADE-EFFECTIVE state — the toolbar's semantics, so a
  column whose row band is bold shows a CHECKED box — and therefore authors
  through `toolbar/wire`; a control rendering an inherited value over a raw
  set/clear either does nothing when clicked or makes the value jump. A
  value the DOCUMENT made (named style / ancestor / `defaults.style`) gets a
  line that names its source and describes the control (`aria-describedby`, not
  part of the name — a name is re-read on every visit). A value the ENGINE
  starts at gets no line: the control shows it. Two hosts render it: a column's
  cells (`ColumnForm`) and one header group (`GroupStyleFields`). The column sheet's
  per-column row (`TableColumnCells`) takes `AlignSegment` alone from
  `bandFieldParts`.
- `panel/AdvancedStyles.tsx` — the 「名前付きスタイル」 disclosure under a band /
  rule / group, named after what it holds: its named-style checklist(s) (`StyleNamesPicker` with `keys` naming the
  wire slot), closed by default; while closed it SAYS how many named styles it
  holds (`panel.styleNamesToggle.count`, all its lists together), because a style in effect behind a closed
  door is the question a non-engineer cannot answer. Open state is local UI
  state. `namesAt(node, keys)` is the own-property, strings-only read. Its
  button is `panel/DisclosureToggle.tsx` (chevron + title, `aria-expanded` /
  `aria-controls`, the open state the caller's), shared with the catalog
  section's 「その他の設定」.
- `panel/RowConditions.tsx` — the table's 「Conditional formatting」 section
  (`TableConditionsSection`, its own `PanelSection` + gate) in Google Sheets'
  conditional-format sidebar shape: `RowConditionsSection` shows either the rule
  LIST or ONE rule's view in its place. Its inputs: path, controller, floor,
  the raw entries, the row-scope `options`, and one `host {fontFamilies, capabilities,
  onNavigateDefaults, params, dataKey}` bundle. Add appends a rule as ONE op and opens it; remove is on the
  list row. The section never evaluates a predicate — how many rows a rule hits
  is the canvas preview's answer. Parts:
  - `useOpenRule.ts` — the open rule, local UI state held as a WIRE index and
    kept on the same rule while the list changes under it, through
    `controller.subscribe`: an applied change is remapped exactly from its ops,
    an undo/redo (which reports none) from the list before and after
    (`openRuleRemap.ts`: `openAfterOps`, and `followOpenRule`, which follows
    only a recognisable shape — a permutation by value, one entry out or in by
    the index shift — because a value match alone would jump to another rule
    that equals the undone one). An index past the end shows the list.
  - `RuleList.tsx` — the LIST: the cards REVERSED (`ruleOrder.ts`: the engine
    applies entries in listed order and a later one wins, so the top card is the
    last entry — Sheets' "top wins" reading; only the list maps, the wire, the op
    builders and the open index stay in wire indices), the precedence note at 2+
    rules, add disabled at `maxRowConditions()` (from the key catalog) with a
    reason line, and a "not applied" line on a hand-authored card past the cap.
    A reorder is ONE `moveItem` (`moveRuleOp`; up = wire +1), from a card's ↑/↓
    buttons — the focus follows the moved rule, to the other button when the
    move reached an end — or its grip's pointer drag (`useRuleDrag.ts`, over the shared
    `hooks/usePointerReorder.ts` machine: the layer tree's `dropIndexFor` in
    display positions; the drop line and the release both read `dragMoveOp`,
    which maps `moveOpFor` from display to wire).
  - `RuleCard.tsx` — one LIST row by DISPLAY position: the grip (`IconGrip`;
    it and ↑/↓ render only at 2+ rules), the sentence
    (`ruleSummary.ts`, shared with
    the view's heading: when … is …, is yes, is no — a boolean `equals: true`
    reads as yes), ↑/↓ (disabled at the ends), the remove button and the applied-style chips
    (`ruleStyleChips.tsx`: colours as swatch dots, LABELLED as what the rule
    ADDS, and saying outright when it adds nothing — one chip for each row of the rule's
    style with a value, in the words of a closed section (`saidParts`; no dot on a colour the
    row cannot show), and one for its named
    styles where the engine takes a style there; `fontWeight: normal` reads "Not bold").
    Pressing the row opens the view.
  - `RuleControls.tsx` — one rule's VIEW: back button, the sentence, the
    row-scope `FieldPicker`, the value control, the format presets
    (`RulePresetGallery.tsx` over `rulePresets.ts`: Sheets' formatting-style
    samples as "Aa" TILES — pictures, not a text menu, whose names are the tiles'
    hover bubbles and accessible names; a preset authors its declared keys over
    a FIXED owned set (`backgroundColor`/`color`/`fontWeight`) and removes the
    owned keys it does not declare, in ONE `applyAll`; the active tile is
    `matchRulePreset` over the wire; `Map` lookup), `TablePartFields`
    at the entry's path, over the body rows' and the table's values, the
    rule's `styleNames` in `AdvancedStyles`, and 「完了」. The presets and the named
    styles are there where the engine takes a style of a rule (`takesStyle`), and the
    last × gives the focus to the back button where no row is left. Every edit applies at
    once, so back and 「完了」 both only return to the list. It takes the entry
    PATH, not its index.
  - `ValueControl.tsx` (+ `ValueChips.tsx`) — the value control the picked field
    earns, SHARED by the rule, `VisibilitySection` and `MarkSection`: a boolean
    field → yes/no (`ui/Segmented`; yes = no `equals`, no = the boolean
    `false`), shown only while the wire's `equals` is absent or a boolean
    (`boolEquals`) — a quoted `"false"` or any other stale value keeps the
    free-entry arm so it stays visible and clearable; an enum → its values as
    chips (a select past `MAX_VALUE_CHIPS`); anything else → free entry with a
    `useReseedKey` (the commit normalises through `equalsLiteral`) plus the
    sample data's values as chips (`ruleValues.ts` `sampleValues`: bounded rows
    and chips, own-property walk via `pickerModel`'s `step`, strings and numbers
    only, a value too long to show whole SKIPPED rather than truncated).
  - `ruleInputs.tsx` — `SwatchRow`, the labelled colour row of a column, a header group and
    the banded rows (`ColorValue`: the swatch and its colour in words).
- `panel/rowConditionsModel.ts` (pure, READ) — `readRawEntries`/
  `readRowConditions`/`valueFormFor`/`openedRule` (the open rule, `null` once
  an undo took it away); a hostile entry still yields a row
  so indices stay true, and a hostile display string is truncated.
  `panel/rowConditionOps.ts` (pure, WRITE) — the op builders. The wire
  is a SEQUENCE, so an edit addresses ONE entry by `[n]` in the PATH and
  touches only its own leaf (a rule the user never opened must not move
  in the diff); the FIRST rule seeds the list with `putValue`. The `equals`
  literal follows the FIELD's type through `panel/equalsLiteral.ts` — ONE home
  for the rule, `visibilityOps` and `markOps`: a number for a numeric field, the
  boolean for `true`/`false` on a boolean field, else the text — because the
  engine predicate is type-strict. The three read models carry `boolEquals`
  (whether `equals` is a boolean literal) for the yes/no control.
- `panel/ItemIdField.tsx` — the node's NAME (`id:`), rendered by `ItemPanel`
  beside `VisibilitySection` for every item type, by `ColumnForm` for a column
  and by `FrameForm` for a sub-template frame; keyed by path at each host so a
  refusal does not outlive the selection. NOT capability-gated: every engine
  reads `id` on every holder (`ids/idWire.test.ts` pins the structs). What an
  entry means is `ids/idEdit`'s answer over the whole namespace
  (`ids/idIndex`, memoized on `revision`): a name another node carries is
  refused NAMING that node (the layer tree's label, else its kind name); a
  rename carries every anchor that named the old id in ONE batch, and the
  field states how many BEFORE the edit; clearing a name anchors still use
  waits on `panel/IdClearConfirm.tsx` (a modal — the destructive-confirm
  placement rule), which removes the id only. Uncontrolled input reseeded by a
  value+nonce key on every committing blur; Enter blurs, IME-guarded. A
  null id reads as unset. Any other non-string id is shown as written, read-only,
  never overwritten.
- `panel/VisibilitySection.tsx` — an item's `visible:` presence binding,
  rendered OUTSIDE the content/decoration/placement tabs because it applies to
  every item type and is none of those concerns — and BELOW them, because it is
  the RARE, advanced one: heading the panel, it opened a rectangle's editor on a
  titled block with a two-sentence paragraph and a full-width button, above the
  background and border controls anyone opened the panel for. UNSET it is one
  row (title + the same paragraph behind a `?` + the button); AUTHORED it keeps
  the full card, in the same place. The tree's `if` badge is what announces a
  conditional item at a glance, so the panel need not shout it from the top. With
  the name field (`ItemIdField`) it is `page_break`'s whole editing surface (the
  wire takes only `id` and `visible:`), and a conditional page break is what
  this key is for. Gated on the
  `item.visible` capability — an older engine parse-rejects the key. The
  field picker follows the item's OWN data scope, derived from its path by
  `bindingScopeFor` like every other row-scoped surface: inside a `repeat`
  cell it offers the bound element's fields, with the top-level ones as a
  labeled second section that writes `scope: document` **in the same op
  batch** when picked. Offering document fields at element scope would author
  a key resolving to nothing — the item then vanishes with no diagnostic, or
  reports an undeclared one.
  `panel/visibilityModel.ts` (pure, READ) — `readVisible` → the row, or
  `null` when the item authors none / authors a non-map; re-exports
  `valueFormFor` so the two presence surfaces cannot disagree about which
  field type earns which control. `panel/visibilityOps.ts` (pure, WRITE) —
  `visible:` is a MAP, so every edit is a leaf `setScalar`/`removeKey`;
  clearing `collapse` REMOVES the key (unset never serializes) and a repoint
  reconciles a stale `equals` AND the data scope in the same batch (one undo
  step). A `page_break` gets no collapse control at all: the engine always
  removes one whose predicate fails, so the choice has nothing to choose
  between and the default's copy would state the opposite.
- `panel/TableColumnSheet.tsx` — the same per-column editing transposed
  horizontally in a bottom `ui/Offcanvas.tsx` sheet (columns as strips;
  header drag-reorder or Alt+←/→, ONE `moveItem` each; reuses the same
  pickers/models as the vertical section). It carries ONE style row —
  alignment, via the shared `AlignSegment` — because comparing columns is what
  this transposed view is for; the rest of a column's styling lives in
  `ColumnForm`. The existing sample row renders under the pick, so the row above
  it is showing its own effect. Parts:
  `useColumnHeaderDrag.ts` (the header reorder over the shared
  `hooks/usePointerReorder.ts` machine — Escape and pointercancel cancel, and
  the drop line down the whole column strip is painted from the same
  `moveOpFor` the release commits, so it shows only where a drop moves),
  `TableColumnCells.tsx` (the cell parts incl. the sample row over
  `displaySample`, and `ColumnAlignRow` — the alignment row itself, which lives
  there because the sheet file is the grid layout and nothing else),
  `TableTextCells.tsx` (the two hand-rolled free-text cells, `ColumnLabelCell`
  and `ColumnWidthCell`, split out for the line budget),
  `ColumnSheetBindingRows.tsx` (the data-key and format rows — the only two
  whose cell is conditional on the column's KIND: a `cell:` column's content
  is a sub-template, so it has no binding and no format, and both show a
  muted placeholder there rather than an empty grid cell),
  `ColumnKindCell.tsx` (the 「列の種類」 row's cell — a `ui/Select` over
  `offeredKinds` through `useColumnKindSwitch`, plain text when nothing else
  is offered; `sheetShowsKinds` drops the row when no kind is authorable and
  every column is text),
  `columnSheetData.ts` (what the sheet READS — picker options, the per-column
  format rows, the sample value, and `alignFor(index)`, each column's
  cascade-effective `textAlign`, so the sheet and `ColumnForm` agree about the
  same key rather than the panel contradicting itself, and `bodyAlignFor(index)`,
  the one its body cells are drawn with, for the sample row; no floor is threaded
  there, since the sheet shows no origin and the floor changes only an origin
  LABEL).
- `panel/DocumentSettingsPage.tsx` — the fullscreen document view
  (page/size/defaults/styles/locale/formats), opened by the whole-document
  tree row / File menu / origin jumps: the page shell — header, the
  three-column layout, which sections the rail LISTS, and the preview
  aside via `canvas/PageUnderlay`; a nonce-keyed `focus` selects a
  jumped-to section. Its parts:
  - `panel/DocSectionBody.tsx` — WHICH surface each section shows. Split
    from the page so the page owns navigation and this owns the
    section→component map; the capability gates of the 表示形式 section live
    here, because it has TWO gated halves and either alone is still worth
    opening. The document properties and the locale and currency ask for their
    own capabilities, and both are listed on every engine.
  - `panel/docSections.ts` — pure section vocabulary: `DocSection` (also
    the jump-target type `hooks/useDocViews.ts` speaks), `SECTION_ORDER`,
    `SECTION_TITLE_KEYS`, and `sectionSummaries` (one line per rail row,
    each read through that section's OWN pure model, so a hostile
    document degrades exactly as that section does; the
    document-properties line is title, else the template name, else
    unset — each trimmed, as the engine trims; a title the engine
    rejects is not modelled).
  - `panel/DocSectionRail.tsx` — the rail: the view's table of contents
    AND its navigation (`current`/`summaries`/`onSelect`, plus an
    optional `sections` the page narrows by capability — a gated-off
    section leaves no row rather than a row opening onto nothing; the
    document-properties row is never gated off, since its name/version
    half needs no capability).
  - `panel/documentMetaModel.ts` — the pure `document:` model:
    `readDocumentMetaView` (the title, for the rail's summary, and the two lists; a
    hostile node reads all-empty and a non-scalar list entry is dropped rather than
    shown as uneditable text), `metaListOp` (root-addressed, `setStrings` like
    `styleNames`), `replaceEntry`/`removeEntry`, and `readTemplateName`, the root
    `name:` for the summary.
  - `panel/rootTargets.ts` (pure) — the `KeyTarget`s at the root of the document:
    `TEMPLATE` (the template itself: `name`, `version`) and `rootMapTarget(key,
    shape)` (`document`, `defaults`), with the capability of that key as its `needs`.
  - `panel/DocumentMetaFields.tsx` — the section itself, as rows of the key
    catalog (`schema/KeyRows.tsx`): the template name and version first (every
    engine accepts both; the name is the PDF title when Title is empty, so it sits
    above it) with "More template settings" for the keys the engine adds there,
    then the `document:` half — intro, title / description, the keywords and
    authors, language, "More settings". Without `template.document.metadata` the
    intro and the lists are left out, and a row is there only for a key the file
    sets; with a `document` that is no map (`isWritable`) nothing of that half is
    shown. The language suggests the known locale tags because the engine
    charset-gates the tag and drops anything else. The version is written as TEXT,
    so it keeps what was typed (a number would turn `1.10` into `1.1`). The rows of
    the two lists are `panel/StringListField.tsx` — one
    input per entry plus a TRAILING BLANK ROW that appends (no "add"
    button: a button would have to author the empty entry the engine
    drops), Enter→blur guarded on `isComposing`.
  - `panel/BaseTextPreview.tsx` — the base-text section's preview (a
    sample paragraph set in the document's base text, over the engine
    floor from `buildStyleFloor`) — shown INSTEAD of the page preview,
    because that section's subject is the text, not the page.

## Page setup + margins

- `panel/pageSizes.ts` — page-size reference data (the 8 engine named
  sizes, pinned by the wasm integration test) + pure dimension helpers
  (the GUI composes wire length strings, never parses one back).
- The pure page-setup model, split the way the styles registry is — what
  the surface READS from what an edit WRITES:
  - `panel/pageSetupModel.ts` — the READ side: `PageView`/`CustomDims`/
    `Orientation`, `readPageView` (named vs custom `{ w, h }`, mixed-unit
    seeds re-expressed in one shared display unit), `sizeLabel`,
    `orientedDimensions` (the line under the orientation row: a KNOWN
    named size's oriented dimensions, `null` for custom or an unknown name) and
    `pageSummary` — the size's NAME plus its dimensions, or `null` when
    this build cannot describe the page; the PDF preview shows it, and a
    reassurance surface may not guess.
  - `panel/pageSetupOps.ts` — the WRITE side, every key a literal path:
    `selectSizeOp` (named→custom clears orientation+size in one batch so
    no `orientation_ignored` lingers; a null `size` stays and is written under)/`customDimOp`
    (`null` outside the range the catalog states for a side of `PageSize`)/
    `customUnitOps` (nothing where the rounding to the new unit takes a side out
    of that range)/`orientationOp` (public, for a host with an orientation control
    of its own; the page setup draws a row), plus the ▲▼ `stepCustomDimOp` —
    which starts at the largest paper from a larger one, steps by one of the DISPLAYED unit (the numerals and the unit select
    share it, so a point-sized step would be invisible under `mm` and enormous
    under `in`) and re-authors through `customDimOp`, so the buttons cannot
    reach a value typing the same thing is refused for: ▼ on a `1` would give
    the non-positive `0`, and nothing is dispatched. A builder DECLINES with a null op or a dropped
    batch entry rather than authoring something the model would refuse.
- `panel/pageSizeChoices.ts` (pure) — `pageSizeChoices(capabilities, localeSizes,
  named)` → `{ unoffered, preferred, others }`: the named sizes the engine has
  (`offeredValues`, names from the catalog, not from `pageSizes`), those the locale
  prefers first and each once, and the document's own where it is not one of them.
- `panel/PageSetup.tsx` — the form (size select over `pageSizeChoices`, an
  optgroup per list that is not empty; `orientation`, a row of the key catalog
  (`KeyRows` on `PageSpec`, section `paper`), on a custom size only while it is set,
  to be removed; the
  `orientedDimensions` line — deliberately NO drawn page outline, the engine
  preview column beside the form (wide windows only, `lg:`) is the picture);
  embeds
  `MarginEditor` and, in custom mode, `CustomSizeFields`; last the keys of the page
  with no place.
- `panel/CustomSizeFields.tsx` — the custom `{ w, h }` + shared unit
  cluster. The two numerals are `StepperField`s, which is where the whole
  commit discipline now lives: keyed by value PLUS a reseed nonce, committing
  on blur ONLY when the value changed (the displayed numeral can be a
  unit-converted view of the wire, so a blur-through would rewrite what the
  user never touched) and reseeding from the document afterwards, so a
  `composeDimension` that authors nothing does not leave the entry on screen.
  They were raw `<input type="number">`s, which meant the BROWSER drew a
  spinner here while the rest of the panel drew the house one. They wear no
  unit badge — the unit is the `shrink-0` select one cell away — and the row is
  `items-start` so the three labels sit on one baseline. Both opt into
  `inputMode="decimal"`: `composeDimension` takes a BARE numeral, so a decimal
  keypad can type every value they accept — which is what a plain
  `<input type="number">` gave them before the stepper absorbed them.
- `panel/marginModel.ts` — pure page-margin model (`readMarginView`
  uniform/perSide, any other node shown as the uniform default; mode-switch
  ops seed all four sides, under a null `margin` without dropping it first;
  per-side values carried VERBATIM, no unit conversion). The ranges and the units
  are the key catalog's (`PageSpec.margin`, `PageMargin.<side>`), and a rebuilt map
  keeps a side past the upper end, which the edit is not of. The uniform ▲▼ pair
  (`canStepUniformMargin`/`stepUniformMarginOp`) steps by a POINT and
  re-authors through `uniformMarginOp` rather than through the shared
  `stepValueOp` the item fields use: that one would author `-1` from a zero
  margin, a value this field refuses from the keyboard. ▼ at the floor
  dispatches nothing and the button stays enabled. (The comparison this entry
  used to draw — that a native `<input type="number" min="0">` behaves the same
  — is false: a native input CLAMPS to its minimum rather than going inert. The
  behaviour is deliberate; the reason given for it was not.)
- `panel/MarginEditor.tsx` — the mode select + uniform or per-side
  inputs; every control an `applyAll` batch. The uniform field is a
  `StepperField` carrying the unconditional `pt` badge (it was a raw
  `<input type="number">` with a hand-rolled label and badge) and, on the same
  bare-numeral rule, `inputMode="decimal"`; the per-side ones are `TextField`s,
  which is why only they take the unit invitation and NOT the numeric keypad.

## Document defaults + named styles

- `panel/defaultsModel.ts` — pure (`readDefaultsView`,
  `INHERITED_STYLE_FIELDS` (the `STYLE_FIELDS` the key catalog marks inherited), `CURRENCY_SUGGESTIONS`
  — the 25 codes every shipped locale pack carries display data for, pinned
  to the packs' `currency:` tables and shared with the data-item editor's
  通貨 entry —). Reads only; the rows write by the key catalog.
- The pure `styles:` registry model, split by what each half can be
  refused BY. Every op is keyed by a literal `keys` path
  (`['styles', name, …]`), safe for hostile names.
  - `panel/stylePlan.ts` — what an operation RESULTS IN, shared by all
    six consumers across `panel/` and `styles/`: `StyleOpPlan`,
    `StyleOpRefusal`, `refuse`, and the exhaustive
    `REFUSAL_MESSAGE_KEY` (refusal → chrome catalog key).
  - `panel/stylesModel.ts` — what the registry IS and how it READS:
    `mostStyles` (the catalog's limit of `styles:`), `StyleEntry`
    (`style`, the display strings of the preview chips, +
    `values`, the entry's own map for the form), `styleDisplay` (those strings of a map),
    `readStylesView`
    (empty-string name skipped — unaddressable), `dedupe` (the `styleNames` hygiene the
    capture model reuses).
  - `panel/styleRefOps.ts` — what a rename/delete does to REFERENCES:
    `renameStyleOps`/`deleteStyleOps` rewrite the registry key AND
    every `styleNames`/`alternateStyleNames` mention in ONE batch,
    refused WHOLE on truncated/unaddressable usage or an over-cap batch.
  - `panel/styleFieldOps.ts` — what a create/update writes to FIELDS
    (nothing here reads usage): `createStyleWithFieldsOps`, `updateStyleFieldsOps`
    (changed fields only — untouched keys byte-intact, never a whole-map replace).
    Both take the form's `WireEdits` (the wire value each edited key was left at) and
    write each changed one as `fieldEditOp` would, in the order of the edits. A style
    whose last key goes stays, without keys, in its place: designer-core's `removeKey`.
- `panel/DocumentDefaults.tsx` — the shell over the two unrelated halves
  of `defaults:`: it renders the half its REQUIRED `section` prop names (the
  document-settings view supplies the heading). A headed standalone stacked form for a host
  wanting both at once was removed — nothing ever rendered it.
  - `panel/DefaultsLocaleFields.tsx` — the document settings half:
    locale/currency as rows of the key catalog (`schema/KeyRows.tsx`), "More
    settings" for the keys the engine adds to `defaults:`, and under each of the two
    a what-this-pick-DOES line, left out where the engine lacks the key
    (`takesKey`) or `defaults` is no map (`isWritable`), whose
    every value is the ENGINE's rendered sample, arriving as the `facts`
    prop (`hooks/useLocaleFacts`). Nothing here formats. Each line is
    gated on what IT needs: the locale line NAMES the default currency
    code, so a pack declaring none (reported as an empty code) loses that
    sentence while the amount line stays. `facts === null` — no answer
    yet, an engine without `locale.facts`, an unresolvable tag, a pack
    this host does not ship — claims nothing, without exception: the tag
    goes to the engine as authored. The picker offers the engine-RESOLVABLE
    set (the chrome registry's `engineLocale` values, deduped, plus
    `ENGINE_ONLY_LOCALES`), not the chrome tags, because `defaults.locale`
    is a render fallback and `en-GB` authored a document the engine refuses.
    When the pack that answered is not the tag on screen (`ja` → `ja-JP`,
    the engine's only aliasing) the panel names it (`defaults.localePack`). The picker's option list is
    the chrome registry plus `i18n/locales.ts` `ENGINE_ONLY_LOCALES`
    (engine-resolvable locales with no Designer chrome: `th-TH`).
  - `panel/DefaultsStyleFields.tsx` — the cascade-root half:
    `DefaultsStyleSection`, `StylePlaceRows` over the `styleRowList` of `defaults.style`
    (`unset: 'initial'`, live, one op per edit), between the intro line and the recommended
    body-size one-click hint. Each row needs `template.defaults` too; the two sentences
    are left out on an engine without it, and with the rows where `defaults` or its
    `style` is no map. The host hands the font its initial value (`defaultFontFamily`),
    which the catalog does not have, or a word for it (`context.emptyWord`). The focus
    goes to the section itself after the × of the last value on an engine without it; the
    locale half does the same.
- `panel/DefaultsFormatFields.tsx` — the 表示形式 section's per-type half
  (`defaults.formats`): one `panel/FormatDefaultRow.tsx` per type, live
  over `controller.read('defaults')`. A row has TWO shapes and the
  asymmetry is deliberate — `date`/`datetime`/`currency` get a picker
  (the dated pair also a pattern surface), while `number`/`percentage`/
  `quantity` show what they render and offer NO control, because the
  engine has no named variants for them in v1 and any pick would only
  warn. Which shape a type takes is the ENGINE's answer
  (`FormatTypeEntry.fixed`), never a list kept in step here. An unset row
  reads 「ロケール既定」 with the sample the engine actually produces.
- `panel/formatDefaultsModel.ts` — pure: `formatDefaultTypes` (the slots, from the
  key catalog's `FormatDefaults`, the dated pair first), `readFormatDefaultsView` (each
  slot as `unset` | `name` | `inline`; garbage reads as UNSET),
  `formatDefaultNameOp` (empty CLEARS — an absent name IS the locale
  default) and `formatDefaultPatternOp`. The pattern op returns **`null`
  on an empty pattern**: `InlineFormat.pattern` is a required wire field,
  so the panel's usual "empty clears the key" would author a template the
  ENGINE CANNOT PARSE — a failure no gate reports, because the op
  succeeds and the YAML stays valid. An inline slot is edited at its own
  `pattern` key (`setScalar`, so the map's comments survive); any other
  slot is replaced whole, which is how the untagged `FormatRef` union
  switches arms.
- `panel/PatternField.tsx` (+ `hooks/usePatternPreview.ts`) — writing a
  date/datetime pattern, built the other way round from a text field
  because picking is safe and typing is dangerous: the TOKENS come first
  as chips each showing THEIR OWN rendered output and inserting
  themselves at the caret, with the raw string under them (editable —
  user decision: read-only would strand every pattern an existing
  document holds). One probe call answers the whole surface (the pattern
  first, then one per token); nothing here formats. FOUR preview states, not
  two: a probe the engine REFUSED (a pattern past its length cap) comes back
  with an empty sample, so without its own branch it reads as "nothing typed
  yet" — the hook carries `refused` through and the field renders the house
  error `<output>` instead of the prompt. The fourth is `unavailable` — the
  probe could not ANSWER, by either of TWO routes the hook handles separately:
  an answer SHORTER than the probe list (what a transport with no
  `formatCatalog` produces, since `useFormatCatalog` swallows that to `[]`), and
  a REJECTED probe promise, which the `probe` prop can deliver because it is a
  host seam — each has its own leg and its own test. It renders as its own muted
  line, because with no chips on screen the prompt was telling an author to
  press buttons that are not there. Any refusal reads as too-long, which
  holds only while the probe list stays under the engine's `MAX_PROBES`
  (pinned by a test); the copy carries no number, so the cap has one home.
- `panel/formatSummary.ts` — pure: the 表示形式 rail row's one-liner. It
  NAMES the first set type rather than only counting, so the rail answers
  "is the date format set here?" without opening the section.
- `panel/styleLabels.ts` — pure: `styleOptionLabel` (wire spelling →
  localized wording; degrades to the spelling) + `unsetLabel`; pinned
  against every `STYLE_FIELDS` enum option, and (by
  `schema/catalogLabels.test.ts`) against every known enum spelling of the
  named-style surface — `borderStyle` reads the border editor's own
  `border.style.*` words.
- `panel/StylesManager.tsx` — the registry CRUD SECTION: the registry
  read, the one `run(plan)` gate every mutation passes through (a
  refusal surfaces a localized `<output>` and changes nothing, an
  accepted plan is one `applyAll`; when the document refuses that edit the
  open row stays open with what was typed, and the same `<output>` says
  the reason unless it is an alias, which the bar above the view names:
  `editor/editRefusal` › `refusalKeyUnderBar`), and which `StyleForm` Modal is
  mounted (keyed by target so a switch reseeds the draft).
  `panel/StyleRow.tsx` is what ONE row offers: the face = the name in
  its OWN style (`styles/preview`) + usage count / edit invitation, the
  overflow `Menu`, and the active `RowMode` body (inline rename
  `RegistryNameForm` / two-step delete confirm) — its six callbacks
  arrive as one `StyleRowActions` bundle, and it decides nothing about
  the document.
- `panel/RegistryNameForm.tsx` — the inline rename form both registries'
  rows open. Shared because they rename identically; the operation
  differs in what it REWRITES, not in how the name is taken.
- `panel/FormatsManager.tsx` — the `formats:` registry CRUD section,
  mirroring `StylesManager` shape for shape so an author who has learnt
  one registry surface has learnt both: the registry read, the one
  `run(plan)` gate, and which `FormatForm` Modal is mounted.
  `panel/FormatRow.tsx` is one row — name, wire kind, what the engine
  RENDERS for it (falling back to the raw pattern with no catalog), the
  reference count, and the overflow menu.
- `panel/FormatForm.tsx` — the unified Create/Edit entry form over
  `ui/Modal`: local draft, then ONE `applyAll`. Create authors the whole
  entry as a single `putValue` (the wire's `type` and `pattern` are both
  required, so the registry never briefly holds an entry the engine
  refuses to parse); an edit writes only the CHANGED keys. It closes once
  the edit lands; a refusal of the plan (`REFUSAL_MESSAGE_KEY`) or of the
  document (`editor/editRefusal`) leaves it open with the draft and is said
  in its own `<output>`.
- `panel/StyleForm.tsx` — what the unified Create/Update style form
  COMMITS, over `ui/Modal`: local `WireEdits`, then ONE `applyAll`; live
  `stylePreview` chip. Closes once the edit lands; a refusal of the plan or
  of the document (`editor/editRefusal`) leaves it open with the edits and
  is said in its own `<output>`. The fields are `StylePlaceRows` over the
  `styleRowList` of the saved values with the edits over them (`unset: 'blank'`; each
  row needs `styles` too). `panel/StyleNameField.tsx` is the
  name row — create authors it IME-guarded, an existing name is
  read-only with the rename hint badge. Capabilities arrive
  from `DocSectionBody` through `StylesManager`.

## The catalog-driven section (`panel/schema/`)

Controls drawn from the engine's key catalog instead of a hand table: the
host hands `surfaceFields(surface, COMPOSITES)` (designer-core `catalog/`),
less the keys it edits itself and the ones its capabilities lack, and gets
one control per field. Key names are looked up only in the tables
(`styleSections.ts`, `keyPlaces.ts`, `steps.ts`, `keyWords.ts`); nothing else in the directory
branches on one. Mounted for a style through `styleRows` / `styleRowList` (an item's, a frame's, a named
style's, which is a draft, and `defaults.style`), and through
`schema/KeyRows.tsx` every item and its `box`, a table's `row` and `header`, a band, the body,
the page, the template, its `document` and its `defaults` (live).

- `schema/fieldEdit.ts` — `FieldEdit` = `{ keys, value | undefined }`
  relative to the edited object (`undefined` removes), the one thing the
  section reports. Two host kinds consume it: a LIVE host makes one op of
  each (`fieldEditOp`: removal / `setScalar` for a scalar, which keeps the
  node's comments / `putValue` for a map), a DRAFT host keeps it until its
  own save. `partValues(node, base)` → `FieldValues | undefined`: the keys of a
  part of a node (a table's `row`); a `~` reads as empty, any other value that is
  no map has no part. Also the reads every field shares: `valueAt` (own keys only),
  `isSet` (a `~` is unset), `setCount`, `scalarText`, `lineText` (`null` also for a
  text with a line break, which a one-line input drops), and `sameValue` — the
  first changed-guard of `fieldChange`.
- `schema/entries.ts` — what a typed numeric entry authors under
  the catalog's bounds (`inBounds` on the resolved pt): `lengthEntry` (a bare
  numeral → number, a length in one of the key's own `units` as typed, out of
  bounds or any other text → `null`; a relative length (`readRelativeLength`,
  `canvas/lengths.ts`) is held to the lower bound by its sign alone. `units`
  come from the catalog, so `borderRadius` takes `50%` and `letterSpacing`,
  which fails the template at parse over a `%`, refuses it),
  `numberEntry` (both write `-0` as `0`), `countEntry` (a whole number in the
  bounds),
  `textEntry` (empty removes). `null` = refused, write nothing.
- `schema/steps.ts` (pure) — `stepOf(shape, key, gridStep)`, how far one ▲▼ click moves a
  key (the canvas grid's step for the four limits of a `box`, 1 for a key not listed): the one table for the catalog-driven rows, the
  border pen and the letter spacing, size and line height rows. `opacity` has
  its own (`textLookOps.OPACITY_STEP`). `stepsFromEmpty(shape, key)`: false for a
  key whose unset value depends on another setting (the two `rubySize`) or that has
  none (a band's `height`), so its ▲▼ are disabled until a value is typed. So are
  those of a style key whose initial value is `null` where it is (`measureStep`):
  the size of manuscript paper.
- `schema/boundedStep.ts` (pure) — the one rule for a ▲▼ click on a value outside
  its range: it begins at the bound the value is past. `boundedStart(start,
  bounds)` for a length or a number (a bound of 0 keeps the start's unit), which
  the catalog-driven fields, `model.stepValueOp`, the repeat gaps and the table's
  heights use; `steppedCount(current, dir, bounds)` for the counts of the two
  grids. Through the panel: `outsideRange.test.tsx`.
- `schema/measureStep.ts` (pure) — one ▲▼ click on a catalog-driven length or
  number: `measureStep` (where it starts and what it leaves in the field) over
  `steppedMeasure` (moved by `stepOf` the shape's key, unit kept, not past a bound,
  `null` over a text it cannot read and for an empty field that `stepsFromEmpty`
  rules out; a bare number and a `pt` length keep every
  decimal through `stepNumeral`, another unit is rounded by `stepLength`).
- `schema/widgetTypes.ts` — `SchemaContext` (the host's facts for the whole
  section: `shape`, the shape the keys are of, for their labels, words and steps;
  `unset` `blank` | `initial` | `ItemValues` — a named style shows no initials, a
  select's unset row is 「（既定）」; `initial` puts the catalog initial in
  placeholders and 「…（未設定）」; `ItemValues` (`effective(key)`, optional
  `onSource`) is for an item's `style`: the value it renders with, drawn the
  same way, and its source line — plus `capabilities` and the `refs`
  picker options, `gridStep` (the canvas grid's, for the keys that step by it), `help(key)`, the title and body of a row's `?`, `emptyWord(key)`, and `removableNote(key)`, the line under a value that can only be removed where it is more than that it has no effect) and `Widget` (`row`, `wide`, `drawsUnsetAs`, `placeholder`, `decode`,
  `encode`, `words`, `Control`). `row` is the `PanelRow` kind (`group` for the decoration boxes
  and the colour swatch, else `input`); `wide` puts the control below the
  label at full width, for the data-key and format pickers and an image's fit (their
  open list is as wide as the input) and for a font; `keyPlaces.wideRow` does the
  same by key. `refs` holds the options of the pickers and, by `SuggestedRef`
  (`font`, `locale`, `currency`, `language`), the names a text box suggests. A widget is a CODEC between the wire value and what its control draws
  (`Shown`, always a primitive). `decode` is the display a present value draws
  as (`null` = none); `encode` the wire value a display authors (`undefined` =
  the unset display, removes; `null` = refused). `words` is what a display is in the
  panel's words, required of each: the ONE place that has them for its kind, which
  `valueWords` asks. `drawsUnsetAs` marks a control
  with no unset state (the checkbox, the decoration boxes) and gives its display
  with no value and no initial: such a control's display that equals the one
  without the key removes the key (`fieldChange`; a required key is written
  instead). A control is handed two displays, `shown` (`undefined` while the
  key is unset) and `unset` (what to draw then), and reports one; it never sees
  the wire value, and draws no label (an `input` row's control takes
  `controlId` and `describedBy`). `placeholder` marks a control that draws
  `unset` as its placeholder.
- `schema/unsetValue.ts` (pure) — `unsetValue(field, widget, unset)` →
  `{ shown, placeholder, source, unread, bySide }`, worked out once per row by `FieldRow`
  for the control, `fieldChange` and the note: the initial value or
  `valueInEffect`'s, through the widget's `decode` (an on/off key's `'true'` /
  `'false'` first becomes its boolean). `unread` = the text `decode` has no
  display for (a style's `color: blue`), which the source line writes out.
  `bySide` = the value is one for each side: a control draws nothing for it (no
  placeholder, no words beside the chip, an empty unset row), and its ▲▼ are
  disabled until a value is typed.
- `schema/widgets.ts` — the registry: each catalog kind (`FieldSpec`) → the panel's existing
  widget. `sides` takes its one-value arm's control (`editedField`), a
  `composite` the `COMPOSITES` editor for its `$defs` name; `map` /
  `opaque` have none. `shows` is THE rule for whether a control can show a
  present value, derived from the codec and never written per widget: it
  decodes, encode is neither `undefined` nor `null`, and re-encoding lands on
  the same display. So `''`, `textDecoration: overline`, an out-of-bounds measure, `letterSpacing: 50%`, `borderRadius: -2em`, `opacity: 2` / `'40%'` / `1e-7` and `#ABC` all go
  to the read-only row, while the reversed two-line decoration and
  `opacity: 0.12345` (shown as 12.3) stay in their controls (display-stable,
  not byte round-trip), as do `textDecoration: none` and a boolean equal to its
  initial. `schema/noneLabel.ts` is what a select's unset row reads.
  `schema/scalarControls.tsx` holds the select
  (`optionsHere`: the values the engine takes, `offeredValues` of the spec's
  `choice`, without the key's `inert` ones unless the file has one;
  `withAuthored`, `choiceWord`; any string decodes), text (`lineText` /
  `textEntry`), of whose codec are the data-key and format pickers of
  `schema/pickerControls.tsx` (`widgetFor`
  takes the host's `refs` and gives a `ref` its picker where they carry that
  kind, else text; a font, a locale, a currency and a language are
  `schema/suggestControl.tsx` in either case, a text box that suggests the names in
  `refs` of its kind, a font's below its label), colour (`ColorValue`; decodes only what the chip's
  `isHexColor` draws) and
  checkbox (`CheckInput`);
  `schema/numericControls.tsx` the `StepperInput` ones (length with the
  `pt` badge + a hint of the other units, by whether the key takes `%` or `em`, and why ▲▼ are off over a
  relative length, and number, with the `pt` badge and no
  hint where its `unit` is `pt`, both encoded under the
  catalog's bounds, an unset one stepping from its placeholder, else the
  catalog initial, else 0, and from the bound that value is past
  (`schema/measureStep.ts`), each button disabled where its click writes nothing;
  an empty length or
  percentage keeps its badge, `unitWhenEmpty`; the fraction shown as % through `opacityPercent` /
  `fractionFromPercent`).
- `schema/composites.tsx` — `COMPOSITES`, keyed by `$defs` name, VALUE-IN /
  VALUE-OUT (no controller: one section serves the named-style form's draft
  and the live surfaces): `TextDecoration` (two checkboxes over the one
  value, `panel/DecorationBoxes.tsx`; either two-line order reads as both; the
  next value is `textLookOps.toggledDecoration`, so without
  `style.textDecoration.combined` ticking one clears the other), `ImageFit`
  (`FitSelect`; any string decodes) and
  `TextCombineUpright` (the `combineToken` / `combineWire` select; an
  unparseable shape is on the read-only row). The same map is the
  `composites` argument `surfaceFields` takes.
- `schema/fieldOffer.ts` (pure) — `offeredFields({ fields, own, capabilities,
  special, notOffered })` → the `OfferedField`s (`CatalogField` + `editable`): the
  ONE answer to which keys of an object get a row. A field where the engine has
  the key and the place offers it; else, only while the document sets it, a row
  with `editable: false`. `special` = the keys another part of the panel edits,
  never listed. `styleFields` and `KeyRows` ask it.
- `schema/styleFields.ts` (pure) — `styleFields({ surface, own, capabilities,
  vertical, special, needs })`: `offeredFields` for a place a style is written in; `needs`,
  the capabilities the place itself needs, are asked of each key too. Every
  `Style` key goes in, except one that is unset and whose `condition` the text
  direction does not meet (`conditionHolds`; `vertical: undefined` meets all); not
  offered are the ones the place does not take. A line's style is a shape of its
  own that can hold no other key, so only the keys of that shape go in there.
- `schema/styleRowList.ts` — `styleRowList(t, source)` → a `StyleRowList`, what the rows of
  any style are drawn from, whoever holds its values: `surface`, `fields`
  (`styleFields`), `values` and the `context` of `SchemaFields`, with what an `unset` row
  shows and the `fontFamilies` the font suggests. Each key also needs what the key catalog
  says an engine must have to take a style at that `surface` at all (`placeNeeds`): the
  `style` of the item, of the circle or, for a table's rows, of the table, `styles` for a
  named style, and `defaults` for the default text.
  `takesStyle(surface, capabilities)` is that question alone, which whoever offers
  something beside the rows asks. `StyleForm` and `DefaultsStyleSection` call it, and
  `styleRows`, which adds the cascade and the words of a place in an item.
- `schema/styleRows.ts` — `styleRows(t, props, { part, special })` → the `styleRowList` of
  one place of an item: its parts, `surface`, `base` (the keys an edit is written under), `cascade` and the
  ones of every style. `part: 'mark'` is
  the circle around a text, and `header`, `row` and `alternateRow` are a table's. The direction that decides which keys act is
  `verticalIn`'s, and of a char_grid `charGridVertical`'s; `context.wording` then names
  the alignment of its vertical lines. The host lays the rows out and applies the edits
  (`styleEdit(props, rows)`, but for the circle, whose edits name its own node):
  `styleTab`, `tableFillRow`, `stripeRows`, `TablePartFields`, `FrameStyleFields` and `TextMarkRows`.
- `schema/keyPlaces.ts` (pure) — where the panel shows each key of an item, of a
  part of one, such as its `box`, of a band, of the body, of the page, of the template,
  its document info or its defaults: `ownEditorKeys(shape)`, the keys an editor made for them edits,
  and `sectionKeys(shape)`, the rows of each section in order. A key is in one of
  the two at most (`keyPlaces.test.ts`, over the real catalog); one in neither is
  shown in 「その他の設定」. A key that becomes a row moves from the first table to
  the second. `wideRow(shape, key)`: the rows whose control goes below the label
  whatever its kind, for long choices (a QR code's `errorCorrection`, a table's
  `emptyBehavior`, a grid's `breakBefore`, manuscript paper's `writingMode`,
  `kinsoku` and `markup`, a band's `repeat`, the page's `orientation`,
  six style keys), a long
  label (the `gap` of the cards and of the body) or a long text (the template's
  `name` and `version`, the document's `title` and `description`),
  which `FieldRow` asks.
- `schema/keyRowList.ts` (pure) — which rows one object that is no style has:
  `keyRowList(t, read, capabilities, choice)` → the `fields`, `values` and
  `context` `SchemaFields` draws, or `undefined` where the object is written as
  something other than a map or `~`; `isWritable(read, target)` asks that alone, for
  what a form shows beside the rows. `choice.target` =
  `{ surface, path, base }`, `base` the keys from the node down to the object
  (`['row']` under a table). The page has no `path`, since no path names the root:
  its `base` is `['page']`, and the first edit makes the map. The template itself has
  no `path` and an empty `base`; of its keys those with an editor of their own are not
  read (`sections` holds all the content). With `section`, the rows of that section; without
  it, those of the keys in neither table of `keyPlaces`. `notOffered` = the keys
  that do nothing where the object stands: a row only while set, to be seen and
  removed; so is a key while the engine lacks a capability it or the object
  (`target.needs`) asks for.
- `schema/keyTarget.ts` (types) — `KeyTarget`, the `choice.target` above: apart from
  `keyRowList`, which reaches the panel's components, since the canvas names a box
  this way (`canvas/paperInkConvention.test.ts` refuses the import).
- `schema/keyEdit.ts` (pure) — `keyEditOp(target, edit)`: `fieldEditOp` of the object
  a `KeyTarget` names. An object its item needs stays as `{}` when its last key goes:
  designer-core's `removeKey` does that.
- `schema/KeyRows.tsx` — draws that list, one op per edit (`keyEditOp`): a
  section's rows as they are, the others in a `SchemaDisclosure`. `titleKeys` as for `SchemaDisclosure`. Mounted by `ItemPanel` for every item type, by
  `TableSettingsSection` for `row` and `header`, and with `section="content"` by
  the content tab: of an image (`fit`), a page number (`format`), a QR code
  (`errorCorrection`), manuscript paper (`markup`) and the cards (`gap`, in the
  data-source section). `RepeatSection`,
  `CharGridSection`, `RubySection`, `BoxSection`, `BandForm`, `BodyForm`, `PageSetup`,
  `DocumentMetaFields` and `DefaultsLocaleFields` (with the `refs` their rows suggest) mount it
  for their own sections; outside a
  `PanelSection` a section whose last row can go away hands over its own
  `fallbackFocus`. A table's sections go through `panel/SectionKeyRows.tsx`.
- `schema/NoEffectRow.tsx` — the row of an `editable: false` key: its value in
  the panel's words (`valueWords`), or the "can't be shown" sentence
  (`schema/unshown.ts`; an empty text and one of spaces get it too), its `line` or
  `panel.schema.readOnly.noEffect` as the row's
  note, and the ×.
- `schema/styleSections.ts` (pure) — `STYLE_SECTIONS`, the ONE table of which
  section a style key is shown in and in what order (Text / Vertical text & line
  breaks / Overflow / Fill and border / Opacity, titled with the decoration
  tab's own strings); `sectionsFor(surface)`, that table or a line's two sections, or the table with a char_grid's fill named alone
  (every key of `LineStyle` but the opacity in the first, in catalog order);
  `sectionsOf(fields, specs)` → `{ sections, rest }`, `rest` for a
  key in no section, an empty section left out; `usualFirst(fields, surface)` →
  `{ usual, others }`, for a form without collapsible sections (`usual` names the
  keys a section shows first, `NOT_USUAL` those of them a surface does not). It decides where a key is
  shown, never whether. `styleSections.test.ts` holds it against the known
  style keys.
- `schema/keyWords.ts` (pure) — the words of one key of one shape, looked up as
  `shape.key`: `emptyWord(t, shape, key)`, what an empty length or number shows
  where no layer sets a value and the catalog states none (`0` for
  `Style.borderRadius`, "auto" for a `rubySize`). A placeholder only: nothing
  writes it, no note names it and the ▲▼ do not start from it. `styleRowList`
  and `keyRowList` ask it, and the default text adds its font's.
  `helpOf`, the title and body of a row's `?` (`styleRows` and `KeyRows` ask it);
  `noteOf`, the note under the rows
  (a list's `overflowText`); `choiceWord`, the word of one choice, a style's
  (`styleOptionLabel`) where the shape has none of its own, and `choiceWordAt`, the
  place's own word (`SchemaContext.wording`) before it; `switchWord`, On or Off;
  `labelled`, a label and words as a summary joins them.
- `schema/valueWords.ts` (pure) — a value said without its control. `valueWords(t,
  context, field, value)`: where the key's widget can show the value (`shows`), the
  widget's own `words` of what it shows (a length with its unit, a fraction as the
  percentage in the field, a `TextDecoration` by its lines, a choice in its word); any
  other value as it is written, a boolean as On or Off, `''` for a map or a list. It
  lists no kinds. The row of a key without effect shows it, and `settingWord`, what a
  closed section says of a set key, is made of it: a choice in its word alone, any
  other value after its label.
- `schema/fieldLabel.ts` (pure) — `fieldLabel(t, shape, key)`: the label of a key
  (`panel.field.<key>`, or a string of its own for a key whose name means
  something else in that shape, such as a line's `color`), or the key itself where
  no catalog has one. `FieldRow`
  names the row, its buttons and its × with it.
- `schema/unworded.ts` (pure) — `unwordedKeys(fields, hasWord)` →
  `{ key, value }[]`: the keys (`value` `null`) and choices that have no word yet,
  a map's entries included, each once; `hasWordIn(chrome, shape)` answers whether a
  string table holds the label's or the choice's string. Only the gallery page
  lists them; `catalogLabels.test.ts` asks `hasWordIn` too.
- `schema/unshown.ts` (pure) — the ONE place that says why a row cannot show its value:
  `unshownOf(placed)` → `'sides'` (a value per side) | `'value'` (any other) | `null`, and
  what is said of it: `unshownSentence(t, why)`, what `ReadOnlyRow`, `NoEffectRow` and
  `NoEffectValues` show in place of the value, and `unshownSetting(t, why, label)`, the
  short words of `saidParts`.
- `schema/ReadOnlyRow.tsx` — a value the control cannot show (`shows` is
  false, or a kind with no control): the label, that it cannot be shown or
  changed here, and where to edit it (the template file), in a `wide`
  `PanelRow` group. The border sentence
  is for a per-side map only (a plain record; an array gets the generic one). Changes no value; the value survives edits around
  it, and only the row's clear button removes it. A key with no control and no value draws nothing.
- `schema/SchemaFields.tsx` — the renderer: places each field (control /
  read-only / nothing), one row per field, in the order given or in the
  `FieldBlock`s its `layout` prop makes of the fields that have a row.
  `setRows(fields, values, context)`: those of the rows that hold a value, for a
  closed section.
  `schema/FieldRow.tsx` puts one placed field in a `ui/PanelRow` (the
  label left, the widget's label-less input right) and reports what `schema/fieldChange.ts` answers (pure:
  the display a control was left in, and the display without the key
  (`unsetValue`'s `shown`) → a `FieldEdit`,
  or `null` for no edit).
  Only a moved value is an edit: a refused entry, a re-pick and a blur over
  the same display (`12` over the number 12) are not, the guard derived from
  `decode` like `shows`; emptying a `required` field (a declaration's `key`)
  is not either.
- `schema/ClearButton.tsx` — the × that removes a set key, named after its
  field (`panel.schema.clear`). `FieldRow` gives it to `PanelRow`'s `action`
  when the key has a value and is not required, on the read-only row too.
  `SchemaFields` reports the removal as an `onEdit` and moves the focus through
  `schema/rowFocus.ts` `clearRow`: the removal is drawn at once (`flushSync`),
  then the first control at or after the row's index takes the focus (not the
  `?` beside a label), else, or where the whole section went away, what the
  `fallbackFocus` prop answers once that is drawn (the disclosure's button,
  `DisclosureToggle` `buttonRef`, else its host's own answer; on a
  `BindingCard`, its 削除).
- `schema/capableFields.ts` — `capableFields(fields, capabilities)`, for a list's
  `bindings`: a gated key goes with its capability; `undefined` keeps all.
- `schema/SchemaDisclosure.tsx` — 「その他の設定」, closed by default; closed
  with values it says 「（{n}件設定済み）」 (n = listed keys the target sets),
  open it drops the count; the open state is never written; no field that has a
  row → no disclosure; an optional `footer` sits under the fields; `titleKeys`
  replaces the title's two strings where two stand side by side (a table's `row`
  and `header`). Open, it lays them
  out by `sectionsOf`: each section headed, `rest` last under a rule.
- `gallery/` (subpath `@shojiku/designer/gallery` via `gallery/index.ts`; NOT in
  the package barrel, so hosts never see it) — what the
  dev-only page `designer-app/gallery.html` mounts: `GalleryPage.tsx` (the
  subpath exports it as `SchemaGallery`, the name the page imports) draws
  `UnwordedKeys.tsx` (what `unwordedKeys` answers for the English words of the
  surfaces drawn from the catalog),
  `PanelRowGallery.tsx` (`ui/PanelRow` with each label-less input, at 255 / 237 /
  410px: the property panel, a card in it, a dialog), `UnsetValueGallery.tsx`
  (an item's unset fields over a fixed cascade: one row per source) — both
  draw their boxes with `Panel.tsx` (`Panel`, the widths `PANELS` /
  `PROPERTY_PANEL_WIDTH`) — then the schema gallery:
  `gallerySections.ts` `schemaGallery()` (pure:
  iterates over `style` then every `itemTypes()` surface through
  `surfaceFields` with `COMPOSITES`, keeps the FIRST field per kind / per
  composite name as a `GallerySection`, and its rows `unset` / `set` / `unshowable` /
  `outOfRange` from a per-kind `SAMPLES` table; `outOfRange` is derived
  from the field's lower bound minus one; `galleryCases` builds one field's
  rows) and `SchemaGallery.tsx` (one heading per section, one row per state
  over the real `SchemaFields`, the last `FieldEdit` printed beside the row,
  values never written back; `sections` replaces the catalog's in its test). Not named `schemaGallery.ts`: on a
  case-insensitive filesystem an import of `./SchemaGallery` without an
  extension finds that `.ts` file before `SchemaGallery.tsx`.
- Tests: `fieldEdit.test.ts`, `steps.test.ts`, `measureStep.test.ts`, `fieldChange.test.ts` and `unsetValue.test.ts` (pure),
  `fieldLabel.test.ts` and `unworded.test.ts` (pure),
  `SchemaItemFields.test.tsx` (an item's fields: value and source per layer, a
  style's underline taken off and put back, ▲▼ from the value shown), `catalogLabels.test.ts` (every known key has
  an en label, every known choice a word, the
  new strings in all six catalogs),
  `SchemaFields.test.tsx` (one case per kind on the real named-style fields
  over a live host: one changed line, empty removes, unchanged blur writes
  nothing, undo byte-identical; out-of-set enum; per-side map read-only;
  one value per `shows` leg on the read-only row),
  `SchemaClear.test.tsx` (which rows have the ×, its one removed line and one
  undo, the tab order, where the focus goes), `SchemaFieldKinds.test.tsx` (boolean / ref / map / opaque / unknown
  composite over fixture fields; what each control draws while unset and where
  its row puts it; a number stepped from its initial and `-0`; `overflowText` with its `+{count}`
  initial), `SchemaDisclosure.test.tsx` (the closed/count/open legs, opening
  authors nothing, and the draft host: nothing written until save, then one
  undo step). The hosts are `testkit/schemaHost.tsx`.
  `styleFields.test.ts` (pure): which keys get a row, per place, engine, document
  and direction; `panel/StyleSections.test.tsx` drives the decoration tab through
  `PropertyPanel` with a key `textGlow` added to the catalog,
  `panel/shapeRows.test.tsx` that of the form marks and of a line,
  `panel/textRows.test.tsx` that of a text, a page number and a list,
  `panel/boxRows.test.tsx` that of a container and the form of the three frames,
  `panel/paperRows.test.tsx` that of manuscript paper,
  `panel/tableStyleRows.test.tsx` that of a table,
  `panel/tableRowStyles.test.tsx` those of its header row, body rows, banded rows and a rule,
  `panel/closedSections.test.tsx` what a closed section says of each value in it,
  `panel/closedAgainstRows.test.tsx` that it names each value as its row does
  (every key, a list of values, more of them by the kind of the key, and four engines on
  the pure functions, a few on the panel; what the field of a value holds is in the
  closed text; a word a section has of its own is listed in the file; the styles of a
  table's rows and the chips of a rule are in it), and
  `panel/TextMarkRows.test.tsx` the circle around a text.
  `fieldOffer.test.ts`, `keyPlaces.test.ts`, `keyWords.test.ts` and
  `valueWords.test.ts` (pure); `widgets.test.ts` (pure): each kind of text is shown as
  it is written, and not at all with a line break;
  `keyRowList.test.ts` (pure): an object at a path, one of the document, and the document itself;
  `KeyRows.test.tsx`: a section's rows and the rest. Through `PropertyPanel`:
  `panel/keyRows.test.tsx` (a key `shade` added to every item type and to `row`
  and `header`: one row, one line, × back to the same bytes) and
  `panel/contentRows.test.tsx` (`fit`, `errorCorrection`, `format`),
  `panel/itemRows.test.tsx` (the settings of a repeat, the cards' `gap`, the four
  of manuscript paper and the two ruby sizes), `panel/boxKeyRows.test.tsx` (the size
  limits of every item type and in every place, and a `shade` added to the `box`),
  `panel/boxFields.test.tsx` (the fields of a `box` made by hand: the ranges, the last
  key of a rectangle's `box`, the capabilities),
  `panel/documentRows.test.tsx` (a band,
  the body and the page, with a `shade` added to each),
  `panel/documentInfoRows.test.tsx` (the template, its document info and its defaults,
  through `DocumentSettingsPage`) and `panel/tableRows.test.tsx` (a table's `cellPadding`, page settings, blanks,
  `visuallyHidden`, and the `row.minHeight` of fixed rows).
  `panel/namedStyleRows.test.tsx` and `panel/baseTextRows.test.tsx` drive a named style and
  `defaults.style` through the document settings: which rows, what an edit writes, what
  is refused, what cannot be shown, a key the engine adds, and older engines.
  `panel/StyleFormMore.test.tsx` (through `StylesManager`:
  closed + count, draft until Save as one undo step with the rows' edits,
  per-side map read-only and kept, create, capabilities) and
  `panel/DefaultsStyleMore.test.tsx` (placement, 「…（未設定）」, one
  key per edit, clear removes, undo, capabilities) hold their "More settings";
  `panel/DocumentSettingsPage.test.tsx` holds the capability wiring from
  the page down to both disclosures. `panel/ListBindings.test.tsx`
  drives a list's two disclosures through `PropertyPanel` (closed + counts,
  overflowText's initial / one line / undo, each card field as one op, the
  required key kept, the unused chip, each delete-confirm arm, add with the
  suggested name and its refusals, capabilities); `bindingsModel.test.ts`
  the pure half; `integration/wasm.test.ts` renders a list whose
  declaration format and overflowText were written by these ops.

## Diagnostics

- `diagnostics/DiagnosticsPanel.tsx` — localized rows; a row
  whose `path` is a place in the template (`templatePath`) is a button reusing
  selection to highlight on canvas; a
  mechanically-fixable row renders a sibling fix button →
  `onApplyFix(ops)` (one `applyAll`). It shows TWO kinds: the engine's
  `diagnostics`, and the GUI's own `advisories` below them. The empty
  state requires BOTH to be empty.
- `diagnostics/templatePath.ts` — pure: a diagnostic's `path` when it is a
  node path of the template (not one into params or definitions, and one
  `parsePath` reads), else `undefined`; the row's click and the
  unknown-item-key fix both ask it.
- `diagnostics/collisions.ts` — pure: which items' DRAWN TEXT lands on
  another item's, from the box index alone. `findTextCollisions(boxes)`
  compares each drawn line's own rectangle (`x‥x+width` ×
  `emTop‥emBottom`, and the axis-swapped `emLeft‥emRight` × `y‥y+height`
  for vertical writing), never the border box — a full-width heading's
  BOX legitimately spans items pinned inside it, so box overlap is
  normal in a correct document and carries no signal, while the drawn
  line separates the authored page size from a widened one. Abutting em
  bands do not count, and neither does a DEGENERATE line (the engine
  emits a zero-width `LineMetric` for a blank line inside a paragraph,
  where nothing is drawn) — hence the intersection-LENGTH form of the
  overlap test rather than four edge comparisons, which also makes an
  inverted rectangle fail safe.
  **Two items sharing a path are never compared, which is a structural
  blind spot worth knowing**: an item laid out repeatedly (a `repeat`
  cell child, one box per element) carries ONE path across every
  placement, so row 1's cell overrunning row 2's is invisible here —
  reporting it would read "`price` overlaps `price`". The same rule is
  what stops a wrapped paragraph colliding with its own stacked lines.
  Because those placements interleave on the page, the dedup key is
  order-NORMALIZED (JSON over the sorted pair — a separator character
  could be one an author put in a path) or the same pair reports twice.
  Bounded on three axes: lines per page (applied to the LINE LIST, since
  one item can wrap to arbitrarily many), pairs compared per document
  (the collision cap short-circuits only after a hit, so a long CLEAN
  document is the worst case), and collisions reported. Hostile /
  non-finite geometry degrades to no collision; pairs dedupe through a
  `Set`, never a plain-object table — the paths are document-derived.
  Known false positive: a stamp or watermark authored as a TEXT item
  over body text is text-against-text and will be reported.
- `diagnostics/AdvisoryRow.tsx` — one advisory row: its own filled-accent
  badge (a GUI reading, NOT an engine `code` — that namespace stays the
  engine's; deliberately not the `info` severity's outline, since the two
  kinds share one list) and a click selecting the first of the two items.
- The model's types and `findTextCollisions` are on the package's public
  surface (`exports/panels.ts`) beside `DiagnosticsPanelProps` — a host
  mounting the panel itself must be able to type the prop and build the
  list without reimplementing the rule.
- `diagnostics/fixModel.ts` — pure quick-fix registry: `fixFor(diag, read)`
  over a `Map` keyed by wire diagnostic code (a forged `code:'constructor'`
  must miss), returning the CANDIDATE resolutions — `{labelKey, labelArgs?,
  ops}[]` — or `null` when there are none (no dead button). One candidate is
  one button; `image_source_conflict` is the only code today with two, since
  only the author knows which source to keep. Hostile reads and stale paths
  degrade to no-op. `parse_error` is the one FATAL diagnostic it repairs — every other fixable
  code fires on a document that already parsed: when the engine
  names an unknown key on an item (`args.key`, with the item as `path`), the
  fix removes it — the only way back for a document the engine cannot parse,
  since the Designer has no source editor. `row_condition_scope_ignored`
  removes `when.scope` from the rule entry the diagnostic names — the only
  way to clear it without deleting the rule, since the rule editor
  deliberately never shows `scope`.
  - `diagnostics/fixWrites.ts` — the builders that WRITE a value rather than
    removing a key, split out because the obligation differs: a write puts a
    number the author never typed into the document, so the candidate carries
    that number and the button's label names it (nothing is authored that the
    label did not say). Covers the four missing-size codes (only the ABSENT
    dimension is written, at 100pt) and the overflow shrink (`box.w` minus the
    reported `over`). Every one returns `null` rather than computing on a
    non-finite arg, a percentage width, or a result that would be ≤ 0. **`unused_binding` is the one entry whose `diag.path` is not the
  node it edits** — the engine addresses the DECLARATION
  (`<item>.bindings.<name>`), so the item path is derived by stripping
  that suffix BY LENGTH using `args.name`, never by splitting at the last
  `.` (a binding name may legally contain dots).
