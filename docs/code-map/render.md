# Code map — engine/render-pdf, engine/render-png

> AI-only, token-dense. Index + repo-wide conventions: [CLAUDE.md](../../CLAUDE.md).
> Read this BEFORE searching or editing the covered dirs; update it in the
> same PR whenever files/modules/boundaries here change.
> Companion: [layout.md](layout.md) — both backends draw the layout tree
> (`tree.rs`, the ONLY layout↔renderer contract), and this file uses its
> vocabulary (`RunView`, `LayoutItem`, `Dash`, `DocumentMetadata`)
> without redefining it.

Postures stated once: renderers never re-measure, re-format or re-shape —
shaping happened once in the layout font layer (`shape_run`); a renderer
draws the decided glyph ids/advances/offsets. The two backends paint the
SAME tree and mirror each other's conventions (`box_path`, `shape_stroke`,
`rect_path`, `build_chain`, `affine_transform`) so a fix in one is
checked against the other. Both read the layout names rather than
recompute: `TextBlock::line_runs`/`column_runs` (runs and their page
`x`/`y`), `run_box`/`band` (link and decoration rectangles),
`RunView::options`, `VGlyph::pen`/`draw_affine`, `italic_skew`,
`rect_cmds`, `SvgTree::viewbox_to_box`. `affine_transform` (in each
`paint.rs`) is the single place an f64 `Affine` narrows to the backend's
f32 transform. Clip groups are depth-capped and fail closed in both.

## engine/render-pdf/src (krilla; the Render stage's PDF)

- `lib.rs` — `render_pdf(layout, fonts, assets)`; font embedding (krilla
  subsets automatically); **`metadata_of`**: tree `DocumentMetadata` →
  krilla `Metadata`, written to BOTH `/Info` and the XMP packet, plus the
  catalog `/Lang` from `language`. `creation_date`/`document_id`/
  `creator`/`producer` are never set — that is what keeps two renders
  byte-identical.
- `annot.rs` — per-run/image-box krilla link annotations (one loop over
  `line_runs` or, for a vertical block, `column_runs`; the rectangle is
  `run_box`), added after the surface closes; each rectangle is cut to the
  area the enclosing clip groups share (**`visible_part`**, in f32), and one
  with no area left is not written. A group is skipped when `draw.rs`'s
  `clip_path` is `None`, as in drawing.
- `draw.rs` — the krilla draw calls. **`box_path`** picks the plain rect
  or the layout-built rounded path so a box's fill, stroke and clip
  follow one curve; **`shape_stroke`** builds the krilla `Stroke` from
  layout's `visible_stroke` (a stroke that paints nothing is `None`, an
  unusable dash is solid); **`paint_path`** is the one `draw_path` call for
  rects, lines, marks and SVG paths, and skips a path with neither fill nor
  stroke (krilla would fill it black). Raster images come
  from `images.rs`, via krilla's `raster-images` feature (pure codecs — no
  ttf-parser); SVG + form-mark paths (`LayoutItem::Path`) played back via `svg_path`, marks
  stroked through `rounded`; clip groups via `push_clip_path`/`pop`, their
  outline and the draw-nothing guard (depth cap, degenerate rect) in
  **`clip_path`**.
- `images.rs` — **`Images`**: the `AssetStore` of one render plus the krilla
  `Image` made from each raster, by the address of its bytes (assets of one
  image share them) and its format, so a raster drawn many times is decoded
  once. Passed down `draw_item`; krilla writes an image once per content
  either way, so the PDF does not depend on it.
- `paint.rs` — **`svg_fill`**: `SvgPaint` → krilla `Fill`, solid +
  linear/radial gradients; **`affine_transform`**: `Affine` → krilla
  `Transform` (gradients, synthetic italic, vertical glyph matrices,
  SVG viewBox).
- `tests/invisible.rs` — HALF the measurement `header.visuallyHidden` stands
  on. These probes render a plain `text` item at `style.opacity: 0` and never a
  table: they pin that text at paint alpha 0 still reaches the content stream
  as EXTRACTABLE text (`BT`/`Tf`/`TJ`), that krilla expresses the alpha as an
  ExtGState `ca 0` an opaque render does not carry, and that the operator COUNT
  matches an opaque render. The OTHER half — that a hidden header's label
  actually resolves to alpha 0 — is `layout/tests/e2e/table/hidden_header.rs`;
  the feature is proven by the two together, not by either alone. krilla
  exposes no text rendering mode, so alpha is the mechanism; these tests are
  why that is a fact rather than an inference. Inflates the streams with the
  `flate2` dev-dependency, admitting only PAGE CONTENT streams — krilla writes
  font programs under a dictionary identical to a content stream's, and an
  sfnt subset can carry the literal bytes `BT`/`Tf`/`TJ`, so "it inflated" is
  not a sufficient test and the positive controls would pass on font data.
