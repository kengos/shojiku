//! Vertical plain-text block building. Columns fill top-to-bottom
//! and lay out right-to-left from the content box's right edge; each
//! [`TextLine`] is a column the renderers draw via `font::arrange_vertical`.
//! The block-level knobs all apply with the axes swapped: `textOverflow`
//! against the box WIDTH (the vertical overflow axis — clip / shrink /
//! ellipsis via [`super::voverflow`]), `verticalAlign` as the CSS-logical
//! column-stack shift, `hangingPunctuation` past the column bottom,
//! `textDecoration` as a side band (underline right — the JLREQ side-line
//! convention), and `textSpacingTrim` in the arrangement itself. Kinsoku
//! (`lineBreak`) shares the horizontal prohibition sets.

use crate::engine::overflow::{exceeds, fit_count};
use crate::style::ComputedStyle;
use crate::tree::{LayoutItem, TextBlock, TextLine};
use shojiku_core::TextOverflow;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};
use shojiku_layout_box::Insets;

use super::super::{Atom, Ctx};
use super::height::auto_block_height;
use super::vcol::{Cols, stack_shift, stack_width, vertical_decoration_specs, wrap_length};
use super::voverflow::{VColumn, VWrap, ellipsize_column, fit_columns_size, measure_columns};

impl Ctx<'_, '_> {
    /// Builds a vertical text block from a resolved style. `x`/`w` are the
    /// border box; `box_h` is the authored height and `limit_h` the
    /// border-box height the columns wrap against (`ResolvedBox::limit_h`:
    /// `box_h`, else the containing region height clamped to the
    /// min/max height, `None` when unlimited). `h_bounds` are the box's
    /// `minHeight`/`maxHeight`, which bound the reserved height when `box_h`
    /// is `None` (`auto_block_height`). Lines carry absolute x (column left)
    /// and block-relative y (column top); the caller translates and owns
    /// margins / the box index.
    #[allow(clippy::too_many_arguments)] // border box + authored height + wrap limit + padding + height bounds
    pub(in crate::engine) fn vertical_text_block(
        &mut self,
        content: &str,
        computed: &ComputedStyle,
        x: f64,
        w: f64,
        box_h: Option<f64>,
        limit_h: Option<f64>,
        padding: Insets,
        h_bounds: (Option<f64>, Option<f64>),
    ) -> Atom {
        let orient = computed.text_orientation;
        let resolved = self.resolved_chain(computed);
        let font_id = resolved.primary.face.id.clone();
        self.warn_missing_glyphs(content, &resolved.faces, &font_id);
        let mut size = self.sane_font_size(computed.font_size);
        let lh_mult = self.sane_line_height(computed.line_height);
        let mut col_width = size * lh_mult;
        let letter_spacing = self.sane_letter_spacing(computed.letter_spacing);
        let combine = computed.text_combine_upright.active();
        let v = VWrap {
            chain: &resolved.faces,
            orient,
            line_break: computed.line_break,
            letter_spacing,
            trim: computed.text_spacing_trim,
            hanging: computed.hanging_punctuation,
            combine,
        };

        // The column length (pt) the columns wrap against ([`wrap_length`]).
        let wrap_len = wrap_length(limit_h, padding);
        let mut cols = measure_columns(&v, content, size, wrap_len);

        // The vertical overflow axis is the WIDTH: columns step left from
        // the content box's right edge, and the policy runs when more
        // columns are needed than fit — the axis-swapped mirror of the
        // horizontal definite-height policies.
        let content_x = padding.content_x(x);
        let content_w = padding.content_w(w);
        let mut clip = false;
        let mut overflow_warned = false;
        if exceeds(stack_width(cols.len(), col_width), content_w) {
            match computed.text_overflow {
                // In a direct flow region the layouter paginates this
                // overflow at column boundaries instead, so the warning is
                // suppressed there — see `super::paginate`.
                TextOverflow::Visible => {
                    // Suppressed only when pagination can actually take
                    // over: a column width no page can hold even one of
                    // (a hostile-huge font) keeps the warning.
                    if !self.flow_text || exceeds(col_width, content_w) {
                        self.warn_columns_overflow(cols.len(), col_width, content_w);
                        overflow_warned = true;
                    }
                }
                // Keep every column; the block reserves exactly the
                // authored box and the renderers cut at its edge.
                TextOverflow::Clip => clip = true,
                TextOverflow::Shrink => {
                    size = fit_columns_size(&v, content, size, lh_mult, content_w, wrap_len);
                    col_width = size * lh_mult;
                    cols = measure_columns(&v, content, size, wrap_len);
                    if exceeds(stack_width(cols.len(), col_width), content_w) {
                        self.warn_columns_overflow(cols.len(), col_width, content_w);
                        overflow_warned = true;
                    }
                }
                TextOverflow::Ellipsis => {
                    // `col_width > 0` (both factors sanity-guarded) and
                    // `content_w` is finite, so the count is bounded.
                    let cap = fit_count(content_w, col_width);
                    if cap == 0 {
                        self.warn_columns_overflow(cols.len(), col_width, content_w);
                        overflow_warned = true;
                    }
                    cols.truncate(cap);
                    if let Some(last) = cols.last_mut() {
                        let clamped = ellipsize_column(
                            &resolved.faces,
                            &last.line.text(),
                            size,
                            orient,
                            v.opts(),
                            wrap_len,
                        );
                        // The clamped column re-enters as a plain non-hung
                        // column (the `…` is the tail now).
                        *last = measure_plain(&v, clamped, size);
                    }
                }
            }
        }

        let content_h = cols.iter().map(|c| c.align_extent).fold(0.0, f64::max);
        let block_h =
            box_h.unwrap_or_else(|| auto_block_height(padding.outer_h(content_h), h_bounds));
        let lines = place_columns(
            &cols,
            &Cols {
                content_x,
                content_w,
                col_width,
                align_len: padding.content_h(block_h),
                pad_top: padding.top(),
                align: computed.text_align,
                // The CSS-logical `verticalAlign` shift of the whole
                // column stack (top→right edge, middle→center,
                // bottom→left edge).
                shift: stack_shift(
                    computed.vertical_align,
                    content_w,
                    stack_width(cols.len(), col_width),
                ),
            },
        );

        let block = LayoutItem::Text(TextBlock {
            font_id,
            fallback_ids: resolved.fallback_ids,
            font_size: size,
            line_height: col_width,
            letter_spacing,
            color: self.color_or_black(computed.color.as_deref()),
            synthetic_bold: resolved.primary.synthetic_bold(computed.font_weight),
            // Synthetic italic (a horizontal skew) is meaningless once a run
            // is rotated / stacked; not applied in vertical.
            synthetic_italic: false,
            // A side band per column: underline on the RIGHT of the column
            // (the JLREQ side-line convention), line-through on the column axis.
            decorations: vertical_decoration_specs(
                resolved.primary.face,
                computed.text_decoration,
                size,
                col_width,
            ),
            opacity: self.sane_opacity(computed.opacity),
            baseline: None,
            link: None,
            text_spacing_trim: computed.text_spacing_trim,
            vertical: Some(orient),
            text_combine: combine,
            lines,
        });
        // The box + the split chrome (`super::chrome`). A vertical block
        // paginates on its WIDTH, so its fragments keep the whole box
        // height and have no vertical slack to carry.
        let items = self.assemble_block(
            block,
            computed,
            super::BlockGeom {
                x,
                w,
                h: block_h,
                clip,
            },
            (0.0, 0.0),
            overflow_warned,
        );
        Atom {
            height: block_h,
            items,
            boxes: Vec::new(),
            rb: None,
        }
    }

