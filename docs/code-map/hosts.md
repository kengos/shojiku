# Code map — engine/authoring, engine/fetch, engine/cli, engine/mcp, engine/wasm, engine/capi, engine/napi

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change. Granularity: file
> role + key exports + load-bearing contracts.

## engine/authoring — the shared authoring-surface lib layer

ONE contract, bytes-first (source strings + injectable font/asset bytes),
wrapped by every host (CLI / MCP / WASM); the only filesystem code is the
feature-gated `fs` module (default-on; WASM builds `default-features =
false`). clap only behind the feature `clap` (off by default; the CLI and
the MCP server turn it on), for the one module `limits/flags.rs`: WASM, capi and
napi link none.

- `lib.rs` — module root + `InjectedPack`/`RawPage` re-export, and core's
  `limit` module (`Table`, `Set`, the check), `LimitSpec` and `OutOfRange` (a
  host with limits of its own writes its table without a dependency on core).
- `limits.rs` (public module `shojiku_authoring::limits`) — **`Limits`**:
  the bundle of every crate's host-settable limits (`input: InputLimits`, the
  one read before `prepare`; `layout: LayoutLimits`,
  `image: ImageLimits`, `png: PngLimits`),
  `Copy`, and a `Table` that offers a pair to each owner in turn. It holds NO
  row; rows are in the owner's `limits.rs`. `Limits::from_pairs` /
  `from_json_pairs` call the generic check. `specs()` → `LimitRow` (key,
  default, most, doc; `#[non_exhaustive]`), from which a list of limits for a
  reader is made; `flag()` and `flag_help()` are the row on a command line,
  with no clap here. `values()` → each key with its value in effect. The free
  functions `rows` and `values` do both for a host's own table. Pure. `limits/tests.rs`: the pairs and the table as
  literal numbers; `limits/layout_tests.rs` and `limits/image_tests.rs`: each
  key through `prepare` (`limits/input_tests.rs`: through `load_sources` +
  `prepare` and through `validate_strings`; under it `depth_tests.rs`:
  `maxSchemaDepth` at its default, one higher and at its largest value), exactly the limit and one over it, with the whole
  diagnostics; `limits/pipeline_tests.rs`: the preview limit from `prepare`
  to each `preview_*`.
- `limits/flags.rs` (feature `clap`) — the rows as clap flags, for every host
  with a command line: `flags(rows)` (one `Arg` for each row, hidden from `-h`,
  a repeat appended to reach the check), `given(&matches, rows)` (each pair
  after its place on the command line, in that order) and the `HEADING` of
  `--help`. A self dev-dependency turns the feature on in this crate's own
  tests.
- `limits/pairs.rs` — the ONE check of a host's values, generic over
  `T: Table + Default`: `from_pairs` (`(&str, u64)`) and `from_json_pairs`
  (`(String, Value)` in written order, repeats kept; a value counts only
  when written as a JSON integer) return EVERY refusal in the order given
  (`LimitError`: `Duplicate` before `UnknownKey` before `NotAnInteger` before
  `OutOfRange`; a key is carried as an `Echo`); `refusals` puts them on one
  line for a host to print. A host with keys of its own
  passes a struct of `Limits` plus its table; `pairs/tests.rs` does that with
  a test-only table.
- `sources.rs` — `Sources`/`load_sources` (strings → parsed
  defs/template/params; hard-error render path) + `validate_strings`
  (the `validate` op; parse errors surface as a `parse_error`
  diagnostic) + `load_template` (a template alone, for the `formats`
  commands) + `parse_failure` (a `CoreError` as the diagnostics a host
  lists). The first three take `&InputLimits` and have no form without it. A host
  reads documents through these three only, never core's `parse_*`, which
  would read under the defaults without a word. The first two return the diagnostics of core's
  `validate`; the only callers of core's `validate` in the
  host crates, so every host reports them.
- `locale.rs` — `resolve_locale_id` (explicit > template > ja-JP) +
  `valid_locale_id` (the ONE charset-guard home) + `load_pack` (id +
  overlay string → builtin(+merge) | standalone | NotFound; never
  touches the FS).