- `text.rs` — glyph drawing per `RunView` (plain implicit run or rich
  span runs): fallback-chain glyphs grouped into per-face segments, per-
  run fill/stroke/skew/decoration (`block.band` rects); `map_glyphs`/
  `em_advance`; **`build_chain`** (primary + present fallbacks, shared
  with the vertical path; unknown primary → `UnknownFont`).
- `text/vertical.rs` — takes over when `block.vertical` is set: one loop
  over `TextBlock::column_runs` (plain column = implicit run, rich column
  = per-span runs), `arrange_vertical` per column with `run.options()`,
  each glyph drawn at `VGlyph::pen` under `VGlyph::draw_affine`'s matrix
  (rotated `mixed` Latin, compressed tate-chu-yoko), and SIDE decoration
  bands from `block.band`. The PNG backend mirrors all of this.

## engine/render-png/src (tiny-skia; the Preview stage's raster)

- `lib.rs` — `render_png` + **`render_raw`** (encode-free per-page
  **`RawPage`** `{ width_px, height_px, rgba }`, un-premultiplied RGBA a
  WASM canvas paints via `ImageData`); both share **`RenderRun`** — the
  ONE validate/cap home, whose `rasterize` consumes pages ONE AT A TIME
  so peak memory stays one canvas. Single-page primitives
  **`render_png_page`/`render_raw_page`** (`page: usize`, 0-based,
  bounds-checked via `page_at` → `RenderPngError::PageOutOfRange`) are
  byte-identical to that page of the all-pages fns. The cap is checked
  here against `PngOptions.limits`. A uniform `scale` (px/pt) is the only
  transform.
- `limits.rs` — **`PngLimits`**: the host-settable limits of this crate,
  field + default + `SPECS` row in one file (`maxPreviewPixels`, default
  64,000,000, most `i32::MAX / 4`; the comment says which arithmetic sets
  the most). Private field, changed only through `set`; a
  `shojiku_core::limit::Table`. `limits/tests.rs` takes every field apart,
  so a field with no row fails, and holds every most to `u32::MAX`.
  `raised_by` is the end of the text of `TooManyPixels`: the key, or nothing
  at the most.
- `canvas.rs` — the buffers the size of a page: `new_canvas` (the page, and
  the layer of a translucent SVG) and `new_mask` (a clip), reserved fallibly
  and handed to `Pixmap::from_vec` / `Mask::from_vec`, so a size that cannot
  be held or allocated is `CanvasAllocation` and not tiny-skia's abort
  (`TooManyPixels` is the cap check of `RenderRun::start` alone).
- `encode.rs` — `encode_page`: the PNG file of one rasterized page, with the
  bytes tiny-skia's `encode_png` gives (`tests/pages.rs` compares them),
  un-premultiplied in the canvas's own buffer and written through `png` into
  a buffer whose refusal is `RenderPngError::Encode`.
- `paint.rs` — the tiny-skia `Painter`. `box_path`/`shape_stroke` mirror the
  PDF backend's (same rounded path, same `visible_stroke` rule);
  `draw_path` plays back `LayoutItem::Path` via the shared `build_path`
  with round caps/joins; clip groups are a `Mask` threaded through every
  draw call: a clip fills a new one and `intersect` cuts it down to its
  parent, with the values of tiny-skia's `intersect_path`
  (`paint/tests.rs` compares the two), which allocates a second mask.
  **`solid_paint`** (solid color + opacity, anti-aliased) is the one solid
  `Paint` every fill and stroke uses; **`affine_transform`**: `Affine` → tiny-skia `Transform`.
- `paint/text.rs` — per-`RunView` glyph-outline fills
  (`FontFace::glyph_path`), synthetic bold/italic + decoration (`block.band`)
  per run; **`build_chain`** (face + id pairs for the glyph cache, shared
  with the vertical path).
- `paint/text/vertical.rs` — **`draw_text_vertical`**: the vertical-
  writing column path over `column_runs`, `VGlyph::pen`/`draw_affine`
  and `block.band`, mirroring the PDF backend.
- `paint/gradient.rs` — **`svg_paint`**: `SvgPaint` → tiny-skia `Paint`,
  solid + linear/radial gradient shaders.
- `paint/image.rs` — raster embed (via `shojiku_image::decode_raster`)
  and SVG replayed as paths. **`within_device_range`** skips (silently —
  a renderer has no diagnostic channel) a path whose device bounds,
  widened for the stroke when it is drawn, reach past `MAX_DEVICE_PX` (2^24) from the
  canvas origin: tiny-skia's scan converter panics on far-away curves
  (measured from about 8e8 px). The SVG parser's range keeps every
  ordinary image far inside it; only an image drawn more than about
  16,800 px wide or tall (about 5,600 px with a stroke at the parser's
  stroke limit), less its offset on the page, can reach it, which is where
  PNG may differ from PDF.
- `tests/allocation/` — a binary of its own, because its global allocator
  refuses the n-th large request: each page-sized buffer refused, and the
  growth of the PNG file, is an error, not an abort.