    /// Warns `vertical_text_overflow` for a vertical block needing more
    /// columns than its content width holds (the warning every vertical
    /// surface shares).
    ///
    /// A caller also tells `assemble_block` that it warned: the flow
    /// paginator then places the block whole instead of paginating its
    /// columns — see `paginate::vertical`. For a direct flow item it is
    /// pushed when not even one column fits, or when a plain block's
    /// `shrink` still overflows at its floor.
    pub(super) fn warn_columns_overflow(&mut self, columns: usize, col_width: f64, content_w: f64) {
        self.diags.push(
            Diagnostic::new(Code::VerticalTextOverflow)
                .arg("columns", columns as f64)
                .arg("needed", stack_width(columns, col_width))
                .arg("avail", content_w),
        );
    }
}

/// Re-measures one already-clamped column as a plain (non-hung) column.
fn measure_plain(v: &VWrap, text: String, size: f64) -> VColumn {
    let extent = super::vcol::column_extent(v.chain, &text, size, v.orient, v.opts());
    VColumn {
        line: crate::wrap::WrappedLine::plain(text),
        extent,
        align_extent: extent,
    }
}

/// Places each measured column into a [`TextLine`]: absolute left x
/// (columns step left from the right edge, shifted left as a stack by the
/// logical `verticalAlign`), block-relative top y (the `textAlign` map
/// along the column against the hung-exclusion basis), and `width` = the
/// column's INKED down-extent (hung char included; the cross-axis column
/// width rides `TextBlock::line_height`), so link annotations, decoration
/// bands, and overlays get the real occupied rect without re-measuring.
fn place_columns(cols: &[VColumn], g: &Cols) -> Vec<TextLine> {
    cols.iter()
        .enumerate()
        .map(|(i, c)| {
            let (x, y) = g.origin(i, c.align_extent);
            TextLine {
                text: c.line.text(),
                x,
                y,
                width: c.extent,
                runs: Vec::new(),
            }
        })
        .collect()
}
