---
reference:
  group: concept
  order: 5
  keys: [diagnostics]
  summary: "The complete registry of every code the engine can emit, with severity and meaning."
---

# Diagnostics reference

Everything the engine wants to tell a human, a GUI, or an AI flows
through structured diagnostics:

```json
{ "severity": "warning", "code": "invalid_font_size", "category": "layout",
  "message": "fontSize -5 is not a positive finite number; using 10",
  "path": "sections.body.items[2]",
  "args": { "value": -5, "default": 10 },
  "origin": "layout/src/engine/resolve.rs:126" }
```

with severity `error` | `warning` | `info`. The engine **degrades, it
does not panic**: hostile or wrong input produces a diagnostic and a
defined fallback. `shojiku validate` reports the static set;
`render`/`inspect`/`preview` add the layout-time set.

The fields separate concerns so a localizing consumer (the React GUI's
ICU catalog) can render its own message and the engine never translates:

- **`code`** — a stable machine-readable identifier and the catalog key.
  A code and its per-code **arg keys never change name or meaning**. New
  codes are added freely; a code is removed only after a release has
  marked it deprecated, and its name is never reused (see Limitations).
- **`args`** — typed interpolation data (`String | Number | Bool`,
  serialized as bare JSON scalars); a consumer formats its own localized
  message from these. String args are control-character-stripped and
  length-clipped (untrusted echo). Omitted when empty. A diagnostic about a
  limit the host can raise has `setting`, the key of that limit (such as
  `maxPages`); it is absent when the limit is fixed or already at its largest
  value ([limits.md](limits.md)). `setting` always comes with `max`, the value
  of that key in effect. The `message` does not contain the key; the line the
  CLI prints for the diagnostic and its string form in an SDK end with it.
  Capability key: `diagnostics.args.setting`.
- **`message`** — the English default rendering of `code`'s template
  filled with `args`; a fallback for AI/CLI/dev, not the translation.
- **`category`** — a coarse, **re-categorizable** domain (`parse` |
  `data` | `style` | `layout` | `font` | `asset` | `format` | `limits`).
  Not part of the frozen contract; the emitting module is never folded
  into `code`.
- **`path`** — **always a structural address in the template**
  (`sections.body.items[2]`, `….cell.items[0]`, `….columns[1]`,
  `….headerGroups[0]`), in the
  same grammar as the `inspect` box index, so a consumer can select the
  offending node. Engine-synthesized structure only: a data key rides in
  `args.key`, never here. The exceptions are `parse_error` and
  `non_finite_number`: their `path` is the place in the file that `args.what`
  names, which can be the definitions or the params. Layout-stage diagnostics carry the innermost
  item being laid out — including `page_overflow`, which names the item
  that ran the page count away. What is about the whole document, not
  one item, carries no path (`layout_findings_omitted`, for example). A once-per-key warning (an unknown
  `fontFamily`, a repeated formatter degradation) names the FIRST item
  that triggered it. Capability key: `diagnostics.layout.path`.
- **`origin`** — the engine source location (`file:line`) that emitted
  it. Non-contract, free to churn, and safe to strip from untrusted
  output; a GUI hides it, AI reads it to investigate. Omitted when absent.

Duplicate diagnostics sharing a `(code, path, message)` are collapsed at
the output boundary (a warning re-emitted for one item across a measure
and a render pass), keeping the first occurrence.

Validation reports at most the first 1000 errors and the first 1000 warnings
it finds in the template. When it finds more, one `template_findings_omitted`
follows them. Its `count` leaves out a finding equal to a reported one; equal
findings that were not reported are each counted. What validation finds in
definitions and in params does not count towards either limit.

The layout has the same two limits for what it finds itself, and
`layout_findings_omitted` counts the rest in the same way: a key that is
missing in every row is reported once, and when it is past the limit it is
counted once for each row.

