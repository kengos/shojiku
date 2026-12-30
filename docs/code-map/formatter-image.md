# Code map — engine/formatter, engine/image

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.

Postures stated once: formatting degrades, never fails — every bad input
becomes a `FormatWarning`, echoed names clipped. Packs are UNTRUSTED
data: every numeric knob a pack supplies is range-checked at use. Spec
detail (the pattern-token inventory, currency variants, grouping rules,
the manifest wire's key list) lives in `docs/engine/`
([data-binding.md](../engine/data-binding.md),
[fonts.md](../engine/fonts.md)) — this map carries only who owns what.

## engine/formatter/src (display strings)

- `lib.rs` — crate root: locale-aware value formatting.
- `format.rs` — **format dispatch root**: `format_value(value, spec,
  variant, FormatContext, pack) → Formatted { text, warning }`.
  Precedence chain placement ← `Field.format` ← template
  `defaults.formats[type]` ← pack default via `effective()`/`Pick`; a
  placement variant naming a TYPE overrides the type — EXCEPT on a
  date/datetime field, where a name the pack or the `formats:` registry
  declares is a VARIANT and wins (`dated::declares`); a `symbol`/`name`
  pick on a Number coerces it to Currency keeping the variant
  (placement-pick-only, `format.currency.coerce`). `FormatContext`
  carries the template's `FormatDefaults` + `formats:` registry +
  `currency` doc-default code.
- `format/dated.rs` — everything that depends on the dated TABLES:
  `tables()` (a datetime reads `datetimeFormats` then `dateFormats`, a
  date reads `dateFormats`, each with the engine's own fallback pattern),
  `render()` (inline pattern → registry → tables → default+warning), and
  `declares()` — the guard the dispatch consults before the type-override
  check. `declares` and `render` must AGREE, and do by construction: both
  call **`declared_pattern`** (the `formats:` registry entry, else the
  first table with the name) with the same tables. `declares` returns true for
  exactly the names `render` finds a pattern for, or the override steals a pick
  the renderer was ready to honour. That was the defect (`format: date`
  on a datetime field re-typed the value instead of reaching the pack's
  `datetimeFormats.date`, visible only in ja-JP, where the two patterns
  differ).
- `format/datetime.rs` — date/datetime parse + the CLDR-subset pattern
  renderer. The token inventory is APPEND-ONLY (the list is published in
  data-binding.md) and is now exported as `shojiku_formatter::PATTERN_TOKENS`
  — `shojiku_authoring` walks it to prove every token DISCRIMINATES the two
  exemplars `drops_time` compares, so a token added later that renders alike
  for both (fractional seconds, a zone token while the pair shares an offset)
  reds instead of silently going unmeasured; `'…'` quoting with `''` escape (unterminated
  degrades); name tables and the era tokens resolve through the pack
  (**`pack_name`**: the preferred list's entry, else the fallback list's,
  else `None`; `month_name` and `weekday_name` keep their own defaults).
  Token matching is `starts_with_token` over the char slice — never a
  fresh `String` per iteration, which made the renderer O(n²) in pattern
  length on a path a TEMPLATE reaches (patterns are unbounded up to the
  template size cap, and the caller is on the RENDER path).
- `format/fill.rs` — `fill(layout, slots)`: the one pass that puts values
  into a pack layout's placeholders (currency symbol and name layouts,
  `unitFormat`, `percentFormat`); a value put in is never read again.
- `format/money.rs` — the three currency variants (bare | `symbol` |
  `name`); precision chain field → pack → the compiled CLDR fractions
  table. `format_quantity` = semantic key → plural word + `unitFormat`
  layout.
- `format/number.rs` — grouping/precision-clamp/trim shared by every
  numeric type; `group_integer` is generic over
  (`groupSize`, `secondaryGroupSize`) and treats 0/absurd sizes as "no
  grouping" (packs are untrusted).
- `format/text.rs` — the text arm: String/Boolean/Image display +
  the `enum` display-label lookup over `FieldSpec.enum_labels` (label by
  default, `value` pick → raw, other picks → label + UnknownVariant; a
  label-less field keeps its historical silent-ignore). `display_string`
  lives here.
- `lang.rs` — **`LangPack`** wire: month/weekday/dayPeriod name tables,
  `unit_format`/`percent_format` layouts, `eras: Vec<EraSpec>` +
  `era_year_one` + `era_for()`; locale-fonts accessors
  `font_pack_ids()`/`default_font()`/`font_fallback()`. **every pack door
  refuses an oversize input unread** on the core bound
  (`shojiku_core::MAX_INPUT_BYTES`, read rather than re-declared). The two
  locale-pack doors refuse it through the shared `ensure_pack_size` —
  `LangPackError::TooLarge`: `from_yaml_str` AND the builtin OVERLAY arm,
  which does not go through `from_yaml_str`
  and is the arm every host takes for a builtin id (`ja-JP` is the default,
  reachable from a browser via `set_locale`). A pack is host-supplied data,
  so it is parsed under the same posture as a template: past the size
  check, every pack door reads through the core YAML door
  (`shojiku_core::yaml`; `From<YamlError>` renders its
  `located_message()` into `LangPackError::Parse`).
  `tests/pack_positions/` (near-e2e) is the golden record of what the three
  pack doors (`from_yaml_str`, the builtin overlay over `ja-JP`,
  `PackManifest::from_yaml`) report on broken or edge-case documents, in one
  `expected.txt`.
- `lang/read.rs` — **`read_pack_file`**: the ONE way a pack file is read
  from disk (`LangPack::load`, the manifest in `packs.rs`, the locale overlay
  in `authoring::fs`, and the CLI's `font add`; the file of a template,
  definitions or params goes through `authoring::fs::read_source`): refuses a path that is not a regular file after symlinks
  (`/dev/zero`, a FIFO, a dir → `InvalidInput`) BEFORE opening it, refuses
  a recorded size over the core cap, and reads through `take(cap + 1)` —
  so the cap holds at the read, not only at the door the text is handed to. Oversize →
  `InvalidData` (an I/O error at the read, not `TooLarge`).
- `lang/specs.rs` — pack value specs: **`NumberSpec`** (separators +
  group sizes; the Indian `#,##,##0` rule is pack DATA, not code),
  **`CurrencySpec`** (symbol/name + formats + optional precision),
  **`UnitSpec`** (`one?`/`other`/`format?` + the plural `word()` pick).
- `lang/builtin.rs` — builtin locale packs: CLDR-generated YAML under
  `lang/builtin/*.yml` (regen `scripts/gen-locale-builtins.py` —
  authoring-time fetch, pinned CLDR version) embedded via
  `include_str!`; `BUILTIN_LOCALE_IDS` = ja-JP/en-US.
  **`LangPack::builtin(id, overlay)`**: case-insensitive +
  unique-language-prefix id match; per-key deep merge over the door's
  `yaml::Value` (maps recurse through a key index, new keys append;
  scalars/sequences REPLACE; a null removes the base's value — a mapping
  loses its key, a list empties — and a null on a key the base lacks is not
  put in, except an unknown `fonts` key, which `LocaleFonts` must refuse),
  then `yaml::from_value`. A `packs/locale/<id>.yml` is an
  overlay for a builtin, a whole pack otherwise. Also
  `currency_fraction_digits` over the compiled
  `builtin/currency-fractions.yml` (the full CLDR table, engine-wide).
- `lang/era.rs` — `EraSpec`/`EraDate`: strict `yyyy-mm-dd` wire + the
  date→era lookup.
- `ymd.rs` — `parse_ymd`, the one `yyyy-mm-dd` reader, shared by params
  dates (`format/`) and era start dates (`lang/era.rs`); `YearSign` says
  whether the year may carry a `-`.
- `lang/fonts.rs` — pack-manifest + locale-fonts wire.
  **`PackManifest`** (`packs/fonts/<pack>/manifest.yml`; camelCase,
  `deny_unknown`) — the manifest wire has ONE parse door, `from_yaml`, which
  is `shojiku_core::yaml::from_str` and returns its `YamlError` (the size
  refusal included, the door's own `OverLimit`); every caller renders it with
  `located_message()`; filesystem pack
  resolution (`packs.rs`), the injected bytes-first path (`packs/bytes.rs`),
  the wasm session's re-parse (`add_font_pack` takes the string from JS) and
  the CLI's `font add` all call it and wrap its message in their own error —
  with **`to_yaml`/`from_yaml`** kept BESIDE the wire
  type so a generator (`shojiku font add`) round-trips through the same
  pair the resolver parses with (`to_yaml` infallible by construction —
  only shapes the YAML door's writer cannot refuse). **`FontFaceDecl`** (`id`/`file`/
  `sha256` + variant keys + optional `url` — a fetch HINT for the
  host-side `shojiku-fetch`; `sha256` stays the guarantee).
  **`LocaleFonts`** (`uses: [pack-id]` + `default` + `fallback`,
  references only; `uses` is `deserialize_with`-guarded).
  **`FaceSpec`** = a resolved face + path + variant keys + sha256 +
  embedding-attest + optional `url` + owning `pack` id (the last two
  carry the fetch hint and a user-facing name to `shojiku-fetch`).
- `lang/fonts/pack_id.rs` — what a pack id may be: `valid_pack_id` = one
  path segment (the id becomes a directory name AND a fetch-URL segment
  on hosts) + the `deserialize_uses` hook that makes a hostile `uses`
  entry a locale-pack PARSE error — so `font_pack_ids()` can never hand
  one out.
- `lang/packs.rs` — **`resolve_face_specs`** +
  **`resolve_face_specs_with`** (same walk plus `extra` pack ids a HOST
  added outside the locale — the CLI's `--font-pack` — chained FIRST so
  a user face id shadows a bundled one on the first-id-wins dedupe;
  each `extra` re-checked by `check_pack_id` exactly as a parsed entry
  is). Finds each `uses` pack's manifest across the font search dirs
  (first dir wins; each dir CANONICALIZED, absent dirs skipped; a pack
  dir that is itself a symlink → `PackError::PackTraversal`).
- `lang/packs/confine.rs` — the confinement rules shared by both
  resolvers: `check_pack_id` (serde is bypassable — `uses` is a public
  field, so the resolver re-checks) → `InvalidPackId`; `confine` = the
  LEXICAL face-path check (`..`/absolute → `Traversal`), the only one
  the no-filesystem bytes path can make; `contained` = the FILESYSTEM
  check (symlinks followed, canonical path must stay under the pack
  dir; an ABSENT face is deliberately fine — a pinned pack travels
  without bytes; a dangling link is `Io`). The residual read-time race
  is benign: the loader sha256-verifies the bytes it actually read.
- `lang/packs/bytes.rs` — **`resolve_face_bytes`** (strict: every
  `uses` pack required → `NotFound`) + **`resolve_face_bytes_subset`** →
  `SubsetFaces { faces, missing }` (the browser-preview lenient path —
  only ABSENCE of a `uses` pack is tolerated, reported by id) over one
  shared walk (**`distinct_uses`**: each `uses` id checked, then yielded
  once, lazily, so the id check and the pack resolution interleave), so
  both resolve face-for-face. **`InjectedPack`**/
  **`FaceBytes`**: the bytes-first mirror — host-injected manifest
  strings + face bytes keyed by manifest `file`, same
  check/confine/dedupe as the filesystem path, sha256 downstream.
- `fuzz.rs` (+ `fuzz/pattern.rs`, `fuzz/paths.rs`, each with a `tests.rs`;
  replayed by `tests/fuzz_corpus/`) — doc-hidden harnesses for two fuzz
  targets ([verify.md](verify.md)). `date_pattern` (`pattern.rs`): a `formats:` registry pattern through `format_value`
  against ja-JP with an overlay that may rewrite the era and name tables;
  asserts an era year ≥ 1, an output length bounded by the pattern, and that
  no value with a `+` formats unless it is RFC 3339.
  `pack_paths` (`paths.rs`): locale pack + manifest through both bytes-first
  resolvers, with bytes supplied for every declared `file`; asserts that
  no face resolves from a `file` that is absolute or has a `..` segment,
  that the strict and subset resolvers agree, and (through
  `assert_one_path_segment`, shared with authoring's locale-id harness)
  that an id `valid_pack_id` accepts is one path segment.

## engine/image/src (image assets)

- `lib.rs` — crate root: image assets for the render pipeline.
- `error.rs` — **`ImageError`** (traversal/IO/injected-missing/policy/
  decode); `prepare_assets` converts to diagnostics — errors for
  template assets and policy violations, warnings for params-supplied
  content, so a render degrades instead of panicking.
- `geom.rs` — **`PathCmd`**: the backend-neutral vector-path currency
  shared by SVG assets, font glyph outlines, form marks, and both
  renderers; `Serialize` so it rides `tree::PathShape`; crate-root
  re-export.
- `source.rs` — classify a raw source string: bundled path / data URI /
  inline SVG / remote URL. `form_of` tells the form without copying the
  text (what `prepare` calls); the public `classify` wraps it.
- `limits.rs` — **`ImageLimits`**: the host-settable limits of this crate
  (`maxImageBytes`, `maxImagePixels`, `maxSvgNodes`, `maxCellImages`):
  private fields read through getters, the defaults, the rows (`SPECS`, each
  most with its reason) and `set`; implements `shojiku_core::limit::Table`.
  `MAX_CELL_IMAGE_ASSETS` is the public name of one default. `over(err)`
  gives an image refused over a limit its `max` and `setting` (every other
  `ImageError` is listed there as no limit), `cell_images_setting` the
  `setting` of `cell_image_assets_capped`; the 1,000,000 elements looked at
  have none.
  `limits/tests.rs` takes every field apart, so one without a row fails.
- `policy.rs` — `AssetPolicy`: open|bundled-only + per-item allow/deny,
  the source rules only; **`check_byte_cap(len, cap)`**, the ONE byte-cap comparison
  (`len > cap` → `TooLarge`) that `BundledFile::read`,
  `svg_text_kind` and `decode_data_uri` (the decoded length, computed before decoding)
  all call.
- `raster.rs` — magic-byte sniff + header-only dimension checks (a WebP's
  size is read by image-webp, the decoder both backends use, because
  imagesize keeps a lossy frame's scaling bits in its size), plus
  `check_gif_first_frame` (called by `kind_from_bytes` between the pixel limit
  and `check_decodes`: the loader refuses a GIF whose first frame is
  not exactly its logical screen: krilla sizes the PDF image by the
  screen but takes the first frame's pixels, so any other frame embeds a
  mismatched image; reads descriptors only, no LZW) and `check_decodes` (the
  loader's one question, after the pixel limit: does the decoder of this format
  read the image, asked by making krilla's calls; a PNG and a JPEG up to their
  pixels, a GIF and a WebP with them. Only what a decoder does not say itself
  is written here: the color spaces krilla takes of a JPEG, and its size
  against the header's. The decoders' limits are never raised, because krilla
  has no way to).
- `decode.rs` — `decode_raster`: encoded bytes → straight-alpha RGBA8
  (png/zune-jpeg/gif/image-webp) for pixel backends; `try_png` (up to the
  pixels), `try_gif` and `try_webp` (the color profile too) are krilla's calls
  for `check_decodes` and keep no pixel; `open_png` and `open_webp` check a
  palette and the sizes a WebP states before a frame is decoded
  (`decode/webp_sizes.rs`: every lossy frame of the file within the canvas, and
  an animation's first alpha frame the size of its pixels) for both uses;
  `zeroed` makes each buffer of pixels, `ImageError::Allocation` when the
  allocator refuses it
  (what a codec allocates inside is not covered; `tests/allocation/`, a
  binary of its own for its global allocator, refuses each); `codec_err` is the
  one bounded door for codec text (shared with `raster.rs`).
- `store.rs` — `AssetStore` (FontStore-style). Cloning an `AssetKind`
  shares its content (the raster `bytes` and the `SvgTree` are `Arc`s).
  `Asset::intrinsic_size` =
  raster pixel rect or SVG `viewBox`; **`Asset::clips_to_viewport`** =
  "can this asset paint outside the rect the fit math gave it" — true
  only for SVG, which is why layout clips every SVG image to its
  content box whatever the `fit`.
- `svg.rs` — subset SVG parser root: `SvgTree`/`parse_svg` (the element cap comes
  from `ImageLimits`; the group depth cap `MAX_GROUP_DEPTH`, 32, is a
  constant here because it guards the walk's recursion);
  `SvgTree::viewbox_to_box(x, y, w, h) → Affine` maps the viewBox onto
  a drawing box (both backends' SVG drawing pushes it through their
  `affine_transform`). `SvgPath.fill` is an **`SvgPaint`** = solid OR gradient. resvg/usvg
  are banned (MPL + ttf-parser). The viewBox is refused outside
  `bound::check_viewbox`'s limits before anything is walked.
- `svg/bound.rs` — **`Bound`**, the ONE coordinate range the sink, the
  stroke check in `walk.rs` and the gradient builder share:
  `RANGE_RATIO` (1000) viewBox widths in x and heights in y from the
  origin, per axis so `fit: stretch` cannot turn an aspect ratio into an
  unbounded device size. `check` refuses a point past the range or a
  non-finite one (`Refusal`); a refused path is not drawn and nothing is
  ever moved or reduced, so a line crossing the viewBox is drawn where it
  was authored or not at all.
  `stroke_limit`/`gradient_limit` size the other two: a wider stroke is
  dropped (the fill kept), a gradient past the limit is not used.
  `svg/gradient.rs`'s `rebase` first moves a `userSpaceOnUse` affine's
  translation into its points in `f64`, so the viewBox origin (bounded
  separately by `ORIGIN_MAX`) does not count against the limit when the
  linear part is invertible; when the rebased points exceed the limit
  (a very small linear part), the geometry as authored is checked
  instead. The range is what
  keeps every number the renderers compute in `f32` finite (the viewBox ->
  box scale, krilla's union of path bounds, tiny-skia's edges) — sized
  together with layout's drawn-size cap (`engine/image_fit.rs`) and
  render-png's device-range check.
- `svg/length.rs` — **`is_user_unit`** (unitless or `px`) and
  **`user_units`** (the number of a finite user-unit length); the unit
  check `parse_dimension`, `parse_stroke_width`, `attr_num` and the
  gradient `coord` share. Each caller keeps its own sign rule and wording.
- `svg/markup.rs` — `check`: what `parse_within` refuses on the text, before
  the XML reader sees it (namespace declarations, attributes on one element,
  the length of a namespace name). Not in `ImageLimits`: a host cannot set
  them.
- `svg/style.rs` — affine transforms + inheritable presentation attrs;
  `PaintRef` = solid | the position of a gradient | an unknown id; `parse_color`.
- `svg/walk.rs` — the element walk: group/shape traversal with node and
  depth caps, per-path bbox + gradient-fill resolution.
- `svg/path.rs` — `d=` parsing into transformed cubics, arc flattening,
  smooth-command reflection. **`PathSink`** applies the CTM and checks
  every point through `Bound`; the first refusal sets `refused`, and the
  caller draws none of the path and warns with the refusal's message
  (`arc_to_cubics` refuses an arc whose kurbo geometry is not finite,
  which kurbo would otherwise flatten to no cubic at all). The arc tolerance scales with the radius
  kurbo resolves, capping one arc at 11 cubics.
- `svg/paint.rs` — `Affine` (`[f64; 6]`, `from_row` order; layout's
  text matrices use it too; `GradientTransform` is an alias; both
  backends' `affine_transform` is the one place it narrows to f32),
  **`SvgPaint`**/`LinearGradient`/`RadialGradient`/
  `GradientStop`/`SpreadMode`: gradient stops in a local space + a
  `local→viewBox` affine; stop normalization + `MAX_GRADIENT_STOPS`.
- `svg/gradient.rs` — how a gradient fits the path it fills:
  `gradientUnits` user/objectBoundingBox via path bbox,
  `gradientTransform`, `spreadMethod`, focal point.
- `svg/gradient/table.rs` — **`Gradients`**: the
  `<linearGradient>`/`<radialGradient>` definitions of one document, by
  position; ids are looked up once, where a `fill` or `href` names them.
  `stops` follows the `href` chain (hop limit, cycle guard) to an
  `Arc<[GradientStop]>` normalized when the definition was read, which every
  path painted with it shares.
- `svg/gradient/parse.rs` — per-element + `<stop>` attribute/`style=`
  parsing.
- `svg/warnings.rs` — **`Warnings`**: the notes of one parse, each distinct
  text once, at most `MAX_WARNINGS` with a closing note. The texts quote the
  SVG through `Echo::inline`.
- `prepare.rs` — `prepare_assets` root: the template+params walk. Every
  function below it reports into one `DiagnosticCollector` limited to
  `MAX_ASSET_FINDINGS` per severity, and `asset_findings_omitted` counts
  the rest (`tests/omitted.rs`). The
  top-level `image_items` walk also descends into every per-element cell
  (repeat/repeat_flow cells AND a table column's `cell:`) via the
  `in_cell` flag, collecting images whose source is SHARED across
  elements — a static `src:`, or a `data:` binding at `scope: document`
  (one `dyn:<key>` asset, uncounted against the per-element cap).
  A static `src:` is stored as `src:<src>`, and one over
  `MAX_SRC_KEY_CHARS` (1,000) characters as `src-sha256:<digest>`
  (`src_key`, through the pure `asset_key` layout calls too).
  The two other store-id shapes shared with layout are **`cell_asset_key`**
  (`dyn:<array>[<i>].<key>`) and **`document_asset_key`** (`dyn:<key>`).
  **`is_element_scoped(image)`** is the ONE predicate the shared and
  per-element walks split on, so neither can both-claim or both-skip an
  item.
- `prepare/assets.rs` — **`Assets`**: the store being filled; `insert`
  records an asset and reports what an SVG leaves out (`svg_unsupported`),
  once for each path that uses the SVG.
- `prepare/cells.rs` — scoped per-element cell assets: `type: image`
  table columns AND `data:`-bound `image` items inside a per-element
  cell, each loading one asset per element as `cell_asset_key` =
  `dyn:<array>[<i>].<key>`, policy id = the column/image `id`, one
  shared `Cap` across both walks: `ImageLimits::max_cell_images` images
  counted (`Cap` keeps a copy, compares and reports with it)
  and `MAX_CHECKED_ELEMENTS` elements looked at. Both walks
  describe their binding as a `CellImage` and share
  **`load_per_element`** (cap checked before each element, which counts
  it; an image that was inserted, or that its decoder refused in this call,
  counts against the limit on images). A `scope: document`
  image COLUMN instead loads ONCE off top-level params under
  `document_asset_key` (`dyn:<key>`), uncounted, matching the id layout
  asks for.
- `prepare/cells/walk.rs` — the collection walks: **`tables`**
  finds tables in every section (`Sections::item_lists`: header band,
  body, footer band) AND nested in containers (a bounded or band
  table's image columns bind per row exactly like a flow table's, so
  the walk mirrors validate's recursion); `element_cell_images` finds
  the ELEMENT-scoped `data:`-bound cell images, skipping the
  document-scoped ones the shared walk owns, and skipping a band's
  `repeat`/`repeat_flow` (layout never draws one, so its images would
  only spend the shared cap).
- `prepare/load.rs` — **`Loader`** (policy, limits, root, `Loaded`; one for the
  whole walk): `static_asset` (template `src:`), `dynamic_asset`
  (params-bound) and `dynamic_value` (its tail, also the cell walk's) do
  the checks of ONE user of an image (deny list, `allows_inline_dynamic`),
  then `load` asks `Loaded` and reports a failure at that user's `path`. Its
  `Answer` is the asset, `Refused`, or `RefusedByDecoder` when this call ran
  the decoder that refused, which only the cell walk tells apart, to count it.
  Inline content is built by
  `data_uri_kind` / `svg_text_kind`; `dynamic_denied` is the one function
  that pushes `dynamic_image_denied` (also called by `cells.rs`);
  `kind_from_bytes` (bytes → raster or SVG asset; only a refusal by
  `check_decodes` is `by_decoder`) is `pub(crate)`,
  re-exported by `prepare.rs` for the raster fuzz harness.
- `prepare/loaded.rs` — **`Loaded`**: what each source loaded to, an asset
  or a `Refusal` (its `ImageError`, and whether the decoder said it), for one
  preparation, so the same image is read once and its assets share one `Arc`. By source text (looked up first by the address of
  the text, which the template and params keep in place) and by bundled
  file. It knows no policy and no `path`. A path that leads to no file fails
  per TEXT, because the error quotes the path; an error of a file that was
  found is shared by every path to it, so it must not quote one.
- `prepare/bundled.rs` — **`AssetsRoot`** None | Dir(FS) |
  Injected(host bytes map): the ONE bundled-byte loader both roots
  share, so an injected WASM host and the CLI reject the same
  `../`/absolute path and cap identically. **`locate`** confines the path
  (`confined_key`) and finds the file; **`BundledFile::read`** checks the
  byte cap and reads it. `BundledFile::name` identifies the file for
  `Loaded`: the CANONICAL path under a directory (so a symlink shares with
  its target, and `logo.png/` never takes the result of `logo.png`), the map
  key under injected bytes. `prepare_assets` = FS entry,
  `prepare_assets_injected` = bytes entry, both delegating to one walk.
- `fuzz.rs` (+ `fuzz/raster.rs`, `fuzz/svg.rs`, `fuzz/source.rs` and the
  shared `fuzz/tree.rs`, each with a `tests.rs`; replayed by
  `tests/fuzz_corpus/`) — doc-hidden harnesses for the `image` fuzz
  group. `raster`: bytes through `kind_from_bytes` under one of four
  `maxImagePixels` values, then `decode_raster` — the decoded size equals the
  header size (what the PDF backend embeds by), an accepted GIF's first
  frame is its logical screen, an accepted GIF or WebP decodes, no accepted
  PNG or JPEG is refused by a size limit of its decoder, error messages stay
  bounded. `svg`:
  `parse_svg` under the default limits. `source`: one params value
  through `prepare_assets_injected` with a line of host settings
  (`fuzz/source/host.rs`: source rules, and caps given to
  `ImageLimits::set`, whose answer is checked) — remote never
  loads, a bundled path loads exactly when confined and injected within
  the caps, traversal is reported, disallowed inline content gets no
  asset, no diagnostic is reported twice. `tree::assert_tree` is the ONE check of `svg/bound.rs`'s limits
  on an accepted tree (viewBox size, point range, stroke and gradient
  limits, at most one path command per input byte), shared by all three;
  `bound.rs`'s constants and `MAX_GRADIENT_STOPS` are `pub(crate)`,
  re-exported by `svg.rs`, for it. Dropped geometry is checked per seed
  in the replay, not by the harness.