- `fuzz.rs` (+ `fuzz/locale.rs`, `fuzz/catalog.rs`, `fuzz/limits.rs`, each
  with a `tests.rs`; replayed by `tests/fuzz_corpus/`) — doc-hidden harnesses.
  `locale_id`: an id `valid_locale_id` accepts must be one path segment
  (the formatter's `assert_one_path_segment`); run by the
  `formatter_pack_paths` fuzz target. `catalog`: `format_catalog` over a
  template text (a hostile `formats:` registry) and pattern probes, for
  the `authoring_format_catalog` target of the `host` group
  ([verify.md](verify.md)). `limits`: `key=value` lines (the value as
  JSON) through `Limits::from_json_pairs`, for the `authoring_limits`
  target of the same group; the whole expected answer (every refusal in
  order, or every value in effect) is worked out from the pairs and
  `Limits::specs()` alone and compared with the engine's, which must also
  agree with `from_pairs` and echo a key bounded.
- `fs/source.rs` — `read_source`, how both FS hosts read the file of a
  template, definitions or params: never past `InputLimits::bytes(input)`
  (recorded size of a regular file, else `take(most + 1)`), over it the
  `CoreError` of the parse (`CoreError::too_large`). `Pipes::Read` (CLI) reads
  `/dev/stdin` and FIFOs; `Pipes::Refuse` (MCP) opens regular files only. A
  pack file goes through the formatter's `read_pack_file` instead.
- `fs.rs` — the FS pack discovery both FS hosts share:
  `resolve_font_dirs`/`resolve_locale_dir` (flags > env > `./packs/*`),
  `primary_font_dir` (the dir a NEW pack is created in — the same
  precedence resolved directly rather than as `resolve_font_dirs(..)
  .first()`, which would leave an empty-list arm no input can produce; a
  test pins the two equal at every position), `find_locale_file`,
  `load_locale_pack`; errors = `FsPackError`.
- `prepare.rs` — `prepare`: the validate-gate → assets → layout → dedup
  pipeline shared by inspect/preview/render; `AssetsInput` = `Prepare`
  (FS walk) | `PrepareInjected` (bundled-byte walk) | `Prebuilt`;
  returns `Prepared { document, boxes, margin, diagnostics, assets,
  limits }` or the full `Diagnostics` on any errors. `PrepareCtx.limits`
  (`&Limits`; the context has no `Default`, so a host that sets none passes
  `&Limits::default()`; the CLI and the MCP server pass their flags') goes to the asset walk
  (`.image`; not applied to a `Prebuilt` store) and to `LayoutInput.limits`
  (`.layout`), and is copied to `Prepared.limits`. (No `title`: the PDF title —
  and the rest of the document metadata — resolves in LAYOUT and rides
  `document.metadata`, so the hosts pass the tree and nothing else.)
- `inspect.rs` — `InspectEnvelope { engine, document, boxes, margin }` +
  `inspect_json`.
- `formats.rs` (+ `formats/{variants,probe,pattern,exemplar,facts}.rs`) — the FORMAT
  CATALOG: `format_catalog(Option<&Template>, &LangPack, &[PatternProbe])`
  → `FormatCatalog { types: [FormatTypeEntry { field_type, fixed,
  variants: [FormatVariant { spelling, origin, samples, drops_time }] }],
  probes }`. `drops_time` marks a variant that discards the TIME — a
  date-table name resolved on a datetime slot, or a datetime pattern the
  pack wrote without time tokens. It is MEASURED, not tabulated from
  spellings: the variant renders the exemplar and its same-day twin at a
  different time (`exemplar::DATED_OTHER_TIME`), and equal output means no
  time token survived — which answers for a third-party pack and for the
  document's own `formats:` entries, as a spelling list could not — both
  pinned (`drops_time_answers_for_the_documents_own_registry_entries`). The
  inference has ONE precondition, guarded rather than assumed: every token in
  `shojiku_formatter::PATTERN_TOKENS` must render differently for the two
  exemplars or across days, so a token added later that moves under neither
  cannot silently escape the measurement
  (`every_pattern_token_is_visible_to_the_two_exemplars`).
  `formats/facts.rs` is the catalog's sibling query, over the same
  exemplars and the same dispatch (`variants::render_one`, `pub(super)`
  precisely so there is one door): `locale_facts(Option<&Template>,
  &LangPack)` → `LocaleFacts { id, date, number, currency_default,
  amount }` — what picking a `defaults.locale` / `defaults.currency` DOES,
  as rendered samples rather than as pattern strings. Samples render at NO
  variant, which is what a bare `{key}` binding resolves, and through the
  DOCUMENT's own chain — so an undeclared document's amount carries the
  fraction digits and no symbol (`symbol`/`name` are per-placement
  variants), while one whose `defaults.formats.currency` names a variant
  gets that variant, which is what its page prints. An agreement test pins
  the UNDECLARED case against the catalog's `default` row; the declared case
  is pinned by a literal, not by the catalog. `currency_default` is EMPTY when the pack declares none —
  the engine reports the absence, and a consumer decides what to say. It
  answers for a pack the caller loads itself, so a host can describe a
  locale it is not rendering through. Capability key `locale.facts`.
  Deliberately NOT part of `inspect`: a catalog is a function of (pack,
  registry) rather than of a laid-out document, and a probe describes a
  pattern the document does not contain yet, which `inspect` cannot report
  by construction. The template is OPTIONAL because a live editor's
  document is invalid for much of the time somebody is typing in it.
  `exemplar.rs` holds the fixed sample values — chosen to DISCRIMINATE
  what they illustrate (8 significant digits separate uniform-3 grouping
  from lakh/crore; the instant is after noon and carries a weekday and an
  era-bearing year; percentage is a FRACTION; quantity samples both plural
  arms). `probe.rs` runs one probe and bounds the caller-supplied list
  (`MAX_PROBES`, `MAX_PROBE_PATTERN`). `pattern.rs` is the INPUT side every host
  shares: `ProbeType` (`date`|`datetime` — the only types with a pattern
  form), `PatternProbe::new(type_name, pattern)` and `check_probe_count`
  (a request past `MAX_PROBES` is refused WHOLE), both failing as
  `ProbeError`, which a host maps into its own envelope. `variants.rs`'s
  dedupe is a `BTreeSet` and the registry half is capped at `MAX_FORMATS`. Echoed NAMES are guarded one file over, in
  `variants.rs` — `pickable()` is the whole rule, and it OMITS a name
  that would not survive the echo guard rather than offering a clipped
  or stripped spelling, because a catalog entry is re-authored back as
  `format: <spelling>` and a sanitized one would be a dangling reference.
- `preview.rs` — `preview_pages` (PNG per page) + `preview_raw` (RGBA)
  + the single-page `preview_page{,_raw}` (CLI `--page` / MCP `page` /
  WASM `pageIndex` rasterize ONE page). All four build `PngOptions` from
  `prepared.limits.png`, so a preview runs under the limits its document
  was prepared under.
- `capabilities.rs` — `EngineInfo`/`engine_info` (the `engine` block, which
  `inspect` repeats) and `Capabilities`/`capabilities`/`run_capabilities`
  (what the `capabilities` op answers on every host: that block + `limits`,
  one `LimitEntry` for each row of `Limits::specs()`; its `hosts` is
  `ENGINE_HOSTS`, the hosts that take these keys from their caller — add a host
  there in the change that gives it an entry for them; then `OF_ONE_HOST`, the
  limits one host has of its own, a copy that a test of that host holds equal to
  its table);
  the `CAPABILITIES` key array lives under `capabilities/list.rs`
  composing per-concern slices `list/{items,boxes,style,hosts}.rs`
  (const-concat, wire order preserved) — **append a key to the matching
  submodule whenever the wire format, accepted asset surface, or output
  surface widens**.
- The verified bytes-first font path is `FontStore::load_from_injected`
  over `resolve_face_bytes`; `from_faces` (no verify) is never exposed
  through this layer.
- `reference.rs` — the **key catalog**: `CATALOG` (`include_str!` of the
  committed artifact — inside the crate root, so `cargo package` and the
  Docker builder both see it) and `CATALOG_PATH` (a compile-time constant
  from `CARGO_MANIFEST_DIR`; the generator takes no argument and reads no
  environment, so nothing a caller supplies steers a write).
  `ANNOTATIONS` (`include_str!` of `reference/annotations/en.yml`, the
  authored per-key prose; English only — the engine does not translate).
  `reference/address.rs` (DEFAULT, crate-private) — `locate`: a dotted node name
  (`Style.fontSize`, `Item.text.data`, `PointSpec.item`, and `@<key>` for an
  undiscriminated branch itself, `PointSpec.@item` — or, for a bare scalar
  form with no key, `@<type>`, `BorderColor.@string`; either resolves only
  when exactly one branch answers it) onto its subschema, by lookup; the
  annotation merge and the fact keywords both resolve through it.
  `reference/facts.rs` + `facts/` (DEFAULT) — `extensions(catalog)`: the
  `shojiku_core::facts` tables as catalog keywords — the standard
  range and count words (`facts/limits.rs`), NO `default` anywhere (a form
  generator writes a `default` into the document, which would stop a
  `Style` key inheriting or put a key an older engine lacks into the
  file), and `x-shojiku-initial`, `-inherited`, `-style-keys`, `-holds-content`,
  `-initial-overrides`, `-ref`, `-capability`, `-form`, `-value-kind`, `-effective-when`,
  `-style-effective-when`, `-inert-values`, `-decoration-only`,
  `-not-inherited`, `-ignores-padding`, `-value-capabilities`,
  `-style-capabilities`, `-style-below`, `-style-when`, `-max-cells` — and `merge`, which writes them and returns
  the addresses that named no node.
  `facts/surfaces.rs` — the nodes a `style:` is written on, each with its
  `Surface`, and the keywords about its style keys (`words(surface)`, which
  also writes `-not-inherited` and `-decoration-only`); a table's own layers are
  on their `style` key, and a column's on `Column.style` (text), `Column.type`
  (`-style-when`: every `ColumnType` whose `ColumnContent` is not text) and
  `Column.cell`.
  `facts/below.rs` — `shojiku_core::facts::below` as `-style-below`, with the
  capabilities a layer needs, and `not_inherited(surface)`, the inherited keys
  a surface takes that have no row; `below/tests.rs` writes a value on one
  layer at a time and compares what each part draws, and holds that every row
  is one a suite draws (`tests/table.rs` a table's layers, for a table in a
  container and one in the flow body; `tests/items.rs` items, spans and marks,
  and the layer `outer` through a table cell and a `repeat` cell). `facts/tests/drawing.rs`
  — one item per surface, laid out to compare what is drawn.
  `facts/initials.rs` — `stated()`: every key outside `Style`/`LineStyle`
  with the value it takes when unset; `UNSTATED` / `UNSTATED_SHAPES` /
  `UNSTATED_ANYWHERE`: the optional keys with no one value, with why;
  `initials/tests.rs` holds each optional catalog key to one of the lists,
  `initials/tests/drawn.rs` lays out a template per stated key (unset =
  stated value ≠ another value).
  `facts/effects.rs` — `extensions()`: where a style key has no effect
  or a smaller one (vertical text only, inert values) and where padding is
  ignored, and `decoration_only(surface)`, the keys that reach a surface's fill
  and border alone, which `surfaces.rs` writes; its header lists the exceptions
  it does not state; layout does not read it.
  `effects/tests.rs` compares what each surface draws with and without a key; `effects/tests/conditions.rs` (vertical-only keys,
  inert values), `effects/tests/reach.rs` (padding, opacity, inheritance).
  `facts/limits.rs` — the ranges and counts: `RANGES` (keys that stop at
  zero), `NEGATIVE` (lengths and points that may be negative, with why),
  `FROM_ONE`, `COUNTS`, `CELLS` (`-max-cells`), and `shojiku_core::facts`'
  ranges for `Style` / `LineStyle`; `limits/lengths.rs` finds the nodes whose
  number is a length's, which all get `MAX_RESOLVED_PT` as `maximum` unless
  they have a narrower one; `limits/tests/cases.rs` has a document per ranged
  key and `limits/tests/ends.rs` lays each out at an end and past it;
  `facts/refs.rs` — `RefKind` (item / style / format / dataKey / font / locale /
  currency / language), the named references, every
  `styleNames`/`alternateStyleNames` list by name, and `NOT_REFERENCES` for
  the reference-shaped names that are not one;
  `facts/kinds.rs` — `ValueKind` (color / fraction), the `NAMED` nodes whose
  meaning their JSON type does not carry (the colour strings, incl. each
  `BorderColor` form's string but not the union; the two 0–1 opacities). The
  kind `points` is not a row: the shape `Points` carries it (core's
  `schema/points.rs`);
  `reference/tests/value_forms.rs` (+ `value_forms/`) — the value forms
  against the parser, over the committed catalog: `places.rs` collects every
  key, side of a per-side map and list element that takes a number or a
  length (`listed.rs` lists them by name, so one that stops taking a number
  fails), `holders.rs` has the
  smallest document of each object form that has one (a form with such a key
  and no document fails), `reached.rs` follows the catalog from its root to
  the form a document points at, `admits.rs` reads a node as a schema reader does
  (no ranges), and the suite holds that both sides give the same answer for a
  percentage, an `em` length, an absolute length, `auto`, an `fr` weight, a
  number and `null`; `numbers.rs` holds every number that is not a whole one to
  exactly one of `Points`, `fraction` and the named numbers with no unit, and
  lists the places that take `Points`; `ranges.rs` holds every length and
  number of points to `RANGES`-or-`NEGATIVE` and every length to a `maximum`;
  `facts/capabilities.rs` — node → capability key, by naming rule plus the
  `NAMED`/`BOX`/template lists (a listed pair replaces the naming rule for
  its node), and `UNGATED`, the keys no keyword
  states (a new spelling of an older key, a behaviour, a host feature);
  `capabilities/partial.rs` — `VALUES` (a `$defs` choice → value →
  capability), `STYLE_KEYS` (a surface → style key → the capabilities it
  needs together), `column_needs` (the rows of a column's `style:` by what its
  cells hold, also the ones `-style-when` carries) and `layer_needs` (those of
  a layer a key is looked up on). The
  tests require the committed `CATALOG` to carry every keyword with its
  value, merge into a copy and require every address to land,
  every capability to be gated, in `partial` or `UNGATED`, every value kind
  to sit on a value of its JSON type (a fraction held to 0..1) and every
  `#rrggbb` string and 0..1 number to carry one, and the `Style`
  properties and item types to equal `StyleKey::ALL` / `ItemKind::ALL`.
  `reference/generate.rs` (`schema` feature only) — two roots
  (`Template`, `Definitions`) into one `$defs`, `for_deserialize`, and the
  `StripDeveloperProse` transform that removes the `description`/`title`
  schemars lifts out of Rust doc comments, so the prose in the artifact is
  the AUTHORED layer rather than developer text in the wrong register;
  then the fact keywords (`reference/facts.rs`), refusing an address that
  lands nowhere.
  `reference/annotate.rs` (`schema` only) — merges the annotations onto
  the nodes they name, by LOOKUP not by walking, so a mistyped key cannot
  decorate an arbitrary subschema; it upgrades a boolean schema (`true`,
  from `Option<serde_json::Value>`) to the equivalent `{}` so the node can
  carry prose at all — `Schema.recommendedStyle` is the only one.
  `reference/annotations.rs` (DEFAULT feature) — the rule the gate is:
  `nodes()`, `branches()`, `anonymous_branches()`, `audit() -> Vec<Problem>`,
  plus `annotations/closed.rs` (`closed_values`/`closed_union`, the two
  spellings a closed value set reaches the catalog in); `parse()` reads the
  annotation file as `node: "prose"` pairs (`BTreeMap<String, String>`),
  through the YAML door, returning its `YamlError`.
  `reference/limits.rs` (DEFAULT) — the table of `docs/engine/limits.md`, from
  `capabilities().limits`, between markers of its own (`limits#settable`, not in
  `tables.yml`: every cell is the engine's); its test holds the committed page
  to it;
  `reference/tables.rs` + `tables/` (DEFAULT feature) — the reference's
  markdown tables: assembled from a spec, AUDITED against the catalog and the
  code registry. **Only a `Severity` cell reads the engine (the code
  registry); every other cell is the row's own key or authored text.** The
  row SET, the column-count invariant and the refusals are what is derived.
  `spec.rs` (`Table`/`Row`/`Column`/`Cell`/`Coverage`/`Source`, `parse()`
  → `YamlError`),
  `render.rs` (spec + catalog → GFM, and the `Registry` type = code →
  severity, whose entries `registry.rs` supplies), `splice.rs`
  (the marker pair and its four refusals), `audit.rs` (the completeness
  rule over both closed sets), `generate.rs` (one page's bytes, pure — the
  binary owns the IO).
  Data: `reference/tables.yml` — **35 tables** (28 key tables across 23
  pages, plus `diagnostics.md`'s 7). It holds only what the catalog cannot
  answer: which of a node's keys a page shows, how rows group, the column
  headers, and the per-row prose. **The prose is authored, deliberately**:
  nearly every description and type cell says something the catalog does not
  carry — page context, cross-page links, and constraints like `≥ 0` that the
  wire validates at parse time rather than in its schema.
  `src/bin/reference-gen.rs` — `[[bin]]` with `required-features =
  ["schema"]`, so a default build never compiles it. Wiring over
  `reference::run` (below); it takes no arguments and reads no environment.
  Artifact: `reference/catalog.schema.json` — 88 named shapes, and **465
  annotatable NODES**, which is not the same set: the wire's tagged unions
  are internally tagged, so schemars emits them as `oneOf` branches rather
  than named shapes and the 15 item types plus the 2 body kinds live only
  there. A node is a shape, one of its properties, a DISCRIMINATED branch,
  or one of that branch's properties, its `type` included (`Item.text.data`,
  `Item.text.type`), or a key of one of the 8 ANONYMOUS branches (24 keys),
  addressed through the shape (`PageSize.w`, `PointSpec.item`); `audit`
  refuses a spelling that addresses two keys (`Problem::Ambiguous`). The two
  roots (`template`, `definitions`) are `$ref`s `generate.rs` builds, so
  their prose is a constant there. A second, grammar-free test walks every
  `properties` map in the artifact and fails on any key without a
  description — the release-note claim, asserted directly.
  Gates: `make reference:generate` regenerates the catalog AND rewrites the
  generated tables in `docs/engine/*.md`; `make reference:check` runs the
  schema tests **and** the drift comparison — the comparison alone is an
  idempotence claim and would protect a wrong artifact just as well.
  The tests over the artifact's own properties read `CATALOG` and so run
  in the DEFAULT suite (and the coverage gate); only regeneration and
  determinism need the feature.
  The tables carry three gates of their own, all DEFAULT-suite so
  `engine:test` and the coverage run both hold them: every page is what the
  generator would write (byte for byte); on the **22 nodes a `coverage: full`
  table names**, every key is shown, excused with a reason, or covered by a
  declared subset; and every one of the **157** `DiagnosticCode` variants is
  documented by at least one row —
  at LEAST one, because `not_an_array` and `container_depth_exceeded` are
  each raised at validate time and again at layout time and each section
  says its own thing.
  **The table-completeness half is PARTIAL, and the boundary is worth
  knowing**: 22 of the 51 property-bearing catalog nodes carry a
  `coverage: full` table, covering 203 of 336 properties. The rest are not
  table-guarded — a page with no key table (`form_marks.md`) has nothing to be
  incomplete, and a row whose `keys:` names `grid` covers `grid` without
  looking inside `CharGridSpec`. The WIRE is still guarded: the annotation
  audit next door walks every node, so a new key arrives un-annotated and
  named. It is the TABLE that may quietly not mention it.

  What the generation removed: a hand-written table could carry a row with
  more cells than its header, and GFM drops those — `diagnostics.md`'s
  placement-rules section had **9 of 14 rows** in that state, so nine codes'
  meanings did not render at all. A row now emits one cell per COLUMN by
  construction.

  `reference/pages.rs` + `pages/` (DEFAULT feature) — the OTHER half of the
  doc set, the one no spec assembles: the `## Diagnostics` sections the pages
  write themselves. `audit(pages, &Vocabulary) -> (Vec<Problem>, Census)`, a
  pure line scan (no regex crate, no filesystem, echo clipped at 64 chars) with
  THREE rules. Column 1 of an in-section table must be a `DiagnosticCode`
  (`Problem::UnknownCode`); every other backticked token in the section
  carrying an UNDERSCORE must be a code, a `CAPABILITIES` key, or a catalog
  word (`Problem::UnknownToken`); and OUTSIDE any section, a token spelled the
  way a code is spelled must be one of those three or excused by name
  (`Problem::CodeShaped`). `pages.rs` holds the shape (`Problem`,
  `Census`, `Vocabulary`, `audit`, and the excusing pass); `pages/scan.rs` the
  walk — section boundaries, fences, column 1 vs the rest, the 64-char echo
  clip and the `diagnostics-token-exempt:` waiver; `pages/prose.rs` the third
  rule's data — `OUTSIDE_THE_REFERENCE` (just `features.md`), the `EXCUSED`
  list with a reason per name, and `code_shaped`, which is NARROWER than rule
  2's bare underscore: lowercase ASCII words joined by single underscores, no
  dots, so a DOTTED capability key and a `camelCase` wire key are out of reach
  by shape — five undotted ones (`char_grid`, `page_break`, `page_number`,
  `qr_code`, `repeat_flow`) ARE code-shaped and pass on the union lookup, not
  on the shape. The per-line `diagnostics-token-exempt:` waiver is the second
  rule's only; this rule's hatch is `EXCUSED`. `pages/vocabulary.rs` — `catalog_vocabulary`
  (an ITERATIVE walk, so nothing recurses) and `Known::of_this_build()`, which
  holds the three sets in ONE place so the drift test and `reference-gen`
  cannot audit against different vocabularies.
  Pinned by `Census`: pages, pages with a section, pages with a table, table
  rows, column-1 code occurrences, distinct codes, underscore-bearing
  in-section tokens (those in column 1 and those the second rule judges), and
  **0 waived**. The exact values are asserted in
  `pages/tests/committed.rs` and move with every docs edit, so they are
  deliberately not restated here (they went stale once already); `make
  engine:test` names the new value when one moves. The census is the
  anti-vacuity half and is not decoration: an inert scan reports zero problems,
  and only these numbers tell that apart from a clean tree.
  Three lookups because two are not enough: **12** pages carry a
  `Capability keys:` paragraph INSIDE the section, and on **4** of them it names
  an underscore-bearing key nothing else defines (`image.fit.cover_none`,
  `checkbox.auto_size`, `inspect.text_metrics`,
  `style.borderStyle.dashed_dotted`, `style.lineBreak.strict_loose`) — so
  registry ∪ catalog leaves a residue of 6 and registry ∪ capabilities leaves 0.
  The THIRD rule is why `features.md` is named: measured over `docs/engine/`,
  43 backticked code-shaped tokens are unknown to all three lookups and **35 of
  them occur only there** (the other 8 are exactly the excused set below) — it is the capability and decision LOG, not a reference page,
  and the MCP catalog already excludes it. Over the other pages the rule
  reads every backticked code-shaped name, and a handful of occurrences of 8
  names are excused (`deny_unknown_fields`, five MCP tool names, `prepare_assets`, and
  `font_embedding_restricted` — a `FontError` message tag whose two `fonts.md`
  uses are what the rule was built for). `Census::excused_names` counts
  DISTINCT excusals HIT and the drift test holds it equal to the list's
  length, so an entry that stops being needed reds rather than masking.
  The catalog clause
  covers no token today that the capability list does not — it is there for the
  sentence that quotes a wire VALUE (19 catalog words carry an underscore), not
  for the current residue.
  **What it does NOT reach**, since a gate's scope is the thing its own tests
  cannot tell you: the heading is matched EXACTLY (a renamed one drops out —
  the pinned section count is what fails then, not silence); of the tokens
  the census pins, the column-1 claims are held to the registry and the rest
  fall to the second rule, so the single-word names beside them (`overflow`, `ellipse`,
  `checkbox`) go unchecked by both and a mistyped one-word capability key is
  not caught (no CODE hides there: every registry code has an underscore, and
  a test says so); and **a code claim written as PROSE is held only to the
  union**, so a page stating its codes in a sentence can name a real
  capability key or wire value that is no diagnostic code and pass — a typo or
  a rename is still caught, a collision is not.
  The THIRD rule's own blind spots, swept rather than assumed: it sees only
  BACKTICKED runs, so an unbackticked `snake_case` word is out of reach;
  fence tracking is ` ``` ` only, so a `~~~` block would be read as prose
  (**0** in the corpus today, so this is latent, not live); and a 4-space
  INDENTED code block is not a fence, so a sample inside one is judged as a
  claim — a false POSITIVE, which reds a gate rather than passing a defect.
  **This is deliberately a second mechanism** checking a `Code` table against
  the registry; the reason, and the measurement that the two never touch the
  same bytes, are in [../agents/engine.md](../agents/engine.md) § The key
  catalog. The whole CLASS is swept rather than assumed: all **29** `Code`
  tables in `docs/engine/` are audited by exactly one of the two — 22 here, 7
  by the spec on `diagnostics.md`, **0 by neither** — which is what stops a
  table filed under a third heading from being guarded by nothing.

  `reference/run.rs` + `run/` (`schema` only) — what `reference-gen` DOES,
  extracted so a test can drive it: `run(&Job { catalog, docs, tables })
  -> Result<Outcome, Refusal>`. Two ordering claims, and only the first
  previously held: the pages are audited BEFORE any write, AND every output is
  computed before any is written (`tables::page` is pure), so a CONTENT refusal
  leaves the tree byte-identical rather than half-regenerated. `Refusal::Io` is
  outside that claim by design: a write failing midway leaves what it already
  wrote, and nothing pretends otherwise. The binary
  is now wiring — it builds the `Job` from the same compile-time
  `CARGO_MANIFEST_DIR` constants and maps `Refusal` to stderr plus an exit
  code — which matters because a `main` is outside every gate here
  (`required-features` keeps it out of the coverage build and nothing runs
  it), so an ordering asserted only there was asserted by nobody.
  `Refusal`/`Outcome` carry rendered strings and flat counts rather than
  `pages`/`tables` types: the binary only prints them, and keeping the
  generator's signature independent of the two audit modules means widening a
  `Problem` is not a change to this crate's published API. **Narrowing those
  two modules to `pub(crate)` was tried and reverted** — measured, it turns 17
  items into dead code (all of `tables/audit.rs`, five `Table` fields, the
  splice markers, `catalog_vocabulary`, `Known::sizes`), because every one of
  them serves a DEFAULT-suite drift test and `dead_code` does not count
  `#[cfg(test)]` usage.

  `reference/tables/registry.rs` (DEFAULT) — `registry()`, the code→severity
  map, in ONE place for the reason `Known::of_this_build` gives for the
  vocabulary. It was hand-built twice (the binary and the drift test) before
  this existed. The severity WORD is an exhaustive match, so a new `Severity`
  variant is a compile error and library code carries no `expect`; a test pins
  each arm against what serde emits.

## engine/fetch — the host-side font fetch layer

The FIRST and ONLY network code in the repo, and a host crate no engine
crate depends on (CLI only today). Turns a pinned reference (`FaceSpec`
with `sha256` + `url:` hint, no file) into bytes on disk BEFORE render,
so layout/render/sign/verify stay socket-free.

- `ensure.rs` — `ensure_faces(specs, cache, policy, transport, Mode)`:
  present file untouched → cache blob repoints → url fetched (≤3
  redirect hops, each re-policy-checked) → hash-verify against the pin
  (any mismatch = hard error, nothing unverified cached) → cache →
  repoint.
- `policy.rs` — `FetchPolicy` https-only host allowlist (exact or
  `.`-boundary suffix; IP literals + userinfo rejected;
  `with_extra_hosts` = CLI `--font-fetch-allow`).
- `transport.rs` — `Transport` trait + `HttpTransport` (ureq+rustls,
  native roots; redirects DISABLED so the core re-checks each hop).
- `read.rs` — `read_capped` (streaming size cap + sha256 in one pass;
  `is_sha256_hex` guards digests before they become cache paths).
- `cache.rs` — `FontCache` content-addressed blobs (atomic tmp+rename,
  re-hash-on-read self-heal; hand-rolled platform cache root — no
  `dirs` crate, MPL).
- `error.rs` — `FetchError`/`TransportError` + the clip guard on echoed
  URLs.
- `fuzz.rs` (+ `fuzz/tests.rs`, `tests/fuzz_corpus/`) — doc-hidden
  `redirect_chain`, the `fetch_redirects` fuzz harness: `ensure_faces`
  with a scripted transport (first input line = `url:`, the rest = each
  hop's `Location`) that ASSERTS every request it receives is an https,
  userinfo-free, non-IP URL on the default allowlist (decided without
  calling `FetchPolicy::check`), plus a request-count and error-length
  bound. Map of the fuzz crate: [verify.md](verify.md).

## engine/cli — thin wrapper over authoring

- `lib.rs` — the crate root is now the command TABLE alone
  (`render`/`validate`/`inspect`/`preview`/`formats`/`sign`/`sign-prepare`/
  `sign-complete`/`verify`/`font add`/`capabilities`) plus the module
  wiring and re-exports; `main.rs` thin.
  `VerificationFailed` carries an exit status only, and
  `ValidationFailed` carries the diagnostics as well (stderr already had
  them as prose; `--report` needs their codes and typed args) — both
  have already printed the JSON that explains them, so `main.rs`
  suppresses a second stderr line for each.
- `args.rs` (+ `args/signing.rs`) — the flags each command takes. Split out
  of the root when the two external verbs would have pushed it past the
  300-line cap, and split AGAIN by subject: the four commands that sign or
  check a signature live together, which is what makes "no key crosses the
  external verbs" readable rather than something to re-derive from a flag
  list. `ReportArg` (the `--report` flag) is flattened into every command
  whose outcome an SDK consumes.
- `args/limits.rs` — `LimitArgs`, flattened into every command that reads a
  document: authoring's `limits::flags` over `Limits::specs()` and
  `--limit KEY=VALUE`, so `clap::Args` is written by hand and no limit is named
  here. It keeps the pairs in the order of the command line, and `checked()` gives the `Limits` or `CliError::InvalidLimit`; each
  command calls it before it reads a file. `args/limits/tests.rs`: the order
  and a second parse; `tests/bin/limits/`: every key at its value and one past
  it, raised ones, refusals and `--help`, from the binary.
- `external.rs` (+ `external/tests.rs`, `tests/{accept,refuse}.rs`) — the
  `sign-prepare` / `sign-complete` pair: signing with no key, no
  passphrase and no prompt in reach. `Prepared` carries the C ABI's own
  four key names (`toBeSigned`/`digest`/`byteRange`/`capacity`), because
  the two subprocess SDKs read the SAME object off both hosts. The
  algorithm SPELLINGS come from `shojiku_signing::SignatureAlgorithm`
  rather than a table here, and the finishing half goes through
  `PresignedSigner` + `sign_document` — the same writer the local-key path
  uses, so the external route cannot drift from it.
- `formats.rs` — `shojiku formats`: the catalog as JSON. `--templates` is
  OPTIONAL (the locale's vocabulary is useful with no document; a NAMED
  file that cannot be read is still an error, which is a different case),
  and `--probe <type>:<pattern>` splits at the FIRST colon only, because a
  pattern routinely contains one (`datetime:HH:mm`); the type rule and the
  count cap are `authoring`'s (`CliError::BadProbe` / `TooManyProbes`).
- `font.rs` (+ `font/{ids,write}.rs`, `font/tests/hostile.rs`) — the only
  command that writes to paths it DERIVES rather than paths the caller
  named (`--output`, `--report`): `font add` turns a licensed font file
  into a pack (`<font-dir>/<pack>/manifest.yml` + the
  copied face, sha256 pinned), creating the pack or APPENDING a face to
  it. Both rules a generated pack must satisfy are the LOADER's
  (`shojiku_layout::{face_sha256, embedding_restricted}`), never restated
  here — a pack this writes and the engine then refuses is the one
  failure a generator exists to prevent. `FontPackError` is its own
  vocabulary (one `CliError::FontPack` arm, kind `font_pack`), since
  `font add` carries no `--report` for an SDK to branch on. `ids.rs` =
  the pure rules (the pack-id charset applied to family/face ids too, the
  `-bold`/`-italic` face-id suffixes matching what the Designer's
  browser-side builder mints, the face file-name guard); `write.rs` = the
  FS half only, deciding nothing — pack dir via
  `authoring::fs::primary_font_dir`, the size cap + parse probe, the
  existing-manifest read (through the formatter's bounded
  `read_pack_file`), and the face-then-manifest commit with the
  manifest written tmp+rename. Its tests provoke every IO refusal with a
  DIRECTORY where a file belongs: the gates run as root, so an unreadable
  file proves nothing.
- `error.rs` — `CliError` (wrapping `FsPackError`/`FetchError`/
  `SigningError`/`KeyError`/`VerifyError`) and its classification:
  `class()` splits caller error from a refused document, `kind()` is the
  stable string an SDK branches on. Both are APPEND-ONLY contract, and
  the kinds shared with `engine/capi` keep the capi's spelling — five
  SDKs already map those strings. `error/tests.rs` walks one case per
  variant, which is where the whole vocabulary is reviewable at once.
- `report.rs` — the `--report <path>` envelope: `ok`, `diagnostics`
  (the `Diagnostics` value itself, so it serializes as the
  `{"items": […]}` object the shipped SDKs parse), `pageCount` (render
  only), `verification` (verify only, on either verdict), `failure`
  (absent when ok). `clip` bounds the echoed message exactly as the
  capi's does. `main.rs`'s `fail()` writes the report on the FAILURE
  path — the path an SDK most needs and the easiest to leave out —
  swallowing the write's own error so the operation's real cause is
  what the caller is told.
- `commands.rs` — `run_*` wrap authoring; `run_render` returns
  `Rendered` (bytes + diagnostics + page count), all three of which the
  report needs and only the bytes of which used to survive the call.
  `prepare_layout` reads files,
  resolves the locale, then `load_fonts` (`resolve_face_specs` → fetch
  only when a face is absent via `shojiku_fetch::ensure_faces` →
  `FontStore::load_from_specs`; the all-present fast path skips fetch
  entirely), then `authoring::prepare` + `render_pdf` composition;
  `report_fetched` prints one stderr notice per downloaded face.
- `source.rs` — `read`: `authoring::fs::read_source` with pipes read, and its
  errors as `CliError::Io` / `Core`. `run_validate` prints a `Core` one as the
  diagnostic.
- `sign.rs` — `run_sign` over `shojiku_signing::sign_document`. The
  passphrase is asked for ONLY after the signing crate reports the key
  needs one, so an unencrypted key never prompts and a script never blocks
  on a question it cannot answer. `PassphraseSource` is a trait purely so
  the terminal read — the one line no test harness can run — does not drag
  the rest of the command out of the tests with it.
- `verify.rs` — `run_verify` over `shojiku_verify::verify_document`
  (map: [verify.md](verify.md)). `--anchor` is REQUIRED, because
  verification never consults the machine's trust store and so has no
  default to fall back on; several `--anchor` files are concatenated, so one
  flag holding a chain and several holding one certificate each behave
  identically. A document that fails to verify is NOT a `CliError`: the
  report prints either way and the exit code carries the verdict.
- Flags: pack `--font-dir`/`--locale-dir` (repeatable, earlier wins),
  `--font-pack` (repeatable — extra pack ids resolved BEFORE the locale's
  own `uses`, so a user face id shadows a bundled one; re-guarded by the
  resolver, since a flag is no more trusted than a parsed entry),
  `--lang`; fetch `--offline`/`--font-fetch-allow`; asset
  `--assets-dir`/`--asset-mode`/`--allow|deny-dynamic-image`; preview
  `--output`/`--scale`/`--page`; sign
  `--input`/`--key`/`--cert`/`--output`/`--passphrase-env`; verify
  `--input`/`--anchor`; the limits (`--max-*`, `--limit`) on the commands that
  read a document (capability `cli.limits`); the machine-readable `--report` on render/sign/
  verify (capability `cli.report`) — and deliberately NO flag carrying the passphrase
  itself, since `argv` is readable by other processes and lands in shell
  history (pinned twice: `tests/bin/sign.rs` proves it is absent from the
  help, `src/tests/args.rs` proves clap REJECTS it), and none sizing the
  signature window, since the default holds
  every signature this release can produce.

## engine/mcp — the stdio MCP server

Hand-rolled newline-delimited JSON-RPC 2.0 (zero new deps, no async
runtime — user decision, features.md § Decision log). The second thin
host over authoring.

- `lib.rs` — `ServerArgs` (pack flags like the CLI, and the `HostLimits` of
  the server), `McpError` (only transport I/O aborts), `run_stdio`.
- `limits.rs` — `HostLimits` (`engine: Limits`, `server: ServerLimits`): what
  every tool that reads a source takes from `ServerArgs`, never from its
  arguments. `ServerLimits` is the server's own table, with its `SPECS`:
  `maxInlineBytes` and `maxLineBytes`. `HostLimits` is a `Table` over both, so
  authoring's one check reads them together. `limits/args.rs` — its
  `clap::Args`: authoring's `limits::flags` over the rows of both tables,
  checked while the flags are parsed, so a wrong one is clap's error (exit code
  2) and the server does not start.
  `tests/bin/limits/`: calls, listings and refusals from the binary.
- `rpc.rs` — framing (`read_frame` holds at most the cap of a line and skips
  the rest of a longer one; the fuzz harness passes a cap of a few bytes;
  `write_frame`, error codes incl. MCP's `RESOURCE_NOT_FOUND` -32002,
  `RpcError { code, message, data }` — the tool surface's `(code,
  message)` pair converts into it — and the clip echo guard).
- `server.rs` — the serve loop + dispatch (`initialize` version
  negotiation + declared capabilities + `instructions`, `ping`,
  `tools/list`, `tools/call`, `resources/list`, `resources/read`;
  notifications never answered).
- `fuzz.rs` (+ `fuzz/frames.rs`, `fuzz/uri.rs`, each with a `tests.rs`;
  replayed by `tests/fuzz_corpus/`) — doc-hidden harnesses for the `host`
  fuzz group. `frames` reads a byte stream with `read_frame` and
  answers each line through `server.rs`'s `handle_line`, skipping
  `tools/call` (its tools read the fuzzing machine's files); `uri` reads
  reference and example URIs through `resources::read` and the read tool.
  Map of the fuzz crate: [verify.md](verify.md).
- `instructions.rs` — the `INSTRUCTIONS` const returned at initialize:
  three-file model, the authoring loop, the example surface, the
  reference surface, and the staleness rule. A signpost, size-pinned by
  its tests.
- `examples.rs` — the bundled-example catalog: `SourceFile`,
  `CatalogEntry { id, title, description, files }`, `catalog()` (built
  once behind a `OnceLock`) and `find(id)`. Prose COMPOSES from
  `examples/gallery.yml` (`include_str!` + `shojiku_core::yaml`) for the 25 listed
  entries plus an `EXTRAS` table for the 9 the gallery does not list (2
  `dev/` + the 7 presets) — never a second copy of the gallery text.
  `examples/embed.rs` — the
  compile-time `include_str!` table of all 34 entries' source files (the
  one place that knows the repo layout); `examples/uri.rs` — the
  `shojiku://example/…` grammar, a closed charset that refuses `.`/`..`,
  `%`-escapes, control bytes and separators, so a reference NEVER becomes
  a filesystem path. `examples/tests.rs` holds the DRIFT GATE: the
  embedded set is asserted equal to the real `examples/` directory in
  both directions, per-entry file lists included, plus the build-time
  per-file size bound.
- `reference.rs` — the authoring-reference catalog: `Page { stem, group,
  summary, shapes, title, body }`, `catalog()` (built once behind a
  `OnceLock`) and `find(stem)`. `reference/embed.rs` — the compile-time
  `include_str!` table of the 33 `docs/engine/*.md` pages
  (`features.md` excluded; the one place that knows where the reference
  lives, and what makes `docs/engine/` a COMPILE-time input — see the
  `COPY docs/engine` line in `docker/Dockerfile` AND the `!docs/engine`
  un-ignore that has to follow `docs` in `.dockerignore`, without which
  the COPY has nothing to copy). **What it costs, measured on the shipped
  image**: the 323 KB of markdown lands verbatim in `.rodata` (every page
  found byte-for-byte in the binary; none in the `shojiku` CLI, which
  embeds neither tree), making `shojiku-mcp` 9.8 MB — the reference is
  3.1% of that binary and 0.19% of the 168 MB image. The build CONTEXT
  pays 482 KB, the whole of `docs/engine` including the unembedded
  `features.md`.
  `reference/page.rs` — the `---`-fenced front-matter split + parse
  (`group`, `summary`, `shapes`) and the H1; the page→shape map IS the
  front matter, so there is no second artifact to drift, and an
  unparseable page is DROPPED (the count gate then fails rather than the
  catalog silently shrinking). `reference/uri.rs` — the
  `shojiku://reference/<page>[#<fragment>]` grammar, the same closed
  charset as the example one (maintained in two copies; `uri/tests.rs`
  holds them EQUAL codepoint by codepoint, `#` excepted as the fragment
  delimiter) plus a `MAX_FRAGMENT` bound of 64 against a longest real
  selector of 30. `reference/nodes.rs` — resolution into
  `shojiku_authoring::reference::CATALOG`: a page's `$defs` fragment, and
  a selector's matches (a bare key ENUMERATES every owning shape —
  `table#style` is on five — `#<Shape>` / `#<Shape>.<key>` narrow; an ITEM
  page also answers for its own `oneOf` branch of `Item`, so `image#fit` and
  `image#Item.image` resolve, as do `template#Item.image[.fit]`). The
  fragment's `$ref`s point OUTWARD (the partition guarantees it), so
  `REF_RESOLUTION` rides the document as `$comment` and the same sentence
  rides `howToRead` and the `get_reference` descriptor. `reference/tests.rs`
  holds the two DRIFT GATES — the embedded set against the real
  `docs/engine/` directory both ways, and the declared shapes as an exact
  PARTITION of the catalog's `$defs` (asserted engine-side, not only in
  the site's suite) — plus `MAX_REFERENCE_BYTES`, the family's own
  build-time size bound, measured over what a read ANSWERS (body + schema
  half) rather than over the `.md` file: 96 KiB, against a largest
  response of ~65 KiB on `template`, whose 7 KiB of prose carry a 58 KiB
  schema half.
- `resources.rs` — `resources/list` (both families in one listing: 34
  example entries + 34 reference pages, complete, no cursor) +
  `resources/read`, which dispatches on the URI's own prefix. The example
  half is here (an entry's files together, or one named file);
  `MAX_ENTRY_BYTES` 64 KiB caps a BUNDLE and refuses with the
  per-file URIs rather than truncating; a named file is served whole. The
  reference half has no read-time cap and its own, larger BUILD-time one
  (`MAX_REFERENCE_BYTES`, above) — a page has no per-file spelling to be
  refused towards.
  `resources/reference.rs` — the reference half: a page answers TWO parts
  (`text/markdown` body byte-for-byte + `application/schema+json` `$defs`,
  empty for the 11 pages that declare no shapes, so the contents array's
  shape never depends on which page was asked for), a fragment answers
  one `application/json` envelope naming each match's owning shape.
- `tools.rs` — dispatcher + content parts (base64 PNG image parts +
  diagnostics JSON part; `failure_result` — in-band `isError` carries a
  message OR the diagnostics). `tools/examples.rs` — `list_examples`
  (the catalog + how to fetch) and `get_example` (delegates to
  `resources::read`, so the two entry points cannot drift; an unreadable
  target comes back in-band as `isError` rather than as a protocol
  fault, unlike the resource spelling). `tools/schema.rs` — the pinned tool
  descriptors (`validate`/`render_preview` (page cap without `page`)/
  `inspect_layout`/`capabilities`/`list_examples`/`get_example`/
  `format_catalog`/`list_reference`/`get_reference`); inline/path either-or rides
  `allOf`+`anyOf`. `format_catalog` is the only descriptor that TAKES
  arguments and requires none of them — no `allOf`, no `required` —
  because a catalog answers without a document (`capabilities`,
  `list_examples` and `list_reference` also declare neither, but they
  accept no arguments at all). `tools/reference.rs` — `list_reference`
  (the page index + how to fetch, how to address a key, and where an
  outward `$ref` resolves) and `get_reference`, which delegates (through `tools::read_tool`, shared with
  `get_example`) to `resources::read`, answering the read's `contents` as
  embedded `resource` content parts one for one — never a JSON string
  wrapping the read — with the schema half and fragment envelopes as COMPACT
  JSON. Because that
  resolver dispatches on the URI's own PREFIX, each of the two get tools
  also answers the other family's URI — kept deliberately (the URI is
  unambiguous), said in both descriptors, pinned in both directions by
  `tools/reference/tests.rs`. `tools/sources.rs` — `Source` Path|Inline (`<name>`
  XOR `<name>Path`, `ServerLimits::max_inline_bytes` per argument). A path source is
  read through `authoring::fs::read_source` with `Pipes::Refuse`, never
  `read_to_string`: `/dev/zero` or a FIFO is refused in-band as a
  `ToolFailure::Message` naming the clipped path, not read without end or left
  blocking the stdio loop. A file over its size limit is
  `ToolFailure::Diagnostics`, which `validate` answers with `isError: false`
  and `format_catalog` beside the locale's catalog.
  `tools/assets.rs` — `AssetArgs` → `AssetPolicy` + root (capped id
  lists). `tools/pipeline.rs` — args → `prepare_from` (validation gate
  BEFORE pack/font loading — CLI-parity precedence). Per-tool impls in
  `tools/{validate,preview,inspect}.rs`. `tools/formats.rs` (+
  `formats/tests/{catalog,probes,refusals}.rs`) — `format_catalog`, the
  THIRD host over `shojiku_authoring::format_catalog` (the CLI and the
  wasm binding are the other two; `engine/capi` does not expose it). It
  is the only tool that loads a locale pack WITHOUT a font store —
  `pipeline.rs` is the one other `load_locale_pack` caller and builds a
  `FontStore` on the next line, while `validate` and the example tools
  need no pack at all — and the only one outside `pipeline.rs` that
  turns a source into a parsed document. A catalog is a function of
  (locale pack, template registry), so no params are read and no fonts
  are loaded. It parses the template ITSELF rather than through
  `load_sources`, because an unparseable one must still answer the
  pack-and-builtins catalog — with the `parse_error` beside it, since a
  registry-free half and no reason given reads as "the registry does not
  work"; those diagnostics are PARSE-only, never a second `validate`.
  Its probe list arrives as `{ fieldType, pattern }` objects (the wasm
  host's shape, not the CLI's `<type>:<pattern>` string): the COUNT cap (`authoring`'s
  `check_probe_count`, the same one the CLI and wasm apply)
  refuses the call as invalid params — the descriptor declares
  `maxItems`, so an over-long list is a wrong-shaped argument — while an
  over-long PATTERN rides through to the engine's per-probe `refused`,
  which names WHICH probe. Every template tool response
  carries diagnostics (docs/agents/mcp.md bundle principle); binary e2e
  in `tests/bin/`.

## engine/wasm — the browser/Workers bindings

The third thin host (no FS). Two layers: a pure host-testable core (the
workspace gates run on it) + a `#[cfg(target_arch = "wasm32")]`
marshalling shim (never host-compiled; wasm-bindgen/js-sys
target-gated).

- `session.rs` — `Session` pure state machine: locale pack, accumulated
  `InjectedPack`s, `font_faces_needed` (the manifest's pinned `url`
  hints surfaced to the host), the retained `FontStore` (`load_fonts` =
  verified injected load; `load_fonts_subset` = the lenient browser
  preview load returning absent `uses` pack ids the host lazily
  fetches + re-injects on `missing_glyph`, `unknown_font_family` OR
  `layout_findings_omitted`),
  injected asset byte map, and the `Limits` every operation over a document
  reads (`render.rs`, `formats.rs`).
- `limits.rs` — `Session::set_limits` (the whole set through
  `Limits::from_json_pairs`, stored only when nothing is refused) and
  `limit_value`, what a JS number is as a JSON integer. In the core for the same
  reason as the probe-list parser below. `tests/limit_ops.rs` drives each key.
- `formats.rs` — the format catalog's pure core, INCLUDING the probe-list
  parser, plus `Session::locale_facts(template_src, locale_id, overlay)`.
  That one takes `&self` and touches NO session state: it `load_pack`s the
  named locale from the host's own pack text and discards it, so the panel
  can explain the tag the DOCUMENT declares while the preview keeps
  rendering the tag `set_locale` stored. An id that resolves to neither a
  builtin nor the overlay is a `WasmError::Locale` refusal — the id is
  author-typed, so its echo rides the same clip/control-strip guard as
  every other host-misuse detail. The parser lives here rather than in the shim because the shim is
  never compiled by host clippy/test/coverage, and a parser is not
  marshalling: putting it there would have shipped it unexercised by every
  host gate. It refuses (`deny_unknown_fields`, an unknown type name, a
  type with no pattern form, more than `MAX_PROBES`) rather than defaulting,
  the last two by `authoring`'s `PatternProbe::new` / `check_probe_count`
  (which sanitize the echoed type name); `WasmError::BadProbes` is its host-misuse error.
- `error.rs` — `WasmError` = host-API misuse ONLY (document problems
  are diagnostics, never thrown), carrying a stable snake_case `code()`
  + typed `args()` (control-stripped/clipped) — an append-only registry
  a JS host branches on instead of matching the message.
- `render.rs` — `validate` → diagnostics JSON; the shared `ready` +
  `stage` (parse → validate → layout); `render(PageFormat, …, page?)` →
  `RenderResult` (PNG or raw pages + inspect + diagnostics; raw
  all-pages capped by `MAX_RAW_PAGES` so uncompressed pages cannot
  exhaust the heap); `render_pdf` → `PdfOutcome` composing
  `shojiku_render_pdf::render_pdf` HERE in the host exactly as the CLI
  does (authoring stays PDF-free; no scale/page/cap so browser bytes
  cannot differ from the CLI's).
- `shim.rs` (wasm32-only) + `shim/marshal.rs` — the `#[wasm_bindgen]
  Engine` binding surface + value conversions: setLocale / setLimits /
  fontPacksNeeded / fontFilesNeeded / fontFacesNeeded / addFontPack /
  addFontFile / loadFonts / loadFontsSubset / addAssetFile / validate /
  renderPng / renderRaw (one arg order surface-wide: template, params,
  definitions, scale, pageIndex?) / renderPdf / formatCatalog /
  localeFacts; a `WasmError` becomes a
  thrown JS Error carrying `code` + typed `args`. `limit_pairs` reads the
  object of `setLimits` and refuses all but a plain object, which it knows by the
  prototype; the real-wasm suite of
  the Designer (`gui/designer/src/integration/wasm.test.ts`) tests it.
- Built via `make engine:wasm` (Docker: wasm32 target + pinned wasm-bindgen +
  pinned `wasm-opt -Oz` + `wasm-release` profile → `engine/wasm/pkg`,
  size-budgeted; in `make verify`). Browser golden path in
  `engine/wasm/e2e/` (Playwright, `make engine:wasm-e2e`, on-demand).

## engine/capi — the shared C ABI cdylib

The FOURTH thin host (`cdylib` + `rlib`, the wasm crate's shape — the rlib is
what keeps the workspace test/clippy/coverage gates on it). Host-side only:
never in the wasm build, no crate depends on it, and **no `shojiku-fetch`
dependency**, so the render path it exposes is socket-free. The FFI SDKs
(python/ruby/c#/java) load it; `engine/napi` LINKS it (node has no stdlib FFI,
so its addon reaches the engine through this host rather than beside it) and
php/go get the CLI.

**Three contracts the whole surface rests on** (`include/shojiku.h` states
each for the C side): nothing is NUL-terminated — every string and buffer
crosses as (pointer, length), because PDF bytes contain NUL; ONE allocation
kind crosses (`ShojikuResult`) with ONE destructor, and accessors LEND
pointers into it that die with it; a failure is data, never an unwind
(`catch_unwind` at every entry point — so **no profile building this crate
may set `panic = "abort"`**).

**Two failure levels, and they are not the same thing.** A non-zero status
means the CALLER erred (null pointer, non-UTF-8, a request the schema
rejects) or a panic was caught. A document that will not lay out, a pack that
is not installed, a key that will not sign are OUTCOMES: status 0,
`success` 0, diagnostics attached. That split is what lets an SDK raise for
the first and return a result object for the second (`docs/agents/sdk.md`).
Both levels render the same `{step, kind, message}` object, so one mapping
per SDK covers both.

- `src/lib.rs` — crate role + the unsafe discipline this crate introduces to
  the workspace (`deny(unsafe_op_in_unsafe_fn)` +
  `deny(clippy::undocumented_unsafe_blocks)`); re-exports the surface.
- `src/api.rs` (+ `api/tests.rs`) — the entry points
  (`shojiku_abi_version`/`engine_info`/`validate`/`render`/`preview`/`sign`/
  `sign_prepare`/`sign_complete`/`verify`) and the shared frame: check `out`,
  BLANK it (so an unconditional
  free in a binding's cleanup path is well defined), run under the shield,
  write the result or the failure-as-result. `deliver` is function-pointer
  taking, not generic, so one copy exists in the binary.
  `api/tests.rs` calls the `_with` functions and `api/tests/external_signing.rs`
  calls `sign_prepare`/`sign_complete`/
  `verify` from this crate's OWN test binary (one round trip plus the
  null-argument refusals): they are `#[unsafe(no_mangle)]`, so the unit and
  integration binaries each record them under their own hash, and a function
  the unit binary never calls has an execution count of 0 in the unit
  binary's coverage record. llvm-cov may report the unit binary's record
  instead of the integration binary's. A new `#[unsafe(no_mangle)]` export
  therefore needs at least one call from this crate's unit tests
  (`src/**/tests.rs` or a module under one).
- `src/api/documents.rs` — the entry points that read a document
  (`validate`/`render`/`preview`), each also as `_with`, which takes `options`
  first: each names its operation and hands the pointers on.
- `src/api/work.rs` — the `Work` enum (one variant per entry point) and the
  pointer borrowing. `documented` reads the options, then holds the length of
  the request to the limit they set. `on_engine_stack` runs every operation on a scoped
  thread of `ENGINE_STACK` (8 MiB) that the caller's thread joins: the host
  picks its threads' stacks (1 MiB on a JVM or Ruby thread), and the depth a
  document may have must not follow from that choice. A panic
  there is re-raised on the caller's thread into the same shield. Only the
  private `Lent` wrapper is `Send` — `Work` itself stays thread-bound by its
  raw pointers — and it lives inside `on_engine_stack`, whose caller waits.
  The `Work` enum is a VALUE, not a closure per entry point: a closure is a
  separate function in every copy of this crate, and each copy the caller
  does not reach reads to the coverage gate as dead code. Split from
  `api.rs` when the verify arm pushed that file at the 300-line budget.
- `src/status.rs` (+ `status/wire.rs`) — the status codes, `Failure` (one
  enum for both levels; `status()` decides which), and the two shields.
  **Both shields are non-generic on purpose**: a generic shield is
  monomorphized per call site and each copy carries an unwind arm no test can
  reach. `wire.rs` holds the `{step, kind, message}` rendering, the `clip`
  echo bound, and `encode` — infallible by signature, with the refused-value
  arm handled once in a non-generic helper.
- `src/input.rs` — the ONE place raw pointers are dereferenced: null rejected
  whatever the length says, cap checked before any read (`isize::MAX` when it is
  higher, the most a slice may hold), zero length never touching the pointer.
- `src/options.rs` — the `options` of a `_with` call: one JSON object with
  `limits`, read by hand so that an array is refused and a repeated key is kept
  for the shared check to refuse (`from_json_pairs`). A null pointer is every
  default.
- `src/limits.rs` — `HostLimits` (`engine: Limits`, `request: RequestLimits`),
  the limits one call runs under, as one `Table`; `RequestLimits::SPECS` is the
  row `maxRequestBytes`, which `capabilities` lists from a copy in
  `engine/authoring` that a test holds equal; `Cap`, the most bytes one argument may have
  with the setting that raises it, which a `too_large` refusal carries.
- `src/result.rs` (+ `result/access.rs`) — the handle and its accessors.
  One shape for every operation (an operation with no pages simply has none),
  so a binding learns one calling convention. The `json` slot is per-operation:
  engine info, a render's `{"pageCount": n}`, a verification report, or
  `sign_prepare`'s bytes-to-sign object. The last two take the SAME
  constructor (`json_and_diagnostics`, named for the shape rather than for
  either caller) — a second one for the second caller is how one shape
  acquires two spellings.
  A render's page count could NOT reuse `shojiku_result_page_count` — that
  one counts a preview's PNG buffers, and redefining it would move the ABI
  revision instead of appending to it.
- `src/request.rs` — the JSON envelope, `deny_unknown_fields` (a misspelled
  SDK key is a located error). Host-level caps mirroring MCP: the asset id
  lists and `scale`. Sources travel as TEXT — this host reads no template
  from disk.
- `src/ops/verify.rs` — the verifier wrapped. `success` is the VERDICT, not
  "a report came back": a binding that checked only `success` on a document
  whose signature fails would otherwise be told everything is fine, and
  fail-closed is the only direction a verification API may lean. The report
  rides the result EITHER WAY, because it names the checks this release does
  not perform; a failed verdict adds an error object naming the first failed
  check (scanned in the report's own order, so two runs blame the same one).
  A document that cannot be EVALUATED has no report at all — a different
  fact from an empty one. Anchors are required: there is no trust store to
  default to.
- `src/ops/sign/external.rs` (+ `external/tests.rs`) — the two-call signing
  surface for a key this process is never given. **Stateless on purpose**:
  no prepared-document handle crosses (one allocation kind, one destructor),
  so both halves take the same document/certificate/algorithm and `complete`
  RE-PREPARES — exact because appending the placeholder is deterministic, and
  it makes a digest that disagrees with the bytes impossible. `complete`
  builds a private `Fixed` `Signer` whose `sign()` returns the caller's
  finished signature and hands it to the SHIPPED `sign_document`, so the
  external route cannot fork the local one (a test pins byte identity).
  `prepare` takes the certificate + algorithm it does not need for
  `to_be_signed` so unusable material fails BEFORE a key-service round trip.
  `parse_algorithm` (the kebab wire spellings, refusal naming what IS
  accepted) and `require_signature` (empty is refused, not written) are free
  functions so the crate's OWN test binary covers them.
  `MAX_SIGNATURE_BYTES` = `DEFAULT_CONTENTS_CAPACITY`: longer than the whole
  window fits no container.
- `src/ops.rs` + `ops/{info,validate,render,preview,sign,verify}.rs` — safe Rust over
  borrowed strings; by the time these run the pointers are gone. `lay_out` is
  the CLI's `prepare_layout` without the file reads and without the fetch.
  Every operation over a document takes the limits as an argument.
  The render/preview backend refusals are `From` impls rather than per-site
  `map_err` closures, since the backends refuse only inputs the engine does
  not produce.
- `fuzz.rs` (+ `fuzz/tests.rs`, replayed by `tests/fuzz_corpus/`) —
  doc-hidden `request`, the `capi_request` harness of the `host` fuzz
  group: the fuzz input as the envelope of `shojiku_validate`, read back
  through the exported accessors and freed, asserting the status is never
  `SHOJIKU_ERR_PANIC` (the `catch_unwind` in `status.rs`'s
  `shield_result` turns a panic into `Failure::Panic`, which
  `shojiku_validate` returns as that status; the corpus replay test
  reports it as a failure of the never-`SHOJIKU_ERR_PANIC` assertion).
  Only `validate`: it reads no file and draws nothing. An input with a NUL byte
  is `options`, then the envelope: `fuzz/options.rs` holds what it asserts of
  them. `fuzz/outcome.rs` is the one call and the read-back. Map of the fuzz
  crate: [verify.md](verify.md).
- `include/shojiku.h` — hand-written (cbindgen was rejected: a new toolchain
  dependency for a small surface, and the prose is the point). A parity
  test in `tests/capi/header.rs` runs BOTH ways against the `#[unsafe(no_mangle)]`
  functions, over the return type and each argument's type and name in order,
  so the two cannot drift.
- `tests/capi/` — the near-e2e suite, driven through the exported symbols and
  the real accessors only: anything an SDK cannot do, the tests do not do.
  `external_signing.rs` (+ `external_signing/refusals.rs`) drives the two-call
  surface the way a KMS-backed SDK does, with an in-test key standing in for
  the service — the round trips (RSA, ECDSA, a leaf chaining to its CA), the
  byte-identity claim against the one-shot path, prepare idempotence, and the
  two outcomes the header says are NOT caught at the boundary (a signature
  over another document; a tampered file) proven to fail verification.
  `stack.rs` reads params at the YAML depth bound, and definitions of the
  largest `maxSchemaDepth`, from a 256 KiB caller
  thread — the header's stack paragraph.
  `limits.rs` (+ `limits/`) drives the `_with` functions: `keys.rs` a lowered
  limit for each key, `raised.rs`, `request.rs` the length of the request,
  `refused.rs` the options that are refused, with their whole errors.
  `threading.rs` pins the header's THREADING paragraph — four threads render
  one document and must produce the SAME BYTES as a single-threaded call, so
  both halves of the claim (no shared mutable state; determinism is not a
  single-threaded property) ship executed.
- Built via `make engine:capi-dist` (Docker, on-demand — not in `verify`): release
  cdylibs for linux x64/arm64 + windows x64-gnu with cross toolchains, plus
  `SHA256SUMS`, into the gitignored `dist/capi/`. darwin needs a macOS
  runner and is produced at release time.

## engine/napi — the N-API addon the npm package loads

The FIFTH thin host, and the only one that reaches the engine THROUGH another
host: it links `shojiku-capi` as an rlib and calls its entry points. Node has
no stdlib FFI, so it needs a native addon — but an addon that re-parsed the
request envelope and re-dispatched the operations would be a FORK of the C
host, two definitions of one append-only wire. So the envelope crosses this
crate UNPARSED and the status integers are capi's own. (`cdylib` + `rlib`,
the same shape as wasm/capi.)

**The shim is behind a non-default `shim` cargo FEATURE**, which is what a
target gate does for `engine/wasm`: `cargo test`/`llvm-cov --workspace` build
the default set, so the N-API marshalling glue never enters the 100%-lines
coverage surface, while `clippy --all-features` still lints it. Keep napi's
DEFAULT features on (`napi4` + `dyn-symbols`) — without them the addon links
and `dlopen`s and then fails at `require()` with `Module did not
self-register`.

- `src/call.rs` — the ONE place this crate crosses into capi: one handle per
  call, read into an owned value and freed on every path, every lent buffer
  copied out before the free. `read` takes the handle by POINTER so a null one
  is an ordinary answer rather than undefined behaviour — which is also what
  lets a test exercise that arm.
- `src/outcome.rs` — the owned result, carrying `status` beside `success`
  because those are the two levels the SDK contract rests on.
- `src/shim.rs` — the `#[napi]` surface. Every lifecycle call is an
  `AsyncTask` on the libuv threadpool (hence the npm package's async-only
  surface); ONE task type over a `Work` enum rather than one each. `renderWith`
  is `render` with options (no `validate` or `preview` here). `Buffer`
  borrows V8 memory and is not `Send`, so bytes are copied on the JS thread
  before the hand-off. `abiVersion` is the exception — a constant read.
- `build.rs` — `napi_build::setup()` under the feature; an empty `main`
  without it, so it costs no coverage.
- `src/call/tests/` — unit tests against the REAL engine (the crate's own
  binary, not the integration one, so the coverage gate sees them): the four
  operations, the two-level split both ways, hostile non-UTF-8 request bytes,
  and a byte-identity check against the capi path — the node SDK's determinism
  claim, made checkable.
- Built via `make engine:napi` (Docker: `--features shim` → `dist/napi/local/
  shojiku.node`, then LOADED under the node floor image to prove the artifact
  is what node thinks it is). In `make verify`.