Preparing the images has the same two limits, and `asset_findings_omitted`
counts the rest in the same way: a problem that several rows share is
reported once, and when it is past the limit it is counted once for each row.
What an SVG leaves out (`svg_unsupported`) is counted once for each item or
column that shows the SVG, however many rows there are, and one SVG has at
most 1000 of these: when it leaves out more, the last one is "more problems in
this image are not listed". Items that name one image in the same way, by the
same `src:` or the same params key, count as one.
A `cell_image_assets_capped` found after the first 1000 warnings is counted
there and not listed.

Params have a limit of their own: the first 1000 problems are reported, and
one `params_findings_omitted` follows them. Its `count` is the number found
after the first 1000, taken before equal diagnostics are collapsed, so unlike
the template's it can count a finding equal to a reported one. Definitions have
the same limit, and one `definitions_findings_omitted` follows their problems,
before those of params.

A render, preview or inspect lists what validation reported, then what
preparing the images reported and then what the layout reported, each finding
once, so a warning validation did not report can still appear there. An error
in an image refuses the document before the layout runs.

## Parse errors

Malformed YAML/JSON, what the YAML reader refuses in any document
(non-finite numbers like `.nan`/`.inf`, a mapping key that is not a string
or appears twice, an integer wider than 64 bits, a local tag like `!note`,
nesting deeper than 120 levels), unknown keys
anywhere in the template (**every wire struct rejects them** — a typo'd
key is never a silent no-op), negative padding, `padding: auto`,
shorthand edge strings, invalid page sizes, and unknown enum values are
**structural parse failures**: the template is rejected outright, so
none of the codes below apply. `shojiku validate` surfaces the failure
as a single diagnostic instead of an opaque error so a GUI can render it
inline:

<!-- rf:table:start diagnostics#parse-errors (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Severity | Meaning |
| --- | --- | --- |
| `parse_error` | error | a structural parse failure, with `args` `what` (which artifact) + `path` (the field path, e.g. `page.size`; empty for a syntax error and for a limit on the file as a whole) + `detail` (the underlying message) + `line`/`column` when known + `setting` and `max` (the key that raises the limit and its value in effect, for a document over a limit a host can raise). A failure inside a template ITEM is located to the item (`sections.body.items[1]`, `…items[0].cell.items[2]`): the item's own inner path is lost to the tagged-enum buffering, so `line`/`column` are omitted there, and `key` names one of the item's own top-level keys when the failure is that key being unknown — confirmed by the item no longer making that complaint without it — and is absent otherwise (a nested key such as `style.fontSizee`, even one spelled like a key of the item; a wrong type; an unknown `type:`). The Designer offers to remove that key. A failure on the BODY itself is still stopped at `sections.body` by the same buffering, and its `line`/`column` point at the body's own start, not the offending key. A name over 1,000 characters is refused with this code too ([template.md](template.md#limitations)); `detail` quotes its start. |
| `non_finite_number` | error | a `.nan`/`.inf`/overflowing number anywhere in the artifact, with `args` `what` + `path` (the field path) + `line`/`column` |
<!-- rf:table:end -->

## Validation (static, `shojiku validate`)

