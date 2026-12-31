# Code map — engine/core, engine/diagnostics

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change. Granularity: file
> role + load-bearing contracts. Key lists, defaults, caps, and diagnostics
> live in `docs/engine/` (the reference), not here.

## engine/core — untrusted-input parsing/validation

**Wire discipline** (every file below follows it): every wire struct
`deny_unknown_fields`; unset never serializes; defaulted scalars are
`Option`+skip+accessor (effective defaults live in accessor methods, never
injected at parse). The template model splits along CSS lines.

### Template model

- `template.rs` — structural root: `Template`/`Sections`/`Band`/`Body`/
  `Item` + `defaults: TemplateDefaults` + the named-style registry
  `Template.styles`; re-exports submodules so `shojiku_core::X` paths stay
  stable. `template/kind.rs` — `ItemKind` (the 15 `type:` values,
  `ALL`, `as_str`) + `Item::kind()`: the kind without the payload, which the
  fact tables key on and a walk that only needs to know the kind can match.
  `template/version.rs` — `Version` (number|string round-trip).
- `template/name.rs` — the length limit of a template's names
  (`MAX_NAME_CHARS`): ONE judgement (`check`) and the readers the wire types
  name in `deserialize_with` (`required`/`optional`/`list`/`keys`), so a long
  name fails like any other typed read. Where serde's derive cannot carry it
  — the hand-written `BorderColor`, and the untagged `FormatRef` and
  `Version`, whose `Deserialize` reads a private untagged form first — the
  type's own read calls `name::accept`. **A new string field takes a reader
  here plus the `schemars` bound, or a row in the no-limit list**:
  `template/tests/names/schema.rs` walks the JSON Schema of `Template` and
  fails on a string that has neither (or a place that takes any value and is
  not listed), and holds the bounded set equal to the table
  `template/tests/names.rs` reads through `parse_template`.
