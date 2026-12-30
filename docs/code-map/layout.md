# Code map — engine/layout-box, engine/layout

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change. Granularity: file
> role + load-bearing contracts. Behavior/spec detail (defaults, caps,
> diagnostics, CSS semantics) lives in `docs/engine/` (layout-model.md +
> the feature pages), not here.

## engine/layout-box — pure box-model math (no fonts/params/assets)

- `lib.rs` — `Basis`: the `%` bases + em/rem font bases, plus the two
  overrides that exist because a slot is not a `%` base: `pct_w` (a row
  child's `%` widths resolve against the CONTAINER, not its share) and
  `fill_h` (a handed-down height, so `h` never has to mean two things).
- `insets.rs` — `Insets([f64; 4])` (CSS order): the padding sides and the
  content-box quantities derived from them (`top`/`content_x`/`content_w`/
  `content_h`/`outer_h`/`vertical`). `ResolvedBox::content_*`/`v_padding`
  delegate to it, and the four text block builders take it as their
  `padding`, so none of those four builders indexes `padding[i]` for these quantities.
- `resolve.rs` — guarded resolution, reporting to any `DiagnosticSink` (`resolve_x`/`resolve_y`/`resolve_edges`,
  `resolve_bounds_x`/`resolve_bounds_y` for a min/max pair, the
  `MAX_RESOLVED_PT` cap) + `clamp_size` (min>max>size CSS-order clamp).
- `resolved.rs` — `ResolvedBox`: one `OptBox` resolved (margins/padding/
  border-box, `margin_auto` flags, `w_or_fill`/`h_or_fill`/`content_*`/
  `border_h`/`v_margin`/`clamp_w`/`clamp_h`/`auto_h`/`used_h`/`outer_reach` helpers — `outer_reach(w, left)` is how far
  the margin box's right edge reaches from `left`); deliberately y-less — vertical
  placement is the walk's job. `h_or_fill` reads `Basis.fill_h`, the height a
  parent HANDS DOWN (a `stretch` row's cross size, a column child's `flexGrow`
  share) — kept apart from `Basis.h`, which stays purely the `%` base.
- `flex.rs` — flex distribution math, axis-generic pure fns
  (`main_spacing`/`cross_offset`/`centered_start` — the start of a span
  centered in an extent, the centering formula the layout engine's
  image, QR, anchor, `char_grid` and ruby placements share —
  `auto_share`/`equal_share`/`grow_shares`);
  `flex/item.rs` — `FlexItem { basis, weight, min, max }` (`FlexItem::outer`
  builds one from an outer basis + border-box bounds + main margin,
  `FlexItem::fixed` a weight-0 unbounded one);
  `flex/lengths.rs` — CSS §9.7 resolution of flexible main sizes (`FlexItem` →
  `resolve_flex_lengths`): the bases clamped to their bounds decide grow or
  shrink (`hypotheticals_fit`, which the column planner also calls to decide
  whether it grows), an
  item that cannot grow (when the row grows: weight 0 or a basis above `max`)
  or shrink (when the row shrinks: a basis below `min`) is frozen at its
  clamped basis, then grow by `flexGrow` weight (when the unfrozen weights add
  up to under 1, a round distributes only `min(room, initial free space ×
  weight sum)`, CSS step 4b: `distributable_space`) or shrink in proportion to
  the bases. Each round clamps the unfrozen items (floored at zero, so an
  outer bound made negative by a negative margin acts as 0) and sums the
  violations: zero ends the loop, positive freezes the min violators, negative
  the max violators (`clamp_unfrozen` / `freeze_violators`); the unfrozen
  items are sized again next round. Loops over NUMBERS only — one round per
  freeze, at most n — so children are placed exactly once.
- `grid.rs` — track math (`equal_track`/`track_offsets`, plus `gaps_total` — the
  gaps between n tracks — and `span_extent` — tracks + gaps in a row/column).
- `fuzz.rs` (+ `fuzz/flex.rs`, `fuzz/resolve.rs`, each with a `tests.rs`;
  replayed by `tests/fuzz_corpus/`) — doc-hidden harnesses for the `box`
  fuzz group: `flex` drives `resolve_flex_lengths` and the spacing/share
  fns over a text row (settings line, then one item per line), `resolve`
  drives `resolve_x`/`resolve_y`/`clamp_size` and the grid track fns.
  Sizes are asserted finite for any input, and bounds and the free-space
  sum only for values a caller can pass (finite, within
  `MAX_RESOLVED_PT`, bases not negative, each `flexGrow` weight 0 or at
  least `f64::MIN_POSITIVE`). `resolve_edges` is not driven (an
  `EdgeSpec` comes only from the template parser). Map of the fuzz crate:
  [verify.md](verify.md).

Wire types stay in core; content measurement stays in layout.

## engine/layout/src — positioning

- `limits.rs` — **`LayoutLimits`**: the host-settable limits of this crate
  (`maxPages`, `maxListEntries`): the fields, the defaults, the rows
  (`SPECS`, each most with its reason) and `set`; implements
  `shojiku_core::limit::Table`. Read from `LayoutInput.limits`:
  `FlowLayouter` keeps a copy of the page limit, and both list builders read
  the entry limit. `pages_setting` is the `setting` of a `page_overflow`. `limits/tests.rs` takes every field apart, so one without a
  row fails.
- `engine.rs` — module root: shared engine state; the
  `LayoutInput`/`LayoutOutput` `{ document, boxes, margin, diagnostics }`
  wire; `Ctx` (the `inherited` style cascade, the `scope` data axis
  (borrowed from the params: layout owns no `Value`),
  `diags: Reports`, the once-per-key warning ledgers that `begin_measure`
  parks, and `page_margin`, the resolved
  page margins the cut marks read). `Atom` lives here (`Atom::boxed` — a leaf atom
  that records its `ResolvedBox` and takes the vertical margins); `Basis` re-exported.
- `engine/reports.rs` — `Reports` (`Ctx.diags`): the diagnostics reported so
  far AND the path of the item being laid out. `enter`/`leave` are the ONLY
  way that path moves, and `path()` is what `PlacedBox`es are addressed with.
  `push` gives a diagnostic without a path the current one, so the deepest
  node wins, a diagnostic that named its own location keeps it, and one
  raised before any descent stays unlocated (document scope). It implements
  `DiagnosticSink`, which is how free functions, the flow paginator and
  `shojiku-layout-box` get located without a `Ctx`. `mute`/`unmute` discard
  what a measure pass reports, uncounted; it keeps what a
  `DiagnosticCollector` keeps, and `finish(omitted)` is that collector's.
- `engine/assemble.rs` — `layout()` itself (and `MAX_LAYOUT_FINDINGS`, the
  limit per severity `Reports` gets; `layout_findings_omitted` counts the
  rest): cascade root, page basis
  (margin box; degenerate axes fall back), body walk, then per-page
  header+body+footer assembly in sheet coordinates. Re-exported so
  `engine::layout` is unchanged. Spec: `docs/engine/layout-model.md`.
- `engine/path.rs` — `placed_box(path, id, rb, w, h)`: the ONE
  structural-path placement builder every atom calls (id-less items
  included). Plus `line_placed_box` (endpoint bounding box) and
  `placed_box_rect` (an explicit rectangle — the deferred anchored marks,
  whose geometry comes from another item's placement).
- `engine/anchor.rs` (+ `anchor/band.rs`, `anchor/defer.rs`,
  `anchor/index.rs`, `anchor/resolve.rs`) — cross-item
  anchoring. An `item:` on a `line` endpoint, or `anchor:` on an
  `ellipse`, makes that item ABSOLUTELY POSITIONED (CSS anchor
  positioning requires it): the walk draws nothing, reserves nothing, and
  pushes one `PendingAnchor` onto `Ctx.pending_anchors` — built ONLY in
  `anchor/defer.rs` (`defer`, plus `defer_ellipse`, which also applies the
  unanchored ellipse's positive-size guard per authored axis); `assemble.rs`
  drains them after the per-page loop, so the box index they read is
  already in sheet coordinates and anchored items paint LAST on their
  page. The page is the TARGET's page, which is what makes
  `anchor_cross_page` precise. `anchor/index.rs` (`TargetIndex`) keys
  placements by id then page: a body item resolves on its id's FIRST page,
  while a header/footer copy — `layout_band` runs once per page and pins
  what it deferred via `pin_to_band_page` — resolves on its OWN page, and
  draws nothing (silently) where the id is placed only on other pages.
  The drain enters each record's `path` while it resolves it
  (`Reports::enter`), since it runs outside every item. `band.rs` reads the target's inked band
  from `PlacedBox.text` (`Lines`/`Columns`), falling back to the border
  box; an unsized oval takes that band plus `BAND_PAD_FRACTION` clearance,
  the deferred analogue of the text `mark:` overlay's `DEFAULT_PAD_EM`.
  An `offset` is capped against `MAX_RESOLVED_PT` here — it is the one
  endpoint value that never passes through `resolve_x`/`_y`. The cap is on
  where the point LANDS (target edge point + offset): `anchor_point`
  returns the first out-of-range resolved coordinate (`x` before `y`), and
  `length_out_of_range` carries that value and the anchored item's path,
  like every anchor fault.
  **`Ctx.pending_anchors` is parked by `begin_measure`/`end_measure`**: a
  throwaway measure pass (flex cross-size, table row, grid cell) would
  otherwise leave a record behind and the item would be drawn twice. Hidden (`visible:`) deferred items are STAMPED by
  `visibility::blank_since` / `Ctx::blank_child` rather than dropped — a
  deferred item never rides the atom that blanking transforms.
- `engine/translate.rs` — whole-item y/x shifts in place, on items taken by value,
  recursing into clip groups.
- `engine/resolve.rs` — thin `Ctx` bridges to layout-box; page-margin
  resolution; `resolved_chain` (the font-resolution funnel); the layered
  `resolve_style` (engine default ← inherited ← named styles in listed
  order ← inline). `engine/resolve/sane.rs` — the per-scalar sanity
  guards every layer feeds (`color_or_black`, `sane_font_size`,
  `sane_line_height`, `sane_letter_spacing`, `sane_border_width`,
  `sane_line_width`, `sane_opacity`); the caps and fallbacks behind them
  are `shojiku_core::facts`'s range consts (`FONT_SIZE`, `LINE_HEIGHT`,
  `LETTER_SPACING`, `BORDER_WIDTH`, `LINE_WIDTH`, `OPACITY`), which the
  key catalog publishes too: font size and line height cap at 1000 each —
  chosen so their PRODUCT, the tallest admitted line box, is exactly
  `MAX_RESOLVED_PT` — and one stroke cap bounds both stroke widths. The guards run at USE,
  not in the cascade, since an inherited value can be hostile too.
- `engine/flow.rs` — the flow item walk; `engine/flow/layouter.rs` —
  `FlowLayouter`, the paginating cursor (page breaks, the
  `maxPages` runaway cap, atom placement = vertical fit + horizontal-overflow check;
  `region_h` is the region's height and `remaining` the height from the
  cursor to the region bottom).
  `PageBuilds` is a list of pages that starts with one page and has no way to
  remove one, so `last_mut` always returns a page; `page_at` returns `None`
  only when the page limit is reached.
- `engine/absolute.rs` — `absolute_atom`, the ONE per-kind dispatch for an
  item placed at its authored `box.y`: band items, absolute-body items and
  container children with `box.x`/`box.y` (called from
  `place_absolute_items` below, `flex.rs`, `grid.rs`). `Placement` (`Band` / `Body` /
  `Container { depth }`) carries the only differences: `page_number`
  draws only in a band, each placement raises its OWN rejection code for
  `page_number` / `repeat` / `repeat_flow` / `page_break`, and a nested
  container lays out one level deeper. `authored_dy` resolves a child's
  authored `box.y` (0 without a box or a `y`). Returns `(atom, dy)`; the caller
  emits it. Also `place_absolute_items`, the ONE item walk a band and the
  absolute body share (`child_visibility` verdicts, `items[i]` path
  segments, a hidden item blanked via `draw_mark`/`blank_since`), handing
  each atom to `sheet.rs`'s `emit_placed`; flex and grid walk their own.
- `engine/band.rs` — header/footer band (`repeat` page filter, the band's
  path segment, pinning its deferred anchors to the page) over
  `place_absolute_items`, + `page_number_atom` (vertical_rl routes to
  `vertical_text_block`).
- `engine/sheet.rs` — `emit_placed`, the ONE tail EVERY band and
  absolute-body item goes through (translate onto the page + the
  sheet-edge check). No arm emits by hand, `line` included.
- `engine/visibility.rs` — `visible:` at layout time: `Visibility`
  (`Draw`/`Hidden`/`Collapsed`) computed ONCE per child list by
  `child_visibility` (the predicate's array path is O(params length) and its
  faults are pushed at evaluation, so a second pass would double both cost and
  diagnostics). Hiding has two mechanisms because the walks differ:
  `Ctx::hide_mark` (taken before the child is laid out) + `Ctx::blank_child`
  strip an ATOM the flex/grid walks hand back AND stamp the anchored items
  deferred meanwhile, which never ride the atom, while `draw_mark`/
  `blank_since` bracket the walks whose arms push straight into the pages and
  return nothing (a split text block, a table, a `repeat`), from the page that
  was last when the item started — pages a hidden item opened stay, since it
  still reserves what it would have occupied. A
  `page_break` whose predicate fails is always `Collapsed`: it reserves no box,
  so "reserve the box, paint nothing" has nothing to mean for it.
  Every placement walk consults the verdict — flow (whose gap accounting keys
  off "has something been placed", not document position), band, absolute body,
  `flex.rs`'s `kinds` pre-pass AND its loop, `grid.rs`'s `n_grid` +
  `plan_cells`, and `intrinsic/leaf.rs`'s container measurement (a collapsed
  child adds no width and no gap).
- `engine/overflow.rs` — the horizontal-overflow POLICY (each comparison is
  `fit.rs`'s `exceeds`), all three bounds in one file so they read against
  each other. Each emits its OWN number-only code (`sheet_overflow` /
  `child_overflow` / `grid_column_overflow`) rather than a free-text
  `{detail}` arg, which would hand a translating consumer a whole English
  sentence it can only pass through — one code per reason, since a shared code with a
  `{where}` arg would leak an English enum value the same way. The rest
  of the family lives beside its own sites (`flow_item_overflow`,
  `flex_row_overflow`, `vertical_text_overflow`). The three here:
  `check_sheet_edge` (band / absolute-body item vs the PAPER — reaching
  into the page margins is a deliberate escape hatch, and the sheet edge
  is derived as `basis.x + basis.w + page_margin[1]`, so no page width is
  carried on `Ctx`; a BOX-LESS atom — a `line` — falls back to its placed
  endpoint bbox, which is the rectangle the stroke inks),
  `check_child_right` (column / absolute box child vs its parent's
  content box; states the overflow MAGNITUDE and never a side, because
  `cross_offset` has not run yet and `alignItems: center`/`end` push the
  excess LEFT), and `check_track_width` (grid child vs its column-track
  run, reported as `grid_column_overflow` with the run's track count; the
  row axis is `grid.rs`'s `grid_row_overflow` / `grid_span_overflow`).
  A filling item (`rb.w` unset) is never checked; each fires inside the
  child's own `items[i]` mark. The flex ROW check stays in
  `flex/offsets.rs::plan_row` — it speaks for the whole row, which is why
  row children are excluded from `check_child_right`.
- `engine/decoration.rs` — box decoration shared by text blocks/containers/
  repeat cells/images/table frames. RESOLVES only: `decoration_paint` turns
  a style into a `DecorationPaint` (and raises every decoration warning
  exactly once), `push_decoration` = that plus one `emit`; returns the
  `Corners` painted so `overflow: hidden` clips to the same box.
  `decoration/paint.rs` — the resolved paint + the PURE emitter over it
  (uniform border stays ONE `RectShape`; per-side/`double` emit
  edge-centered bands via `push_side_borders`, dashed sides a stroked
  centre `Line`). Replayable at any height, which is what lets a
  pagination fragment redraw the whole box at its own size.
  `decoration/dash.rs` (`dash_pattern`, the pure
  keyword→interval table, floored); `decoration/radius.rs`
  (`corner_radius`/`resolve_corners` — `borderRadius` → `Corners`, per-axis
  `%`, hostile values → square; `warn_radius_ignored` shared reporter);
  `decoration/side_colors.rs` (`one_color` — whether the four sides draw one
  colour, also asked for a table's inner grid).
- `engine/flex/child.rs` — placing and measuring ONE flex/grid child
  (`flex_child_atom` + the parked `measure_row_cross`), split from `flex.rs`
  for the line budget.
- `engine/asset_keys.rs` — **`AssetKeys`** (`Ctx::asset_keys`): the
  `shojiku_image::asset_key` of each image item, worked out once per layout
  and kept by the item's address (a cell lays one item out per element, and
  a long `src:` is keyed by a digest). Layout must not copy or build an
  `ImageItem`, or an address could name two.
- `engine/atoms.rs` — rect/image/line atoms (rect routes through
  `push_decoration`; an anchored line returns an EMPTY atom and defers to
  `engine/anchor.rs`); margins are added to atoms via
  `with_vertical_margin` (the leaf atoms with a resolved box call it through `Atom::boxed`; the text paginators and bands call it directly), so flow/absolute/container placement space them
  identically. `engine/image_fit.rs`'s `fitted_size` is the shared
  `object-fit` math and `fitted_image_item` the shared image item built from
  its result (centered in the content box, wrapped in a `Clip` for an SVG or
  an overflowing size; both used by `engine/table/content.rs`'s image
  cells), with a drawn side over `MAX_RESOLVED_PT` replaced by the
  `contain` size and reported `length_out_of_range` — `none`/`cover` are
  the fits a content box does not bound, and the renderers scale every
  path and pixel by the drawn size; BOTH sites wrap the shape in
  a `Clip` when the fitted rect overflows the content box **or**
  `Asset::clips_to_viewport()` — i.e. always for an SVG, whose paths may
  sit outside the `viewBox` the fit math measured.
- `engine/cell.rs` — the ONE slot-filling, data-scoped cell shared by
  `repeat` and table `cell:` columns: `layout_cell_slot(cell, CellSlot,
  Scope) → CellFill` (definite or auto-height slot); also
  `begin_measure`/`end_measure` — mutes the `Reports` AND parks the warning ledgers so a
  measure pass is silent without eating the render pass's warnings.
- `engine/container.rs` — container box + cascade push/restore +
  `guarded_image_atom`; `clip_children` (`overflow: hidden` wraps children
  in a `Clip`).
- `engine/flex.rs` — `layout_box_children`, the shared container/cell
  child-walk: children with no authored `box.x`/`box.y` are flex items
  (column default, `direction: row` side-by-side), others stay absolute;
  `Atom.rb` carries each child's `ResolvedBox` so offsets never re-resolve.
  `engine/flex/kind.rs` (`FlexKind` — the participating-child
  classification + its authored-box accessor);
  `engine/flex/slots.rs` (`Slot`/`emit_slots`, the document-order tail
  the grid walk shares, `Slot::flex_atoms` — the atoms of the flex/grid
  items among the slots — `flex_participants` — the non-collapsed children
  `FlexKind::of` accepts, with their indices, which the flex walk, the grid
  count and the grid cell assignment share, plus `h_auto_shift` — the horizontal offset from the
  left/right `auto` margins or the cross `align`, also read by column flex and flow tables — and `h_auto_margin` — horizontal-only ON
  PURPOSE: its consumers include grid cells, `char_grid` sheets,
  `repeat_flow` cards and both text paginators, and grid cells already
  absorb vertical autos via `cross_offset`);
  `engine/flex/offsets.rs` (the ROW side: `plan_row` reads each unsized
  child's `flexBasis` — `content` measures through `engine/intrinsic.rs`
  — and hands the set to `resolve_flex_lengths`, then `row_cross` aligns.
  The row-level `flex_row_overflow` check lives here and fires AFTER
  resolution, so a row that shrank to fit stays silent; the per-child
  checks are in `engine/overflow.rs`);
  `engine/flex/column.rs` (the COLUMN side: `plan_column` — `flexGrow` on
  the column's MAIN axis. Unlike a row it must MEASURE first, because a
  column child's basis is its content height, which nothing knows before
  placement; parked, budgeted, and skipped entirely when no child
  authored a positive `flexGrow`. Grows only — never shrinks, and the
  reason is on docs/engine/flex.md; it grows only when `hypotheticals_fit`
  holds. A child not drawn at `Basis.fill_h` (`FlexKind::draws_at_fill_h`:
  checkbox, table, ...) is a weight-0 `FlexItem::fixed`, as is any child
  without a weight; a child with no atom is not counted (no height, no
  gap, weight 0). The measure returns each child's outer height
  and its vertical margins (taken from the atom's resolved box), and
  `minHeight`/`maxHeight` get those margins added so the bounds are outer,
  like the row's. Plus `column_offsets`);
  `engine/flex/baseline.rs` (`alignItems: baseline` via first-text
  baselines).
- `engine/intrinsic.rs` — max-content (intrinsic) width: the ONE machine
  the flex row planner and the grid's `auto` columns both read.
  Deliberately NOT a discarded layout pass — it builds no `LayoutItem`
  and never calls `flex_child_atom`, so a row nested in a row stays
  linear instead of `2^depth`. The `MAX_CONTAINER_DEPTH` bound sits on
  `measure_kind`, the RECURSION point, not on the public entry: the
  container walk's own check fires at layout time, after this walk has
  already descended the subtree. Clamps to `MAX_RESOLVED_PT`. Returns `Option<f64>`;
  `None` = no defined intrinsic width, and the caller keeps its
  share-based behavior. `engine/intrinsic/leaf.rs` — the measured kinds:
  horizontal text (longest paragraph at its drawn length,
  `wrap::max_content_length`; `spans` through
  `text/rich.rs::rich_max_content`) and containers (Σ children + gaps in a `row`, the widest
  in a `column`; collapsed children skipped). `outer_max_content` — the
  width one child or cell takes (`w` or max-content, within its non-`%`
  `minWidth`/`maxWidth`, plus side margins), shared by the container walk
  and the grid's `auto` columns.
- `engine/link.rs` — `link:`: `resolve_link` (scope-aware interpolation) +
  `check_link_url` (scheme allowlist + length/control/7-bit-ASCII gates, then
  `URI_EXCLUDED` bytes and an `@` in the `http`/`https` authority; each check
  after the ones before it) — layout is the trust boundary; renderers emit what
  the tree carries. Plus `linked`,
  the `PlacedBox.linked` stamp: it reads the DRAWN items (mirroring
  `render-pdf/annot.rs`, clip recursion included) rather than the five
  `resolve_link` call sites, which is what makes one function answer for
  plain / rich / vertical / per-span / image and report false for a URL the
  gate dropped.
- `fuzz.rs` (+ `fuzz/tests.rs`, `tests/fuzz_corpus/`) — the doc-hidden
  fuzz harnesses. `link_url`: calls `check_link_url`, returns a `LinkPaths`
  (which result `check_link_url` returned, set from its `Err` variant) and
  asserts every accepted URL is the trimmed input, within `MAX_LINK_URL`, only
  bytes `0x20..=0x7E` outside `URI_EXCLUDED`, on the scheme allowlist, and
  free of an `@` in an `http`/`https` authority (its own authority scan). The `text`
  group, one file each: `fuzz/wrap.rs` (`wrap_spans_hung`),
  `fuzz/shape.rs` (`shape_run`), `fuzz/overflow.rs` (`fit_font_size`,
  `clamp_with_ellipsis`, `clamp_line` — `pub(crate)` for this and
  re-exported from `engine.rs` with `MIN_SHRINK_FONT_PT`),
  each returns a `*Paths` that records which checked branches the input ran,
  and the replay asserts that some seed runs each one; `fuzz/input.rs` parses the `key=value`
  settings line and owns `text_chain`, the one list of chain faces (BIZ UD
  Gothic, not the default UDP: trimming never narrows the proportional face's
  brackets, which are already half an em wide).
  `FontFace::glyph_count` exists for the shape harness. Map of the fuzz
  crate: [verify.md](verify.md).
- `engine/meta.rs` — `document:`: `document_metadata` (interpolates each
  field through the shared binding funnel) + `check_meta_text` /
  `check_meta_language` — the same trust boundary as `link.rs`, and the
  language gate is load-bearing (`xmp-writer` writes a language tag
  RAW while it escapes every other value). A gate REJECT is terminal:
  the title→`name` and language→`defaults.locale` fallbacks cover only
  an ABSENT value, never a refused one.
- `engine/qr.rs` — `type: qr_code`: layout-time qrcodegen encode →
  RLE-merged module `RectShape`s; scope-aware content, so per-element in
  cells.
- `engine/list.rs` — `type: list`: scope-aware array → one line/entry,
  per-entry ellipsis, overflow `{count}` line; routes `VerticalRl` to
  `engine/list/vertical.rs` (right→left columns, axis-swapped overflow
  column, shared `vcol` down-clamp). `EntryKeys` carries the array's TWO
  identities to each entry — the AUTHORED key (`Scope.array_key`, the
  asset identity `shojiku_image::cell_asset_key` must keep matching) and
  its definitions-catalog path (`Scope.catalog_key`, joined with the
  enclosing scope's for a nested source, which is what makes a nested
  entry's field specs resolve at all).
- `engine/predicate.rs` — the shared `{ key, equals? }` truth table
  (`eval_predicate` → Apply|Skip|TypeMismatch|NotBool), `Ctx`-free; used by
  form marks AND table conditional row styles.
- `engine/marks.rs` (+ `marks/presence.rs` — `mark_drawn`, the
  binding→draw/skip evaluation, scope-aware) — `type: ellipse`/`checkbox`:
  box-reserving atoms whose geometry is params-independent (blank↔filled
  one-template invariant); `shape_paint` = the ONE unified-Style→uniform-
  paint reduction shared with the text mark; emits `LayoutItem::Path`.
- `engine/grid.rs` — static grid (`box.type: grid`): cells are assigned
  BEFORE tracks are sized, because an `auto` column is sized from the
  cells placed in it and a spec's column COUNT is knowable without any
  size; then fill order + auto/explicit row heights + spans (the
  row-track `grid_row_overflow` / `grid_span_overflow` checks are here; their column-axis mirror is
  `engine/overflow.rs::check_track_width`);
  `engine/grid/cells.rs` (`plan_cells` — the assignment pre-pass, run
  ONCE because `clamped_spans` warns; it carries each child's `FlexKind`
  so the later passes are handed the classification rather than
  re-deriving it. `auto_column_widths` — per-column widest
  `outer_max_content`, single-column cells only; `measure_auto_rows` — the parked pass that
  gives the `fr` ROW split the auto rows' heights, single-row cells only
  (a span's contribution is genuinely circular there, unlike on the
  column axis); `spec_columns`, which clamps SILENTLY since
  `column_tracks` still emits `grid_tracks_clamped`);
  `engine/grid/tracks.rs` (track resolution, `auto` columns clamped
  together into the container by `clamp_autos`, `fr` leftover via
  `grow_shares`; `row_tracks` returns an `FrRows` so the `fr` split can
  be RE-run once the auto rows are measured);
  `engine/grid/span.rs` (`Occupancy` + pure fill-order placement; a
  `Search` per span size goes on from the last place it looked at).
- `engine/repeat.rs` — imposition/n-up: `place_repeat` tiles a data array
  into a rigid columns×rows grid, paginating; `breakBefore: auto` starts
  at the flow cursor with a shorter first page; emits per-page box-index
  fragments via `Fragments`. `repeat/pages.rs` (the PURE page math:
  `first_page_rows`/`GridPages::locate`/`page_rows`/`page_top`);
  `repeat/marks.rs` (cut marks / registration marks: pure `cut_marks` geometry +
  `Ctx::place_cut_marks`); `repeat/cell.rs` (`layout_cell` — the repeat
  face of the shared cell, always-definite slot).
- `engine/repeat_flow.rs` — flow repeat: one element-scoped auto-height
  card per element, stacked and paginating card-by-card; emits `Fragments`.
- `engine/char_grid.rs` — `type: char_grid` (genkoyoshi): `GridPrep`
  resolution; flow places full sheets, one at a time; bands/absolute/containers
  draw ONE sheet and report what is left over (`char_grid_overflow`).
  Submodules: `sheets.rs` (`Sheets` — the content cut into sheets one at a
  time; the flow takes them until none is left or the layouter is
  `truncated`; there is no count of sheets), `geom.rs`
  (pure cell/block → page-coordinate math, writing-mode aware;
  `along`/`across` = n cells' extent), `clamp.rs` (`clamp_markup` —
  large-writing scale/placement clamps), `markup.rs` (`markup: aozora` parse →
  segments + `RubyWarning`s, and each warning's diagnostic), `cells.rs`
  (`Cells`, an iterator over the cells in line order, under the rules of one
  `Fill`: school kinsoku via `cells/place.rs`, tate-chu-yoko
  via `cells/combine.rs` (`CombinedDigits`), sheet breaks, `Indent`;
  `cells/span.rs` — large-writing n×n block placement; `cells/align.rs` —
  post-assignment end-shift),
  `glyph.rs` (`CellFrame` + per-cell placement incl. vertical one-cell
  columns), `sheet.rs` (per-sheet atom: stroked cell rects + shared
  `TextBlock`s; `Missing`, the unmapped characters of the drawn sheets,
  reported once per item), `ruby.rs` (`base_runs` — a sheet's readings, each
  divided over its base run's lines; `Divided` carries one over the end of a
  sheet; readings along base runs, scale-aware,
  vertical readings ride the GSUB `vert` path).
- `engine/table.rs` — table root: `place_table` flow pagination, repeating
  headers, table-level `keepTogether`, **`header_label`** (the ONE place
  a column or `headerGroups` label becomes a drawn string — routed
  through `resolve_content` against TOP-LEVEL params, since header chrome
  is document-level; brace-free labels resolve to themselves, which is
  why the change was byte-neutral for existing templates), and the shared `Fragments`
  (`engine/fragments.rs`: per-page item box-index rects used by table/
  repeat/repeat_flow). Submodules: `table/geom.rs` (column widths/row
  heights/`cellPadding` guards, `cell_inset`/`cell_outset`), `table/rows.rs` (`Cell`/`CellContent`
  dispatch + `CellPath` — where a cell's CONTENT is authored, ONE address
  per cell serving BOTH the diagnostics descent and the box-index path
  (`segment()`): `Column(n)` → `columns[n]`, `Group(n)` → a
  `headerGroups` cell's own `headerGroups[n]`, and `Synthesized` (the
  uncovered trailing header cell) → no segment, so no box and diagnostics
  stay on the table. The row passes that
  descend per cell (`measure`, `row_atom`'s draw loop) share
  `segment()`; prepare's binding resolve descends into `columns[{col}]`
  itself — and `row_atom`; vertical text cells fill via
  `vertical_text_block`), `table/rows/measure.rs` (`measure_row`: auto-row
  height, measuring via `column_extent` — the untrimmed upper bound of the
  drawn column, which the wrapper therefore keeps whole), `table/rows/prepare.rs`
  (the row element every `cell:` column's `Scope` borrows),
  `table/rows/cell.rs` (`cell:` columns:
  `measure_cell`/`cell_container` — the cell fills the column rectangle;
  `cellPadding` does not inset it),
  `table/span.rs` (spanning header groups + `merge_empty`, the
  spreadsheet-style merge: a value extends right over the empty cells
  after it, unit-tested in `span/tests.rs`; a
  `header.visuallyHidden` table hides this row too — it is header chrome
  that repeats with the labels, and its cell placements are stamped
  `hidden` alongside the label row's),
  `table/content.rs` (`cell_qr`/`cell_image`), `table/style.rs`
  (grid-border fold, zebra, `valign_of`/`cell_valign` — the authored
  fold that tells "unset" from "resolved to the initial value", and a
  cell's `verticalAlign` fallback through the table's own layers: body
  cell → row's authored value → table, label → header → table, group →
  table; `resolve_row_style` returns the row's authored value beside its
  computed style; `style/conditional.rs` —
  `apply_row_conditions` overlaid after zebra, warned once per entry),
  `table/atom.rs` (bounded non-paginating table atom for container/
  absolute/band/grid-cell contexts).

### Text subsystem (`engine/text*`)

- `engine/text.rs` — the text atom: routes `spans` to rich, applies `ruby`
  to every finished surface; shared `align_x`/`valign_offset`; re-exports
  `decoration_specs` (the ONE metric→`DecorationSpec` home — 0, 1 or 2
  specs, underline first) and the `vcol`
  helpers.
- `text/resolve.rs` — the ONE binding choke point: `resolve_content`/
  `resolve_binding` shared by text `data:`/interpolation, spans, qr_code,
  char_grid, table columns, list entries. Takes the OWNING item's
  `&Bindings` explicitly (never `Ctx` state); a declared name resolves
  with the declaration's key/scope/placeholder (inline `:format`
  overrides); `placeholder` suppresses missing-data warns for blank
  values.
- `text/block.rs` — wrapped+aligned plain block: border-box padding,
  overflow-policy dispatch, min/max height clamp; `block/lines.rs` (plain
  line placement, hanging-aware); `block/glyphs.rs` (missing-glyph scan);
  `text/height.rs` (definite-height overflow bookkeeping shared
  plain+rich: `BoxHeight` (Auto / Authored / Filled: where a horizontal
  block's height comes from; Filled is the parent-handed-down `fill_h`,
  which `maxHeight` caps), `block_height`, `fit_vertically` → reserved
  height + content top + `(top, bottom)` slack + `capped`,
  `warn_block_overflow`); `text/overflow.rs`
  (policy math: `largest_fitting_size`, the ONE `shrink` bisection, which `fit_font_size` and the vertical
  `fit_columns_size` each call with their own fit test;
  measured-`…` clamp, line-end-kinsoku-aware); `text/overflow/clamp.rs`
  (the clamp's cut-point search: prefix widths known from one shaping of
  the line (and one more of its leading Common, Inherited or Unknown chars),
  else at most `MAX_SHAPINGS` prefix shapings — linear in the
  line length; the shaping is a closure so a test counts it).
- `text/paginate.rs` — flow text pagination: auto-height flow text splits
  at line boundaries table-style; `split_block` finds the splittable block,
  while the box travels as DATA on the `Ctx::split_chrome` channel
  (`text/chrome.rs`) — the decoration redrawn per fragment at that
  fragment's height, and the reserved slack `verticalAlign` distributed
  (leading slack on the first fragment, trailing on the last);
  `RubyCarry` re-anchors fragment ruby.
  `text/paginate/vertical.rs` — column pagination for vertical blocks
  (whole-column fragments re-anchored per page; no vertical slack — the
  overflow axis is the width).
- `text/chrome.rs` — the ONE assembly tail all four block builders share
  (plain/rich × horizontal/vertical): decoration under the block, the
  `textOverflow: clip` wrapper around it, and `SplitChrome` (`BlockGeom`
  is its box argument) filled for the paginator, which also says whether a
  vertical builder warned `vertical_text_overflow` (`overflow_warned`: the
  paginator then places the block whole).
- `text/rich.rs` — rich `spans` blocks: uniform line grid, same atom shape
  as block.rs so pagination needs no changes; also `rich_max_content`, the
  intrinsic walk's width of the same resolved spans; `rich/resolve.rs` (per-span
  cascade, `MAX_SPANS` guard), `rich/lines.rs` (piece→`TextRun`
  positioning).
- `text/vblock.rs` — vertical-writing plain block (`writing_mode == VerticalRl`):
  right→left columns, width-axis overflow policies, per-column side-band
  decoration, `textSpacingTrim`, tate-chu-yoko via `text_combine`.
- `text/vcol.rs` — shared vertical-writing column geometry (vblock/vrich/list/table
  cells): `column_extent` (shaped, `RunOptions`-aware so measure == draw),
  `along_offset`/`column_left`/`stack_shift`/`stack_width` (columns × column
  width)/`align_extent` (extent minus `wrap::hung_length`), `wrap_length` (the wrap length from the
  border-box `ResolvedBox::limit_h`, ∞ when unconstrained), `Cols` (its
  `align_len` is the block's own content height) + `Cols::origin` (a column's
  top-left, shared by vblock/vrich), `vertical_decoration_specs`,
  `clamp_column_down`/`trim_to` (line-end-kinsoku- and tate-chu-yoko-aware down-clamp).
- `text/voverflow.rs` — vertical `textOverflow` policy math (`VWrap::wrap` is
  the one `wrap_vertical` call; `fit_columns_size` calls
  `text/overflow.rs`'s `largest_fitting_size` for the bisection and counts
  columns with `wrap::estimated_line_count`, as the horizontal search does).
- `text/vrich.rs` — vertical-writing rich spans (`vertical_rich_atom`): axes-swapped
  `TextRun`s, per-run side-band decoration.
- `text/mark.rs` — text-anchored circled-text overlay (paint-only); reads
  its band through `metrics.rs`'s `GlyphBand`.
- `text/metrics.rs` — inspect text metrics: per-line baseline + cap/em
  band on a text item's `PlacedBox`; pure per-column and per-fragment
  variants reused by the paginator. `GlyphBand::of(face, size)` (ascent/
  cap/descent) and `line_metric(line, baseline_off, band)` build one line's
  metric for both the block and fragment paths.
- `text/ruby.rs` — ruby on every text surface: the shared matching
  skeleton `match_entries` (in-order, non-overlapping, capped needles) +
  pure locate/split/extent helpers; `ruby/cells.rs` (per-line `Cell`
  builders rebuilt with the SAME options layout measured), `ruby/vertical.rs`
  (readings as upright columns right of the base run, JLREQ; records
  anchors for pagination), `ruby/horizontal.rs` (readings above the base
  run's em band; the line box never grows).

### Wrapping and fonts

- `wrap.rs` — wrapping API + CJK break opportunities; plain and
  hanging-aware wrappers; `wrap_vertical` (same tokenize/kinsoku/hang
  engine measuring per-char *down*-advance; tate-chu-yoko groups measure as one
  cell). `wrap/rich.rs` — the styled-char engine `wrap_spans`/
  `wrap_spans_hung` (tokens cross span boundaries, per-char measurement
  via each span's chain) and `estimated_line_count` (the same without the
  drawn-length rule, for the `shrink` searches); `wrap/rich/fill.rs` (the
  greedy fill of one paragraph); `wrap/rich/unbroken.rs` (the rule after it:
  a paragraph the fill broke stays one line when its drawn length fits);
  `wrap/rich/width.rs` (measurement half, tate-chu-yoko-aware: the per-char
  estimates and `drawn_length`, equal to what the block builders measure;
  `max_content_length`, its longest paragraph, for the intrinsic walk); `wrap/rich/token.rs` (tokenizer; `textCombineUpright:
  all` runs are atomic); `wrap/kinsoku.rs` (the per-mode kinsoku prohibition
  sets — the single home shared by the two post-passes and the ellipsis
  clamp); `wrap/push_out.rs` (the kinsoku post-pass `apply_kinsoku`: a
  prohibited break moves back to the last allowed place in its line, a line
  with none keeps its break); `wrap/hang.rs` (the hanging-punctuation post-pass `apply_hang`, at most one
  hung comma per line, shared `hangable` predicate; `line_end_hangs`, the
  `force_end` test the drawn-length rule shares; `hung_length`, the one
  measure of a hung character, given the caller's own run measure); `wrap/thai.rs` (the
  Thai word segmenter behind the tokenizer — `is_thai`, the
  combining-mark predicate the hard-break arm consults, and
  `break_indices`, which converts ICU4X's byte offsets to char indices
  in one forward pass. Thai has no inter-word spaces, so these ARE its
  break opportunities).
- `font.rs` — `FontStore`: `resolve(family, weight, style) → ResolvedFace`
  (declaration-order variant selection, `real_bold`/`real_italic` flags so
  callers drop synthetics; `ResolvedFace::synthetic_bold(weight)`/
  `synthetic_italic(style)` are that decision), `resolve_chain → ResolvedChain` (the locale
  fallback chain). `font/load.rs` — the constructors: `load_from_pack`
  (FS), `load_from_specs` (host fetch layer seam), `load_from_injected`
  (WASM/MCP bytes), `load_from_injected_subset` (lenient browser preview;
  returns skipped pack ids); all share the sha256/fsType verify in
  `font/verify.rs` — which also EXPORTS both rules as byte-taking free
  functions (`face_sha256`, `embedding_restricted`, crate-root
  re-exported) so a pack GENERATOR (`shojiku font add`) satisfies exactly
  what the loader checks instead of carrying a second definition of a
  valid pack; `verify_face` is written in terms of them. `font/face.rs` — `FontFace`: skrifa metrics, a
  harfrust `Font` over the shared bytes (its shaping tables built once,
  inside it), `glyph_path` outline extraction for PNG;
  `face/pen.rs` (outline→`PathCmd`, y-flip + quad→cubic),
  `face/metrics.rs` (vertical band metrics + hostile-value fallbacks),
  `face/decoration.rs` (underline/strikeout metrics + clamps).
- `font/shape.rs` — fallback-aware HarfBuzz shaping over a face chain:
  `shape_run`/`run_width`/`all_missing` take `RunOptions`
  `{ letter_spacing, trim, line_start, combine }` — the single
  measure/draw home both wrap and the renderers route through;
  `char_width` is the per-char break estimate. `shape/trim.rs` (half-width punctuation
  post-pass, engine-synthesized, deterministic across faces — the
  `is_open`/`is_close` class tables); `shape/itemize.rs` (same-face
  segmentation, first-covering-face rule); `shape/harf.rs` (the harfrust
  adapter; `shape_segment_vertical` = the top-to-bottom variant, GSUB
  `vert` auto-applied; a buffer harfrust marks as failed
  (`allocation_successful() == false`) is not read, and the run degrades
  per-char). `shape/breaks.rs` (`safe_prefix_widths`: the width of every
  prefix that shapes the same alone — segment ends, uncovered chars, harfrust
  cluster starts without `unsafe_to_break` at/after the script-deciding
  char, the leading Common, Inherited or Unknown chars shaped once more by
  themselves, every char end of an uncovered or shaper-less segment —
  summed in `run_width` order so it is bit-equal to `run_width(prefix)`).
- `font/vertical.rs` — the vertical-writing arrangement, the ONE home both renderers
  call so vertical draw == measure: `orientation(c)` (full UAX#50),
  `down_advance` (the wrapper's break estimate; `char_down` adds letter
  spacing, `combined_advance` is a tate-chu-yoko cell), the column-axis
  arithmetic `column_axis`/`em_left`/`em_right`/`centered_on_axis`,
  `arrange_vertical(…) →
  Vec<VGlyph>` (final cell-relative draw positions; renderers only
  translate/rotate/scale), `vertical_extent`. `vertical/cell.rs` (`VGlyph`
  page positions: `cell_top`, `pen`, `rotation_center`, `draw_affine` —
  rotated first, else scaled, else `None`; both backends draw each glyph
  at `pen`, under `draw_affine`'s matrix).
  `vertical/shaped.rs` (the
  shaped arrangement: upright segments TTB, rotated segments horizontal;
  `degrade_chars` = the shaper-less per-char path); `shaped/combine.rs`
  (tate-chu-yoko combined cells, compress-never-stretch); `shaped/trim.rs`
  (vertical half-width punctuation, axes-swapped); `vertical/uax50.rs` (GENERATED by
  `scripts/gen-uax50.py` — regen via the script, never hand-edit);
  `vertical/forms.rs` (presentation-form + cell-offset tables: char_grid
  substitution AND the degrade path).

### Cross-cutting

- `fit.rs` — `OVERFLOW_EPS` + `exceeds(extent, limit)`, the
  slack-aware comparison an overflow warning or a "does it still fit?"
  policy decision calls (a fit check is `!exceeds`); a comparison that
  allows a slack calls it rather than writing its own. `fit_count(avail,
  pitch)` is the same slack for a count of whole steps (the ellipsis line
  and column caps, the list's entries, the lines and columns of a split
  text, a `repeat`'s first-page rows). `FlowLayouter::fits` and a table's
  `keepTogether` are fit checks through `exceeds`. At the crate root and
  importing nothing, so `engine` and `wrap` (the line-fit checks of
  `wrap/rich/fill.rs` and `wrap/rich/unbroken.rs`) both use it.
- `style.rs` — `ComputedStyle` all-concrete (+ `rem_root`) + cascade
  primitives `base(inherited)`/`overlaid(&Style)`; `font_rel()` = the
  em/rem basis of a computed style.
- `color.rs` — color parsing.
- `boxes.rs` + `boxes/text.rs` — the `BoxIndex`/`PlacedBox` sidecar:
  per-page border+content boxes for EVERY laid-out item (the GUI overlay
  surface via `inspect`; NOT part of the renderer contract).
  `PlacedBox.path` = the always-present structural address in the
  validate-diagnostic grammar; `id` = the optional authored alias;
  `PlacedBox.text` = the two-form (horizontal lines / vertical columns)
  metrics wire; `PlacedBox.hidden` = the box is reserved and the DOCUMENT
  decided nothing would paint there, so an editor can ghost it. An
  ENUMERATION of exactly two causes, not a predicate: the item's
  `visible:` predicate did not hold, or the box belongs to a
  `header.visuallyHidden` table header (whose labels ARE emitted, at
  `opacity: 0`, to stay extractable — `table/rows.rs` threads the row's
  `hidden` into `cell_box`). Two other reserve-without-painting cases are
  NOT stamped: an authored `opacity: 0` (the author's paint choice, not
  structure) and an unmatched `data:` mark (`engine/marks.rs` — same
  category as `visible:`, and a defensible future widening, but not one
  the field makes today). (Skip-serialized, so the wire is byte-unchanged
  for a document that triggers neither; a COLLAPSED item emits no
  `PlacedBox` at all.) `PlacedBox.linked` = the placement's drawn items
  carry a link (clipping does not change it), so a canvas can mark it — also an ENUMERATION (the
  item's own gated `link:`, or any one of a rich item's span links), also
  skip-serialized. Stamped by the atom builders through `engine/link.rs`'s
  `linked`, and CLEARED by `visibility::blank`/`blank_since` beside
  `hidden`, because a blanked atom's items are gone and the PDF carries
  nothing there. It cannot be derived from the document: two `repeat`
  elements share one path and resolve their URLs separately.
- `tree.rs` — **`LayoutDocument`: the ONLY layout↔renderer contract**.
  Carries `metadata: DocumentMetadata` (`tree/meta.rs` — resolved title/
  description/keywords/language/authors + `DEFAULT_DOCUMENT_TITLE`; the
  PDF backend writes it, the PNG backend ignores it, and `inspect`
  serializes it).
  Text types in `tree/text.rs` (+ `tree/text/view.rs` — `RunView`
  (with the run's page `y` and `combine`)/`line_runs`, the ONE runs view
  both renderers draw for horizontal lines; `column_runs`, the same view
  for a vertical column; the rectangles `TextBlock::run_box`/`band`, which
  both backends draw decorations from and render-pdf's `annot.rs` takes
  link rectangles from);
  `tree/affine.rs` (`italic_skew`, `rotate_cw90_about`, `scale_about`,
  f64 `Affine`s; both backends narrow them to f32 in `affine_transform`); corner vocabulary in `tree/round.rs` (`Corners`,
  `rounded_rect_cmds` — the ONE rounded-rect path both renderers
  replay; `rect_cmds`, the square-corner outline its square branch
  returns and both backends' `rect_path` builds from); stroke vocabulary
  in `tree/stroke.rs` (`Dash`; **`visible_stroke`** → `VisibleStroke`, the ONE
  rule both renderers read for whether a stroke paints and whether its dash
  is used). Shapes carry
  radius/dash/opacity/link; `LayoutItem::Path` (form marks),
  `LayoutItem::Clip` (the one nested node, renderer recursion capped);
  `TextBlock` carries spacing/trim/synthetics/`decorations` (a list: both
  lines of `underline line_through` are two specs)/baseline/
  runs/fallback_ids/`vertical`/`text_combine` — layout decides, renderers
  execute.

### Near-e2e suite (`layout/tests/e2e/`, one binary)

Modules mirror the src module they target: `atoms`/`band`/`bindings/`
(carriers/scopes/precedence)/`char_grid/`/`container`/`flex/`/`flow`
(+`page_break`)/`grid/` (+auto/fr/spans/track_width/unresolved)/`link/`/`repeat/`/`repeat_flow/`/`table/`
(geom/rows/style/boxes (+`boxes/groups` — the `headerGroups` box
addressing, `boxes/merge` — the `mergeEmptyCells` widths)/vertical)/`text` (+ overflow/paginate/ (+decoration, exact_fit, slack)/exact_fit (wrapping at the exact width)/drawn_fit (a line whose drawn length fits)/glyphs/
decoration/rich/line_break/spacing_trim/hanging/ruby/ and the vertical
family: vertical, vertical_degrade, vertical_rich, vertical_knobs/,
vertical_combine/, vertical_ruby/, vertical_paginate/)/`style`/
`decoration/`/`qr`/`list/` (+vertical, vertical_combine)/`page_margin/`/
`page_orientation` — plus cross-cutting `format`/`defaults`/`limits`/
`units/`/`box_model/`/`min_max/`/`boxes`/`clip/`/`marks/`/`text_metrics`/
`omitted/` (the limit on the diagnostics)/
`diagnostic_paths/` (contexts/emitters/columns/hostile — every diagnostic
names its item; targets how every walk uses `engine/reports.rs`, not one src
module),
with `common.rs` fixtures.