<!-- rf:table:start diagnostics#validation-static-shojiku-validate (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Severity | Meaning |
| --- | --- | --- |
| `unknown_data_key` | error | a binding key is not in definitions (scalar, column, cell, or card scope; a table's header `label` is scalar scope). Checked in the header and footer bands as in the body |
| `empty_definitions` | warning | definitions was supplied but declares no properties; every binding will read as `unknown_data_key` (check the file's top-level structure) |
| `deprecated_syntax` | warning | a wire form that still parses and renders but will be removed: `args` `key` (the wire key, also the diagnostic's `path`), `form` and `replacement` (YAML spellings), and the two versions `since` and removed_in. Reported with or without definitions. No form is marked today. A deprecated form is removed in the next minor before 1.0, at the next major after it |
| `unknown_format` | error | a format variant not declared for the field |
| `not_an_array` | error | a table/repeat/list source key is not an array property |
| `interpolation_key_charset` | warning | a `{…}` that looks like an intended key uses characters outside `[A-Za-z0-9_.]`, so it prints its own braces; declare a name under `bindings:` to reach the key |
| `unused_binding` | warning | a `bindings:` declaration that no string in the item references |
| `binding_shadows_key` | warning | a declared name that also resolved at the ambient scope, redirected by the declaration (which wins); attaching options to the same key is silent |
| `invalid_binding_name` | warning | a `bindings:` name outside the reference charset, so no `{name}` could reach it |
| `definitions_format_ignored` | warning | a known semantic `format` (`currency`, `date-time`, …) sits on a base type it does not apply to; the base type is used |
| `definitions_enum_labels_ignored` | warning | a labeled `enum` member (`{ value, label }`) on a field that is not plain text; its values render unlabeled |
| `definitions_findings_omitted` | warning | more than 1000 problems were found in definitions; `count` is the number found after the first 1000 |
| `params_not_object` | warning | definitions were given and the outermost value of params is a list, a string, a number or a boolean (`actual`), so params were not checked against them; an empty file and `null` are checked as `{}` |
| `params_missing_required` | warning | a schema-`required` key is absent or `null` in params |
| `params_type_mismatch` | warning | a params value's JSON type differs from the declared schema type (`integer` rejects fractional numbers) |
| `params_out_of_range` | warning | a number violates the schema's `minimum`/`maximum` |
| `params_length_out_of_range` | warning | a string violates `minLength`/`maxLength` (characters), or an array `minItems`/`maxItems` |
| `params_enum_mismatch` | warning | a params value is not one of the schema's declared `enum` values |
| `params_unknown_key` | warning | a params key is not declared in definitions (the unknown subtree is not entered); location rides the `key` arg, never `path` |
| `params_findings_omitted` | warning | more than 1000 params problems were found; `count` is the number found after the first 1000 |
| `image_source_conflict` / `image_source_missing` | error | both / neither of `src`+`data` on an image |
| `column_content_conflict` / `column_content_missing` | error | both / neither of `data`+`cell` on a table column (`type`/`fit` beside `cell` conflict too); `cell` wins the render — see [table.md](table.md) |
| `undefined_style_name` | warning | `styleNames` references a name not in `styles:` |
| `too_many_styles` / `too_many_style_names` | warning | registry > 256 / name list > 16; extras ignored |
| `span_content_conflict` | warning | `spans` beside `text`/`data` (spans win), or a span with both `text` and `data` (data wins) |
| `empty_span` | warning | a span with neither `text` nor `data`; renders nothing |
| `empty_ruby_entry` | warning | a `ruby` entry with an empty `base` or `text`; entry skipped |
| `ruby_entry_too_long` | warning | a `ruby` entry whose `base` or `text` exceeds 64 characters; entry skipped |
| `too_many_spans` | warning | over the 256-span cap; extras dropped |
| `too_many_ruby_entries` | warning | over the 256 `ruby`-entries cap; only the first 256 apply |
| `ignored_span_style` | warning | span-inert style keys on a span's inline `style` |
| `shape_style_ignored` | warning | inert (text/box) keys on a shape item's (`rect`/`ellipse`/`checkbox`/`mark`) inline `style` |
| `shape_border_sides_ignored` | warning | per-side `borderWidth` on `ellipse`/`checkbox`/`mark` reduced to the top side |
| `layout_key_on_leaf` | warning | flex/grid keys on a non-container box |
| `grid_key_ignored` | warning | grid keys without `box.type: grid` |
| `table_pagination_key_ignored` | warning | pagination keys (`keepTogether`, `emptyBehavior` …) on a non-flow (bounded) table |
| `ignored_column_key` | warning | `fit` on a non-image table column |
| `mark_content_conflict` | warning | checkbox sets both `checked` and `data` (`data` wins) |
| `mark_binding_not_boolean` | warning | an `equals`-less mark binding targets a non-boolean field |
| `row_condition_not_boolean` | warning | an `equals`-less `row.conditionalStyles` entry targets a non-boolean field |
| `row_condition_scope_ignored` | warning | a `row.conditionalStyles` entry's `when` sets `scope: document`, which a row condition ignores — its key is read from each row |
| `reserved_format_name` | error | a `formats:` registry entry is named after a FIELD TYPE (`currency`, `date`, …); such a name is a type override on every type but `date`/`datetime`, so the entry would be unreachable almost everywhere |
| `too_many_formats` | warning | `formats:` registry over the 256-entry cap; extras ignored |
| `too_many_row_conditions` | warning | a table's `row.conditionalStyles` over the 16-entry cap; extras ignored |
| `too_many_bindings` | warning | an item's `bindings:` over the 256-entry cap; advisory only — every declaration still resolves |
| `too_many_document_entries` | warning | `document.keywords` / `document.authors` over the 64-entry cap; only the first 64 are written |
| `container_depth_exceeded` | error | nesting > 32; a template whose `items:` lists nest past it is refused when parsed, with this code and path (also enforced independently at layout) |
| `template_findings_omitted` | warning | more than 1000 errors or 1000 warnings were found in the template; only the first 1000 of each are reported, and `count` is how many more were found. No `path` |
<!-- rf:table:end -->

## Layout — geometry & resolution

<!-- rf:table:start diagnostics#layout-geometry-resolution (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Severity | Meaning |
| --- | --- | --- |
| `length_out_of_range` | warning | resolved length exceeds ±1e6 pt; default used |
| `percent_of_auto` | warning | `%` against an auto-height parent; value dropped |
| `page_margin_too_large` | warning | margins consume a page axis; that axis falls back to 0 |
| `orientation_ignored` | warning | `orientation: landscape` on a custom `{ w, h }` page size is ignored; express the orientation in the dimensions |
| `container_depth_exceeded` | error | nesting > 32; subtree skipped |
| `container_overflow` | warning | content taller than a definite-`h` content box; suppressed by `overflow: hidden` |
| `section_overflow` | warning | an unsplittable item is taller than the flow region |
| `flow_item_overflow` | warning | a definite-width flow item reaches `over` pt past the right edge of the `avail` pt flow region and renders off-sheet |
| `flex_row_overflow` | warning | a row's fixed children + gaps need `needed` pt but the parent content box is only `avail` pt wide; unsized children shrink instead and never warn, and `overflow: hidden` suppresses it |
| `vertical_text_overflow` | warning | a vertical text block needs `columns` columns (`needed` pt) but its box is `avail` pt wide. The block is placed whole: its columns do not continue on another page. With `textOverflow: visible`, a block placed directly in a flow warns only when not even one column fits; otherwise its columns continue on the next page |
| `sheet_overflow` | warning | a band / absolute-body item (a `line`'s endpoints included) reaches `over` pt past the right edge of the **sheet** and renders off-paper. The bound is the paper, not the margin box: reaching into the margins is a deliberate escape hatch, so only ink that leaves the sheet warns. Filling items never warn |
| `child_overflow` | warning | a column or `x`/`y`-positioned box child overflows its parent's `avail` pt content box by `over` pt. States the magnitude, never a side — cross-axis alignment runs after the check, and `alignItems: center`/`end` push the excess LEFT. Suppressed under `overflow: hidden`; a ROW child is reported once, by the row-level `flex_row_overflow` |
| `grid_column_overflow` | warning | a grid child (`child` pt) is wider than the `track` pt run of `span` column tracks it sits in, so it spills over its neighbour (an `auto` column sizes to its content; a fixed or `fr` one does not) |
| `grid_row_overflow` | warning | a grid child (`child` pt) is taller than its explicit `track` pt row track and overflows it visually (an auto row grows instead of warning) |
| `grid_span_overflow` | warning | a grid child (`child` pt) spanning `span` rows, the last of them explicit, is taller than the `track` pt those rows give it and overflows visually (an auto last row grows instead) |
| `page_overflow` | error | the document has more pages than `max` (`maxPages`, 500 unless the host sets it), so no document is returned |
| `grid_tracks_clamped` | warning | grid `columns`/`rows` outside 1..=64 tracks; clamped |
| `imposition_grid_clamped` | warning | `repeat` grid over 64 cells/page (or a zero axis); clamped |
| `char_grid_clamped` | warning | `char_grid` outside 1..=4096 cells/sheet; clamped |
| `char_grid_markup_clamped` | warning | an aozora note asks for more cells than the grid holds (a large-writing scale > `min(columns, lines)`, an indent/raise past the line); clamped |
| `invalid_cell_size` | warning | `char_grid` cell size not positive and finite; item skipped |
| `vertical_text_unsupported` | warning | `writingMode: vertical_rl` reached a text `mark:` (the circled-text overlay), whose glyph-band overlay is horizontal-only; the mark is skipped. Rich `spans` / `list` / table cells / `page_number` now render vertically. See [vertical_text.md](vertical_text.md) |
| `layout_findings_omitted` | warning | the layout found more than 1000 errors or 1000 warnings; only the first 1000 of each are reported, and `count` is how many more were found. No `path` |
<!-- rf:table:end -->

## Layout — placement rules

<!-- rf:table:start diagnostics#layout-placement-rules (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Severity | Meaning |
| --- | --- | --- |
| `table_in_cell` | warning | `table` inside a `repeat` cell / `repeat_flow` card / a table column's `cell:`; skipped (everywhere else a table places as a bounded block — see [table.md](table.md)) |
| `repeat_in_absolute_body` / `repeat_in_band` / `repeat_in_container` | warning | `repeat` outside a flow body; skipped |
| `repeat_flow_in_absolute_body` / `repeat_flow_in_band` / `repeat_flow_in_container` | warning | `repeat_flow` outside a flow body; skipped |
| `page_break_in_absolute_body` / `page_break_in_band` / `page_break_in_container` | warning | `page_break` outside a flow body; skipped |
| `page_number_in_body` / `page_number_in_container` | warning | `page_number` outside a band; skipped |
| `grid_span_clamped` | warning | `columnSpan`/`rowSpan` beyond the axis; clamped |
| `span_outside_grid` | warning | span keys on a child of a non-grid box; inert |
| `grid_fr_no_basis` | warning | `fr` row tracks in an auto-height container; sized as auto rows |
| `reflow_budget_exhausted` | warning | too many nested boxes needing a second placement (auto-height `stretch` rows, `flexGrow` columns, `fr`-over-auto grids); the innermost children keep their content size |
| `cut_marks_clipped` | warning | `cutMarks` have no room outside the grid on a sheet side; those ticks are omitted |
| `header_group_span_clamped` | warning | `headerGroups` spans exceed the table's columns |
| `anchor_unknown_target` | warning | a `line` endpoint or an `ellipse` names an `id:` no item carries; the anchored item is not drawn ([line.md](line.md)) |
| `anchor_cross_page` | warning | a line's two anchored endpoints land on different pages; the line is not drawn |
| `anchor_ambiguous_target` | warning | the anchored id is placed more than once on the page (a `repeat` element, a duplicate id); the FIRST placement on that page in document order is used |
<!-- rf:table:end -->

## Layout — content & data

<!-- rf:table:start diagnostics#layout-content-data (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Meaning |
| --- | --- |
| `missing_data` (warning) / `not_an_array` (error) | params problems at a bound key; `missing_data` is suppressed when a binding/field `placeholder` covers a blank value (data-binding.md) |
| `format_error` | value cannot render as the requested type; suppressed for a blank value covered by a `placeholder`, but NOT for a present-but-invalid one |
| `empty_text_item` / `empty_qr_code_item` / `empty_image_item` / `empty_char_grid_item` | neither `text`/`src` nor `data` set |
| `char_grid_overflow` | content past a band/absolute `char_grid`'s single sheet; dropped |
| `ruby_markup_invalid` | malformed aozora markup (unclosed `《`, empty reading, no base, over-cap, dangling `\|`; a large-writing note whose `「…」` target is not just before it or asks for a scale < 2; a placement note off a line head or a second one on a line); rendered literally |
| `aozora_note_ignored` | a `［＃…］` aozora note the engine does not act on (not a sheet break, a large-writing, or a placement note); rendered literally |
| `ruby_overflow` | a reading overflows its base run even at the 4pt floor |
| `ruby_base_not_found` | a `ruby` entry's `base` never occurs in the drawn text; reading skipped |
| `rect_missing_size` / `image_missing_size` / `qr_missing_size` | required `box.w`/`box.h` absent |
| `text_overflow` | wrapped text exceeds a definite `h` (`textOverflow: visible`, or `shrink` at its 4pt floor) |
| `span_overflow_unsupported` | `textOverflow: shrink`/`ellipsis` on a rich (`spans:`) block; falls back to `visible` |
| `unknown_font_family` | `fontFamily` matches no loaded family; the default face is used (warns once per family) |
| `missing_glyph` | characters the font cannot map (tofu); deduped per block |
| `unknown_format_variant` | a picked format variant exists nowhere; the default form rendered (deduped) |
| `unknown_currency` | a currency code without display data; the code itself used as symbol/name |
| `unknown_unit` | a semantic unit key missing from the locale pack; rendered verbatim |
| `format_pattern_ignored` | an inline `format: { pattern }` on a non-dated type; the default form rendered |
| `mark_missing_size` | a form mark without a positive `box.w`/`box.h` (a checkbox may omit them — it auto-sizes; an `ellipse` only with `anchor:`, and an axis it does author must still be positive); skipped |
| `mark_equals_type_mismatch` | a mark's params value type differs from its `equals` literal; not drawn. Also raised at validate when the DECLARED field type differs, which no params value can satisfy |
| `mark_equals_not_declared` | a mark's `equals` literal is outside the field's declared `enum`, so the mark can never be drawn |
| `mark_value_not_bool` | an `equals`-less mark binding's value is not a boolean; not drawn |
| `row_condition_type_mismatch` | a row's value type differs from a `conditionalStyles` entry's `equals`; the layer is not applied. Also raised at validate against the DECLARED field type |
| `row_condition_equals_not_declared` | a `conditionalStyles` entry's `equals` literal is outside the field's declared `enum`, so the layer can never apply |
| `row_condition_value_not_bool` | a row's value is not a boolean under an `equals`-less `conditionalStyles` entry; the layer is not applied |
| `visible_not_boolean` | an item's `visible:` field is declared non-boolean and the binding has no `equals`, so the item can never be shown |
| `visible_equals_not_declared` | an item's `visible.equals` literal is outside the field's declared `enum`, so the item can never be shown |
| `visible_type_mismatch` | an item's params value type differs from its `visible.equals`; not shown. Also raised at validate against the DECLARED field type |
| `visible_value_not_bool` | an `equals`-less `visible:` binding's value is not a boolean; not shown |
| `qr_content_too_long` / `qr_module_too_small` | QR content over 1 KiB (skipped) / modules under 1 pt (drawn) |
| `unsupported_link_scheme` / `link_url_not_ascii` / `link_url_invalid_character` / `link_url_userinfo` / `link_url_too_long` / `empty_link_url` | resolved `link.url` outside http/https/mailto/tel (or control chars) / containing a non-ASCII character / containing a space or another character a URI does not allow / naming a user before the host of an http/https URL / over 2048 bytes / empty — the link is dropped, the item still renders |
| `document_metadata_control_chars` / `document_metadata_too_long` / `invalid_document_language` | a resolved `document:` value carries control characters / is over its byte cap (2048, or 64 for `language`) / is not a `[A-Za-z0-9-]` language tag — that field is not written to the PDF and is NOT replaced by its fallback |
| `table_too_wide` | sized columns exceed the flow width |
| `row_overflow` | a row overflows with `autoPageBreak: false` |
| `invalid_column_width` / `invalid_row_height` / `invalid_cell_padding` | negative table geometry; clamped to 0 / treated as auto |
<!-- rf:table:end -->

## Layout — style guards (hostile values)

<!-- rf:table:start diagnostics#layout-style-guards-hostile-values (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Fallback |
| --- | --- |
| `invalid_font_size` | 10 pt |
| `font_size_out_of_range` | 10 pt (cap 1000 pt) |
| `invalid_line_height` | 1.4 |
| `line_height_out_of_range` | 1.4 (cap 1000×) |
| `invalid_letter_spacing` | 0 (magnitude cap ±1000 pt) |
| `invalid_flex_grow` | 0 (negative / non-finite `flexGrow`) |
| `invalid_size_bound` | bound unset (negative `minWidth` / `maxWidth` / `minHeight` / `maxHeight`) |
| `invalid_border_width` | no border (cap 0..=1000 pt) |
| `invalid_line_width` | 1 pt, the `line` wire default (cap 0..=1000 pt) |
| `invalid_border_radius` | square corners (a negative or non-finite radius) |
| `border_radius_ignored` | square corners (a per-side/`double` border, a `table`, or a form mark cannot round) |
| `invalid_opacity` | opaque (out-of-range / non-finite `opacity`; never invisible) |
| `invalid_color` | default color (echo snippet-capped) |
<!-- rf:table:end -->

## Assets (`prepare_assets`)

<!-- rf:table:start diagnostics#assets-prepare-assets (generated — edit the catalog or reference/tables.yml, then `make reference:generate`) -->
| Code | Meaning |
| --- | --- |
| `missing_asset` / `assets_root_missing` / `asset_traversal` | bundled path absent / no assets root / path escapes the root |
| `invalid_image_asset` (error) / `invalid_image_data` (warning) | undecodable static asset / dynamic data, or an image over `maxImageBytes`, `maxImagePixels` or `maxSvgNodes`; one over a limit also has `max`, the value in effect |
| `remote_asset_unsupported` | remote URL source; the render path has no network I/O |
| `dynamic_image_denied` | params-bound image blocked by the asset policy |
| `svg_unsupported` | SVG constructs outside the subset parser |
| `cell_image_assets_capped` | per-element cell images (table columns + repeat/repeat_flow cells) over a shared cap: the images loaded or refused by their decoder (`maxCellImages`, 1000 unless the host sets it) or 1,000,000 elements looked at, which is fixed; `max` is the one reached, and the rest are skipped |
| `asset_findings_omitted` | preparing the images found more than 1000 errors or 1000 warnings; only the first 1000 of each are reported, and `count` is how many more were found (warning). No `path` |
<!-- rf:table:end -->

## Limitations

- An existing code never changes meaning and its argument keys never
  change. A code is removed only after a release marked it deprecated:
  before 1.0 in the next minor release, from 1.0 at the next major. A
  removed code's name is never reused, so a matcher keyed on it cannot
  start matching something else.
- A consumer that matches on a code keeps receiving it until the code is
  removed, except in one case: a code replaced by more specific codes may
  stop being emitted in the release that deprecates it, because from then
  on the new codes report the same conditions. The deprecation notice names
  the new codes, and a matcher has to add them from that release on.
- The engine does not translate. Messages are English and carry typed
  arguments; rendering them in another language is the consumer's job.
- A wire form that still parses but is marked for removal draws a warning
  from `validate` until the release that removes it (`deprecated_syntax`).
  No form is marked today. Two forms became parse errors at once, with no
  warning release: in 0.3.0, a mapping key that is not a string, refused to
  close a hostile-input hole; in 0.4.0, a key with no value where a list or
  a mapping is needed (some optional template keys read it as left out:
  [template.md](template.md))
  ([architecture.md](../architecture.md) § Deprecation).

## See also

- [layout-model.md](layout-model.md) — the resolve caps that emit the geometry codes
- Each feature page lists the codes it can emit.