- `template/sections.rs` — `Sections::item_lists`: each present
  section's top-level items with its path prefix (header, body, footer),
  and `Body::items` (a flow or absolute body's top-level items).
  The one place a walk learns where items live — validate's walks and
  `engine/image`'s preparation walks start here (all but
  `validate/box_keys.rs`, which needs the body's flow/absolute kind), so
  none covers the body and forgets the bands layout also draws.
- `template/children.rs` — `Item::child_lists`: the boxes of items an
  item nests, as `ChildList { holder, container, array_key }` — the
  `ContainerItem` itself (its own `styleNames` as well as its `items`),
  which of the four holds it (`ChildHolder`: a `container`, a `repeat`
  cell, a `repeat_flow` card, a table column's `cell:`), and the array a
  data-scoped box is placed for (`None` = the parent's scope).
  `ChildList::box_path` / `items_path` give the box's and its list's
  template paths. The match spells every leaf kind out, so a new nesting
  kind must declare its boxes here. The descent step every item-tree walk
  in `validate` and `engine/image`'s preparation takes (see
  `validate/collect.rs` below).
- `template/items.rs` — the drawn leaves: `TextItem` (incl. `mark`,
  `bindings` — ONE map per item serving its `text`/`link.url` AND its
  spans), `RectItem` (unified `Style`, no default stroke), `LineItem`,
  `ImageItem` (+ `ImageFit`); re-exports the split-out file below so
  `shojiku_core::X` paths are unchanged.
  `template/items/generated.rs` — the leaves the ENGINE fills in rather than
  the author drawing: `QrCodeItem` (+ `EcLevel`), `ListItem` (per-entry
  `text` template + `overflowText`), `PageNumberItem`, `PageBreakItem`. Split
  purely for the line budget when every item struct gained `visible:`.
- `template/visibility.rs` — `VisibleBinding { key, equals?, scope?,
  collapse? }`, the `visible:` key EVERY item struct carries. The predicate
  is the mark's, re-declared rather than `#[serde(flatten)]`-ed (flatten
  silently disables `deny_unknown_fields`, which would let a misspelled key
  through); `collapse()` picks between reserve-the-box and remove-it.
- `template/imposition.rs` — `Item::Container` (nesting, depth cap) +
  `Item::Repeat` (imposition/n-up: data + `breakBefore` + `cutMarks` +
  `GridSpec` + `cell`; the gap accessors fold the CSS `gap` shorthand).
- `template/repeat_flow.rs` — `Item::RepeatFlow` (flow repeat: one
  auto-height card per array element).
- `template/char_grid.rs` — `CharGridItem` (genkoyoshi): `CharGridSpec`,
  writing-mode/kinsoku/markup enums, `rubySize`, `bindings`.
- `template/table.rs` — `TableItem` (boxed; geometry-only `box`,
  `headerGroups`, `mergeEmptyCells`, `keepTogether`);
  `template/table/column.rs` (`Column`: width, `type` text|qr_code|image,
  content = `data` binding XOR `cell: ContainerItem` sub-template);
  `template/table/row.rs` (`RowSpec`: heights, zebra `alternateStyle`,
  `conditionalStyles: Vec<RowConditionalStyle>` — the form-mark predicate
  read row-relative, capped).
- `template/binding.rs` — `Binding { key, format, placeholder, scope }` +
  `BindingScope` Element|Document (the explicit escape out of a cell's
  element scope) + `Bindings` (the named-declaration map).
- `template/spans.rs` — `Span` (rich fragment; `spans` wins over
  `text`/`data`). `template/ruby.rs` — `RubyPair` (verbatim
  template-authored readings; distinct from the aozora parser in
  `ruby.rs`). `template/link.rs` — `Link` (`{ url }`, `{key}`
  interpolation). `template/document.rs` — `DocumentMeta` (the root
  `document:` block: title/description/keywords/language/authors, each
  `{key}`-interpolable; `MAX_DOCUMENT_ENTRIES` per list; no
  `creationDate` — determinism). `template/marks.rs` — form marks: `EllipseItem` /
  `CheckboxItem` (unified `Style` like `rect`), `MarkBinding`
  `{ key, equals?, scope }` (presence predicate; `EqualsValue` =
  scalar-only `serde_json::Value` newtype), `TextMark` (text-anchored
  circled-text overlay). `template/formats.rs` — presentation defaults:
  `TemplateDefaults { locale, currency, style, formats }`,
  `FormatDefaults` (typed per-type), `FormatRef`/`NamedFormat`.

### Geometry / style / length

- `geometry.rs` — positioning core, non-inherited; the *page* half
  (`PageSize` presets | custom `{w,h}`, `PageSpec`/`Orientation`;
  `dimensions_pt()` swaps a NAMED size on landscape, no-op + warn flag for
  custom sizes). `geometry/box_model.rs` — `BoxSpec`/`OptBox` (margin/
  padding, flex keys, min/max bounds, `flexGrow`, `columnSpan`/`rowSpan`).
  `geometry/point_spec.rs` — `PointSpec`, the `line` endpoint (only
  `LineItem` uses it): a two-arm enum, `Xy { x, y }` (both axes full
  `Length`s, so a bare number is pt and `"100%"` reaches the edge of
  whatever box the line sits in) or `Anchor(AnchorPoint { item, edge,
  offset })`. HAND `Deserialize` over an all-optional
  `deny_unknown_fields` helper, because serde's untagged path would stop
  naming the offending key; per-variant `Serialize` keeps both authored
  forms byte-exact. `schema/point.rs` states the two arms rather than
  forwarding the permissive helper.
  `geometry/page_margin.rs` — `PageMargin` (bare | per-side, authored
  form round-trips; the removed positional array is refused with a
  migration hint; the margin box is the coordinate origin). `geometry/flex.rs` — flex wire enums (`BoxType`/
  `FlexDirection`/`AlignItems` incl. baseline/`JustifyContent`).
  `geometry/grid.rs` — `TrackSpec` = count | track list + gaps;
  `geometry/grid/track.rs` — `GridTrack` Fixed|Fr (`fr` is a
  grid-track-only unit, NOT a `Length`; hand-written de/serialize).
- `edges.rs` — `EdgeSpec`: bare number or per-side map; margin sides also
  take `auto`; `%`-of-parent-*width* for all edges; only authored keys
  serialize.
- `style.rs` — painting core: unified `Style`, every field `Option`
  (unset = inherit), CSS camelCase names; border scalar-or-per-side-map
  visitors in `style/border.rs`. `style/enums.rs` — the keyword enums
  (re-exported). `style/decoration.rs` — `TextDecoration`'s hand-written
  serde: one keyword or `underline line_through` (either order, canonical on
  write) + `underline()`/`line_through()`. `style/shapes.rs` — non-cascading `LineStyle` (the one
  shape off the unified `Style`). `style/inert.rs` — the context-inert
  keys, `Style::ignored_on(Surface)` (+ `ignored_span_keys`), derived from
  `facts::painted_by` minus what layout reports itself (a form mark's
  `borderRadius`). `style/key.rs` —
  `StyleKey` (one variant per `Style` field, `ALL` in field order, `as_str`
  = the wire name) + `Style::is_set`; a test holds the key set equal to the
  fields the wire writes, so a field without a key reds.
  `style/writing.rs` — vertical-writing vocabulary: `WritingMode`
  (canonical home; char_grid re-uses it), `TextOrientation`,
  `TextCombineUpright` (tate-chu-yoko; `active()` → the layout/tree carrier
  `TextCombine`). The inherited-vs-not split per property is documented in
  `docs/engine/style.md`.
- `facts.rs` + `facts/` — the engine's per-key facts about the style
  wire, each an exhaustive `match` over `StyleKey`: `inherits` (the 14/10
  CSS split the layout cascade applies), `initial` (the document-root value;
  `line_initial` for the `line` item's `LineStyle`; `surface_initial` for
  the surfaces that start a key elsewhere — a form mark's 1pt outline, a
  table's and a char_grid's 0.5pt ruling, a table's middle-aligned cells and
  labels, the `TABLE_HEADER_FILL` of its header rows,
  and `Initial::FromSurface` for a char_grid's cell-relative glyph size),
  `facts/keys.rs` (the numbers and texts of unset keys outside
  `Style`: `TABLE_CELL_PADDING_PT`, `ROW_MIN_HEIGHT_PT`,
  `PAGE_NUMBER_FORMAT`, `PAGE_MARGIN_PT`, `TEXT_MARK_PADDING_EM`,
  `LIST_OVERFLOW_TEXT`; read by the wire accessors, layout and the catalog),
  `range` → `ScalarRange` (the guard bounds and fallbacks, on the RESOLVED
  pt for the two lengths; `LINE_WIDTH`, and `OPACITY` shared with the line
  stroke), and `facts/paint.rs` — `painted_by` → the `Surface`s
  (`Item(ItemKind)`, `Span`, `Mark`, `Document` = `defaults.style`, and a
  table's own layers `Header`, `HeaderGroup`, `Row`, `RowLayer` = the alternate
  and conditional styles, `Column(ColumnContent)`, where
  `ColumnContent: From<ColumnType>` names every `type`) that
  paint with a key on their own `style:`, read from the layout consumers;
  `takes` adds what inherits into held content (`holds_content`: container,
  table, document, a body row and its layers, a column with a `cell:`).
  `facts/cascade.rs` — `below(surface, key)` → the `Below` rows: for each
  `Part` that reads a key the surface's own style does not have, the `Layer`s
  looked at next, from the inside out; names only, no values. Held to what is
  drawn by `shojiku-authoring`'s `reference/facts/below/tests/`, and written
  out in `facts/cascade/tests.rs`. Read by layout's guards (`sane.rs` takes every bound and
  fallback from the range consts; the mark outline, grid ruling and table
  cell alignment and header fill defaults from `MARK_STROKE_PT` /
  `GRID_STROKE_PT` / `TABLE_CELL_VERTICAL_ALIGN` / `TABLE_HEADER_FILL`), by `style/inert.rs`, and by the key catalog
  (`engine/authoring` `reference/facts.rs`); `facts/tests.rs` holds each
  form mark's row on its own and every initial value against the parser,
  and `shojiku-layout`'s `style/tests/facts.rs` holds the inheritance and
  initial rows against `ComputedStyle`.
- `length.rs` — `Length`: pt/%/physical (authored form kept for
  round-trip)/em/rem (`FontRel` bases; `resolve(basis, font)` is total);
  rejects non-finite.

### Definitions / params / interpolation

- **`docdefs`** (crates.io; https://github.com/kengos/docdefs) — the reader and
  checker of definitions and params, with the YAML door and `Echo`. It knows
  no templates and no diagnostics. `shojiku-core` re-exports what its callers
  use under the old paths (`Definitions`, `Schema`, `EnumEntry`, `FieldType`,
  `resolve_path`, `is_blank`, the caps, `yaml`); `shojiku-diagnostics`
  re-exports `Echo`. `docdefs::internal` is what only this crate uses (no
  semver promise): `document_with`, `error_from_yaml`, `Trail`, `trace`, `Failure`.
  A change to the definitions wire is a release of that crate first.
- `template/parse.rs` — `parse_template`, `parse_template_with(_, &InputLimits)`.
- `doors.rs` — the public parse entry points of definitions and params:
  `parse_definitions` / `parse_params`, each also `_with(_, &InputLimits)` =
  docdefs' readers with its `Error`
  turned into `CoreError`, plus the migration-hint error for the retired v1
  `groups:` form. New diagnostics or hints about these documents go here.
- `parse.rs` — the template's typed parse, `parse_template_checked`:
  `internal::document_with`, the nesting bound over the door's tree, the typed
  read, and the re-locating of a failure inside an item.
  **The door's depth bound (`MAX_DEPTH` = 120) keeps the walks over the pass-1 tree
  stack-safe. It does NOT bound the TYPED parse — the tagged-enum
  buffering is a second recursion, far deeper per level — which is what the
  check between the two reads is for: `parse/nesting.rs` for a template,
  docdefs' own depth check for definitions. A new recursive wire type needs its own
  bound there, not a post-parse cap.** A non-string key — which the
  tagged-enum buffering would read as a field NUMBER (`5:` on a container =
  `items:`, slipping past nesting's `items:` count) — is the door's refusal,
  pinned in `template/tests/non_string_keys.rs` by a 61-deep `5:` chain on a
  2 MiB thread.
  docdefs' `Trail`: the path the template walks (nesting)
  carry as BORROWED segments, spelled only when one reports (the
  `yaml` door spells its refusal paths through it too). Formatting the path at every node copied the whole prefix per
  child — a long explicit key over a long sequence was quadratic inside
  the input cap; pinned by a 1 MiB key × 200k elements under a deadline.
  `parse/nesting.rs` — the template bound: counts nesting of `items:`
  SEQUENCES whatever the `type` beside them (every Item-in-Item passes through
  one; a superset of what the typed parse and `locate` descend), refusing past `MAX_CONTAINER_DEPTH`
  as `CoreError::ContainerDepth` → `container_depth_exceeded` with validation's
  own path (the nearest sequence element: the item, or the table column) —
  pinned against validate by a parity test over both bands, both body kinds,
  a container, a repeat cell, a repeat_flow item and a table column cell. A
  path of structural keys (each bare or with one numeric index) is kept whole
  (validation's is not clipped); any other path is echoed.
  Internally-tagged enums truncate the error path to the enum boundary;
  for a TEMPLATE, `parse/locate.rs` then follows serde's OWN first failure
  down the pass-1 tree, one buffered node at a time: the node at the
  reported path (`sections.body`, or a band's `items[i]`) is read as the
  variant struct its tag names (`parse/locate/variant.rs`: `FlowBody` /
  `AbsoluteBody`, one arm per `ItemKind`, from the node without `type:`,
  through docdefs' `internal::trace`, the tree read as serde's buffered
  re-read (`ContentDeserializer`) reads it, keeping the path as
  `serde_path_to_error` segments); when that read fails with the reported
  `Failure` at a path
  entering an `items:` element, the failure is inside that item and the
  same read is made on it. No candidate is compared, so a failure in a
  section's or container's own fields that an item repeats exactly stays
  theirs. It reports the deepest item reached, `key` (the item's own
  top-level key: the failure one map segment below the item and the one
  `Failure::unknown_field` names; deeper keys such as `box.style` are not
  named) and no line/column (`CoreError::Located.key`); a failure in the
  body's own fields, or any disagreement between the strict read and
  serde's (an enum's wrong shape is worded differently), keeps serde's
  error or stops at the item last confirmed.
- `catalog.rs` — the schema tree flattens to dotted-key lookup tables
  (`scalars` + `arrays`, the latter of `ArrayGroup { fields, row_arrays,
  element }`) with `FieldSpec` — the compatibility keystone that let
  validate/formatter never learn the wire moved. A row's own array child
  registers as an `ArrayGroup` of its OWN under the joined path
  (`orders.items`) besides staying in its parent's `row_arrays`, so a
  nested source is as addressable as a top-level one; `resolve_array_path`
  is the row-relative→full join every consumer routes through.
  `ArrayElement` = `Object` | `Scalar(FieldSpec)` | `Undeclared` — the
  distinction a check needs before claiming anything about an element.
  `catalog/flatten.rs` holds the walk, which carries no depth argument:
  the parse refuses a schema past `maxSchemaDepth`, whose most
  (`limits.rs`: docdefs' `SchemaLimits::MOST_DEPTH`, 64) bounds it. It does
  not enter a list of lists. `catalog/tests/deepest.rs` pins the deepest
  definitions the reader takes, on a small stack: 64 levels, and the 59
  objects one document can nest; `nesting_at_the_parse_cap_flattens` pins the
  default. `FieldSpec.enum_labels` = the
  declared `(value, label)` pairs in authored order, populated for
  plain-text fields only (other types warn
  `definitions_enum_labels_ignored` in the validate quality walk and get
  an empty list); `FieldSpec.enum_values` = every declared member's value
  for EVERY type, which is what a template-side `equals` is checked
  against; lookup equality = `check_enum` membership equality.
- `interpolate.rs` — `{{key}}` strings: `parse_segments`/`Segment` +
  `is_valid_interpolation_name` (the ONE charset statement, shared with
  declaration names) + `scan_suspect_keys` (the looks-like-a-key-but-
  cannot-parse scan).
- `ruby.rs` — the aozora markup parser (`parse_aozora_ruby`, linear,
  never-panics; flushes plain at each newline). Submodules: `ruby/note.rs`
  (bounded `［＃…］` note scan), `ruby/grammar.rs` (note-body classify:
  large-writing/placement/unknown), `ruby/placement.rs` (`LinePlacement`),
  `ruby/warning.rs` (append-only English fallbacks), `ruby/reading.rs`
  (the `《…》` machinery; base = max trailing kanji run).

### Limits a host can set (the row type and its one check)

- `limit.rs` (public module `shojiku_core::limit`) — `LimitSpec<T>` (key,
  most, doc public; the getter and the setter private, given to
  `LimitSpec::new` and reached through `value` and `limit::set`), the row of
  a table of host-settable limits; `limit::set`, the one check of a value
  (1 to `most`; `Set::NotMine` / `Done` / `OutOfRange(OutOfRange)`, and only
  `Done` writes; a setter that answers `Err(most)` is `OutOfRange` with that
  most); `limit::setting`, the one rule for whether a limit's key is worth
  naming (a value in effect under the row's most → the key), which every
  owner's `setting` arg and error text goes through; `Set::or_else`, which offers the pair to the next table when this one
  has no such key; and the trait `Table` (`set`, `has`; `limit::has` answers it for a
  slice of rows), which the pair check of `engine/authoring` is generic
  over. It names NO limit: each owner crate keeps its rows in its own `limits.rs` (core,
  layout, image, render-png) and `engine/authoring` `limits.rs` bundles them.
- `limits.rs` — `InputLimits`: what the three documents are read under, 11
  rows (a size for each document; the depth, nodes and alias events all three
  share; the five of a definitions schema). It WRAPS docdefs'
  `yaml::Limits` and `SchemaLimits` rather than copying their fields.
  `maxInputDepth` can only be lowered: a deeper document can overflow the
  reader's stack. `maxSchemaDepth` goes up to the reader's own most; which
  hosts are tested there is beside `MOST_SCHEMA_DEPTH`. `Input` (Template | Definitions | Params)
  picks the size, which `bytes(input)` gives. `limits/setting.rs` maps
  docdefs' `Limit` (which its `Limit::setting` folds: the totals of text to
  the size, values under anchors to the alias events) and the document to the
  key of a row and its value in effect; a `Limit` it does not know has none.

### JSON Schema for the key catalog (`schema` feature, non-default)

- `schema.rs` — module root, compiled only under `#[cfg(feature =
  "schema")]`: the `SIDES` key order, `per_side_map` (the
  `{top/right/bottom/left}` closed-map shape all three border properties
  parse by hand), and `sub::<T>` (a `$ref` into `$defs`). Every wire type
  in this crate carries `#[cfg_attr(feature = "schema",
  derive(schemars::JsonSchema))]`; these files exist for the **types
  whose `Deserialize` is hand-written** (`TextDecoration` among them, in
  `schema/border.rs`), where the derive would describe
  the Rust shape instead of the accepted wire form. Living out of the wire
  files is what keeps `edges.rs` and
  `style/border.rs` under the 300-line budget.
  **A hand-written schema fails toward being too WIDE** (a `*Repr`
  delegate says "any number or string" where `flexBasis` takes `content`
  or `0`), which is the direction that misleads an agent — so each is
  pinned two-sidedly in `schema/tests/`: every declared form parses
  through the real `Deserialize`, and one excluded form does not. That
  pair never evaluates a string arm's `pattern`, so the length and track
  patterns get a third check (`strings_agree`): the pattern itself, run with
  `regex-lite` (a dev-dependency), must give the parser's answer on a list
  of strings both ways (`schema_narrower` lists where the catalog is
  deliberately narrower) — the patterns are anchored at both ends and use
  only classes every regex dialect reads alike (`[0-9]`, an explicit
  whitespace class, an escaped `-`), which `patterns_use_only_portable_classes`
  holds.
- `schema/length.rs` — `Length` (number | unit-suffixed string),
  `SpacingLength` (the same without `%`; schema only, named by
  `Style.letterSpacing`, which takes no `null`) and `PageLength` (the absolute units; schema only,
  the `w`/`h` of a custom `PageSize`), each with its `x-shojiku-units`, made
  from the list its pattern is made from;
  `FlexBasis` (`content` | `0`), `GridTrack` (`$ref` `Length` | `auto` |
  `<n>fr`), `TrackSpec` (integer count | track sequence).
  `schema/points.rs` — `Points` (schema only): a number marked
  `x-shojiku-value-kind: points`, named by every `f64` field that is a count
  of points and by the one-number arm of `BorderWidth`, `EdgeSpec` and
  `InsetSpec`.
  `schema/edges.rs` — `EdgeValue`, `EdgeSpec` (`Points` | `$ref`
  `EdgeMapRepr` — the one genuinely delegated arm), `InsetSpec` (schema
  only: `Points` | a per-side map of `Length` or `null`, so no `auto`; named by
  `OptBox.padding`), `PageMargin` (a `$ref` to `InsetSpec` under its own
  name), `PageSize` (8 names | `{w,h}` of `PageLength`).
  `schema/border.rs` — `BorderWidth`/`BorderColor`/`BorderStyle` (scalar |
  per-side map) + `TextCombineUpright` (`none`/`all` | `{digits: 2..=4}`).
  `schema/value.rs` — `EqualsValue` (scalars only), `EnumEntry`
  (`LabeledEnumValue` | bare scalar).

### Validation

- `validate.rs` — orchestration root. `check_data` (definitions present →
  schema-quality walk; + params → params-vs-schema checks) fills a plain
  `Diagnostics`; `check_template` fills a `DiagnosticCollector` limited to
  `MAX_TEMPLATE_FINDINGS` per severity, and `template_findings_omitted`
  counts the rest. Every check file below but `schema.rs` pushes into the
  collector.
- `fuzz.rs` — the doc-hidden fuzz harnesses, one file for each target,
  replayed by `tests/fuzz_corpus/`. `fuzz/definitions.rs`
  (`core_definitions`): reads the text under the default limits and with the
  largest `maxSchemaDepth`, and asserts that the catalog of each finds the
  top-level fields. `fuzz/template.rs` (`core_template`):
  validates a template alone and
  against fixed definitions with empty params, and asserts that limit and
  that the keys, ids, anchors, bindings' `format:` names, patterns, font
  families and registry names of a template that parsed are within
  `MAX_NAME_CHARS`.
- `validate/deprecated.rs` — the `DEPRECATED_FORMS` table (forms recognised
  on the parsed model; empty today) and the walk that reports them.
- `validate/schema.rs` — the one mapping of a `docdefs::Finding` onto its
  diagnostic (`params_*`, `definitions_format_ignored`,
  `definitions_enum_labels_ignored`) and the words of its args; locations
  in the `key` arg, never `path`. Both checks go through `report`: each lists
  `MAX_FINDINGS` and counts the rest (`definitions_findings_omitted`,
  `params_findings_omitted`). **A docdefs version that adds a `Finding` needs a
  code for it here**, or it is only counted. One that adds a `FieldType` needs
  an arm in `same_kind`, `format_value`, `effective` and `exemplar::values`,
  whose `_` reads it as text; a test in `validate/equals/tests.rs` fails then.
- `validate/document.rs` — the `document:` block: the two list caps plus
  the same interpolation-key and suspect-key checks the drawn strings
  get, addressed `document.<key>` / `document.<key>[n]`. Catalog-free —
  it runs with or without definitions.
- `validate/bindings.rs` — scalar/interpolated keys incl. per-span,
  `link.url` and a table's header labels (`columns[].label`,
  `headerGroups[].label`: top-level scope, as layout reads them);
  `BindingCtx`; the shared `walk_text` skips segments whose
  name the item declares. `validate/bindings/decl.rs` — the `bindings:`
  declaration checks (name charset, per-declaration routing through
  `DeclCtx`, `unused_binding`, shadowing, the suspect-key sweep);
  `decl/surfaces.rs` — the pure item-shape half (which map an item
  carries, which strings it interpolates); `validate/bindings/cell.rs` —
  cell/card/`cell:`-column bindings, array-scoped; `scope: document`
  routes to the scalar check so the escape keeps full checking;
  `validate/bindings/entry.rs` — a `list`'s ENTRY scope, one level
  further in: its source key (a `scope: document` one names an array, so
  it is checked against the declared SOURCES, not the scalars) plus every
  per-entry `text:` segment and element-scoped declaration against the
  bound array's `items:` fields. Silent for an `Undeclared` element.
- `validate/presence.rs` — the checks BOTH presence surfaces share: a form
  mark's `data:` and any item's `visible:` (content conflicts, boolean-ness,
  data keys; `TextItem.mark` walked the same way). The pre-params checks are
  identical for the two, so the walk is shared and only the DIAGNOSTIC CODES
  are a parameter (`FaultCodes`) — each message names what the fault costs
  ("mark not drawn" vs "item not shown"). The `visible:` hook runs for every
  item, ahead of the mark-specific arms.
- `validate/equals.rs` — what a declarative `{ key, equals? }` binding can
  be checked against BEFORE any params exist, shared by marks and table
  row conditions so the two cannot drift: `EqualsTarget` (a leaf, or an
  array source carrying its element spec — the multi-select form),
  `reads_as_boolean` (only a boolean LEAF does), and `equals_fault` =
  wrong scalar kind | outside the declared `enum`. Literals are never
  echoed.
- `validate/tables.rs` — table checks: bound array group, per-column
  content shape, row-relative keys, `cell:` sub-template bindings, and the
  `conditionalStyles` predicates (+ the `scope: document` a row
  condition ignores, warned without a catalog like the entry cap).
- `validate/collect.rs` — table/image walks + the `RepeatRef` walk
  normalizing repeat+repeat_flow + depth cap + generic `walk_sections`.
  Every walk (and `validate.rs`'s own per-section loops) starts from
  `Sections::item_lists` (`template/sections.rs`), so it covers the
  bands as well as the body.
  **The item-tree walks in `validate` and `engine/image` descend
  through `Item::child_lists` (`template/children.rs`)**; a walk that
  stops at containers filters on `ChildHolder::Container`, and a walk
  that treats some boxes differently decides on `ChildList::holder` /
  `array_key`. Layout's placement walks are separate. The depth cap
  reports an over-deep `cell:` column at `<item>.columns[<i>]`, one
  level above its box. An item list spelled anything but `items:` must
  still be taught to `parse/nesting.rs`, which counts only that
  spelling.
- `validate/styles.rs` — named-style refs (spans, shapes, text mark,
  conditional-style entries included). `validate/shapes.rs` — inert keys
  on shape styles, per surface (`Item::kind()` → `Style::ignored_on`).
  `validate/spans.rs` — span shape + inert span keys.
  `validate/ruby.rs` — ruby entry caps/emptiness. `validate/formats.rs` —
  format-name checks + pattern-on-non-dated. `validate/box_keys.rs` —
  context-inert authoring keys (flex/grid keys on leaves, grid keys
  without `type: grid`, table pagination keys off-flow).
- `error.rs` — `CoreError`: `Syntax`, `OverLimit` (which `Limit`, its value,
  the path when a node goes over it) and `Located` are the `docdefs::Error`
  variants of the same name, and a `Located` whose reason is `NonFinite` is
  `NonFinite`, for its own code; `ContainerDepth` is this crate's. Echoed
  path/message are clipped, and the fields map into typed diagnostic args
  (`error/diagnostic.rs`, `to_diagnostic`; a limit is a `parse_error`, no
  code of its own). The
  `Display` text is docdefs' own wording: the CLI and the C ABI show it. A
  limit a host can raise ends it with the key, and is the diagnostic's
  `setting` and `max` (`limits/setting.rs`).
  `from_yaml` is `internal::error_from_yaml`, for the template parse, and
  `in_item` is the re-located one. `too_large` is the size refusal for a host
  that compared a file's size before reading it. `error/tests/refusals.rs` holds the
  diagnostic and the text of each kind.
- `shojiku_core::yaml` = **`docdefs::yaml`, the one YAML door**: core's
  template door, the formatter's pack doors, the authoring reference readers
  and the mcp gallery/front-matter readers all read through it, and every YAML
  the engine writes goes out through its `to_string`. Its rules (size, depth
  120, string keys, no duplicates, finite numbers, no local tags, alias bound;
  a null is no list or mapping) are that crate's module doc. No crate here
  depends on the parser, and `engine/deny.toml` refuses one that would.
  `tests/parse_positions/` (near-e2e) is the golden
  record of what the template/definitions/params doors report on
  broken documents — variant, path, key, line, column, message, or `ok`
  (params: with the JSON read, pinning scalar edges like `yes`, `017`,
  `<<`, `!!str`) — in one `expected.txt`, so the parser swap is read as
  that file's diff.

## engine/diagnostics — the structured-diagnostic type + registry

- `lib.rs` — `Diagnostic { severity, code, category, message, path?,
  args, origin? }` (builder API; severity/category/message derive from
  the registry; `origin` = `#[track_caller]`, non-contract);
  `Diagnostics::dedup()` collapses `(code, path, message)` duplicates at
  output boundaries (`prepare`'s merged list, the data checks of
  `validate()`); the template walk, `prepare_assets` and `layout()` keep
  each distinct one once as it is pushed (`DiagnosticCollector`);
  `Diagnostics::set_missing_paths(from, path)` back-fills the location of
  everything pushed since `from` that carries none (out-of-range `from` is
  a no-op, never a panic). The engine no longer calls it: layout locates a
  diagnostic when it is reported (`engine/reports.rs`).
- `code.rs` — `DiagnosticCode`: the closed code registry (never renamed/
  repurposed; removal only after a deprecation release — architecture
  § Deprecation) —
  one `diagnostic_codes!` table maps each variant → wire string +
  severity + category + English `{arg}` template (`ALL`/`as_str`/
  `from_wire`); a deprecated row ends `deprecated(since, removed_in)`,
  read back as `deprecation()`, and a registry test fails once
  `CARGO_PKG_VERSION` reaches a listed `removed_in`. The complete code
  list: `docs/engine/diagnostics.md`.
- `collector.rs` — `DiagnosticCollector`: `push` keeps each distinct
  diagnostic once (`Diagnostic::identity`, the rule `dedup` uses) and at most
  `limit` of each severity; `finish(omitted)` → what was kept, then, when some
  were left out, one diagnostic of the code `omitted` with `max` and `count`.
  What a kept list was OF is the caller's to say, by that code.
- `sink.rs` — `DiagnosticSink`: the one-method trait (`push`) a function that
  only reports takes (`shojiku-layout-box`), implemented by `Diagnostics` and
  `DiagnosticCollector`.
- `deprecation.rs` — `Deprecation { since, removed_in }` + `is_due_at`
  (major.minor.patch, pre-release ignored so an rc is already due) — shared
  by the code registry and core's `DEPRECATED_FORMS` table.
- `category.rs` — `Category` (semantic domain). `arg.rs` — `ArgValue`
  String|Number|Bool (strings control-char-stripped + clipped;
  non-finite clamped). `render.rs` — single-pass `{name}` template
  substitution (arg values never re-scanned).
- `Echo`, `sanitize`, `sanitize_marked` and their caps — **the workspace's ONE
  bounded-echo guard**, re-exported from docdefs. An error variant declaring
  `Echo` instead of `String` cannot be constructed with unsanitized text.
  `Echo::inline` is for a value composed INTO a message that then occupies
  ONE arg. Prefer a value's own arg where the code's template allows one;
  `invalid_image_asset`/`invalid_image_data` are single-`{detail}` slots,
  which is why they clip instead. **`Diagnostic::with_path` does NOT
  sanitize** — nearly every path is engine-built from indices, but the two
  builders that interpolate a document-declared NAME (`formats.<name>`,
  `<path>.bindings.<name>`) apply `Echo::inline` themselves. Consumers: `CoreError`, `PackError`,
  `LangPackError`, `FontError`, `FetchError`/`TransportError`,
  `FsPackError`; the per-site caps in `format/money.rs`,
  `lang/era.rs`, `core/length.rs`, `layout/color.rs`; and every host
  echo boundary (CLI stderr + its diagnostics lines, the `--report`
  sidecar, the capi status wire, the MCP JSON-RPC error, the wasm
  thrown `Error.message`).
- `Diagnostic::with_setting(Option)` — the arg `setting`: the key of the
  limit the document is over, absent when it is fixed or at its largest
  value. No template has a `{setting}`; the message never changes with it.
  `Display` ends with it, through `setting_suffix`, the one spelling of a key
  at the end of a line of text (`shojiku_core::limit::setting_suffix` for the
  errors of the other crates).
- `CoreError::to_diagnostic()` (in core) maps located parse errors →
  diagnostics.
