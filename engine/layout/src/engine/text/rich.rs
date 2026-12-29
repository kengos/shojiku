//! Rich text blocks: resolving `spans` into styled runs on a
//! uniform line grid — one shared baseline and line height per block, so
//! mixed sizes sit on a baseline grid and long-text pagination keeps its
//! uniform-line capacity math. Produces the same atom shape as
//! [`super::block`], so flow/absolute placement, decoration, and
//! pagination need no changes. Span/style/font resolution lives in
//! [`resolve`], line positioning in [`lines`]. The intrinsic walk reads
//! the max-content width of the same resolved spans from here.

mod lines;
mod resolve;

use crate::fit::exceeds;
use crate::style::ComputedStyle;
use crate::tree::{DecorationSpec, LayoutItem, TextBlock, TextLine};
use crate::wrap::{RichSpan, max_content_length, wrap_spans};
use shojiku_core::{TextDecoration, TextItem, TextOverflow, TextSpacingTrim};
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};
use shojiku_layout_box::Insets;

use super::super::{Atom, Basis, Ctx, placed_box, with_vertical_margin};
use super::height::{BoxHeight, fit_vertically};

/// One span resolved for layout: content, style values (sanity-clamped),
/// and the font chain it measures/draws with. Shared with the vertical
/// rich builder ([`super::vrich`]), so the fields carry `text`-module
/// visibility rather than staying private to this module.
pub(in crate::engine::text) struct SpanRun<'a> {
    pub(in crate::engine::text) content: String,
    pub(in crate::engine::text) chain: crate::font::ResolvedChain<'a>,
    pub(in crate::engine::text) font_id: String,
    pub(in crate::engine::text) size: f64,
    pub(in crate::engine::text) letter_spacing: f64,
    pub(in crate::engine::text) color: (f32, f32, f32),
    pub(in crate::engine::text) synthetic_bold: bool,
    pub(in crate::engine::text) synthetic_italic: bool,
    pub(in crate::engine::text) decoration_kind: TextDecoration,
    /// Filled once the block baseline is known (see `resolve::span_grid`).
    pub(in crate::engine::text) decorations: Vec<DecorationSpec>,
    /// Resolved hyperlink for this span's runs: the span's own
    /// `link`, else the block's (see `resolve::resolve_spans`).
    pub(in crate::engine::text) link: Option<String>,
    /// tate-chu-yoko for this span (`digits N` / `all`), from the span cascade —
    /// consumed by the vertical wrap/arrangement; horizontal paths ignore
    /// it.
    pub(in crate::engine::text) combine: Option<shojiku_core::TextCombine>,
}

/// The block-wide uniform grid: the largest clamped span size drives one
/// line height, and the deepest span ascent one shared baseline. `baseline`
/// is unused by the vertical builder (a column has none), which still shares
/// `block_chain`/`block_size`/`line_height` (the column width).
pub(in crate::engine::text) struct Grid<'a> {
    pub(in crate::engine::text) block_chain: crate::font::ResolvedChain<'a>,
    pub(in crate::engine::text) block_size: f64,
    pub(in crate::engine::text) line_height: f64,
    pub(in crate::engine::text) baseline: f64,
}

/// Resolved horizontal spans in the shape the wrapper takes, shaped with the
/// block's `trim`.
fn wrap_input<'s>(spans: &'s [SpanRun<'_>], trim: TextSpacingTrim) -> Vec<RichSpan<'s>> {
    spans
        .iter()
        .map(|s| RichSpan {
            text: &s.content,
            faces: &s.chain.faces,
            size: s.size,
            letter_spacing: s.letter_spacing,
            orient: None,
            combine: None,
            trim,
        })
        .collect()
}

impl<'a, 'b> Ctx<'a, 'b> {
    /// The width a horizontal `spans` text needs to draw each paragraph on
    /// one line, without its padding. The spans are resolved as the block
    /// resolves them; the block's link does not change a width.
    pub(in crate::engine) fn rich_max_content(
        &mut self,
        text: &TextItem,
        computed: &ComputedStyle,
    ) -> f64 {
        let spans = self.resolve_spans(text, computed, None);
        max_content_length(&wrap_input(&spans, computed.text_spacing_trim))
    }

    /// Builds a rich text item's atom — the spans counterpart of
    /// `text_atom`, same border-box/margin/id handling.
    pub(super) fn rich_text_atom(&mut self, text: &TextItem, basis: &Basis) -> Atom {
        let b = text.box_.clone().unwrap_or_default();
        let rb = self.resolve_box(&b, basis);
        let w = rb.w_or_fill(basis, 1.0);
        let computed = self.resolve_style(&text.style_names, &text.style);
        let padding = Insets(rb.padding);
        let mut atom = self.rich_block(
            text,
            &computed,
            rb.x,
            w,
            BoxHeight::authored(rb.h),
            padding,
            rb.h_bounds(),
        );
        let mut pb = placed_box(self.diags.path(), text.id.as_deref(), &rb, w, atom.height);
        pb.text = self.text_metrics(&atom.items, &computed);
        pb.linked = crate::engine::link::linked(&atom.items);
        atom.boxes.push(pb);
        let (top, bottom) = (rb.margin[0], rb.margin[2]);
        atom.rb = Some(rb);
        with_vertical_margin(atom, top, bottom)
    }

    /// Builds the wrapped, aligned rich block. Overflow policies: v1
    /// honors `visible` and `clip`; `shrink`/`ellipsis` warn and behave
    /// like `visible`.
    #[allow(clippy::too_many_arguments)] // border box + padding + min/max height bounds, like text_block
    fn rich_block(
        &mut self,
        text: &TextItem,
        computed: &ComputedStyle,
        x: f64,
        w: f64,
        box_h: BoxHeight,
        padding: Insets,
        h_bounds: (Option<f64>, Option<f64>),
    ) -> Atom {
        // The block-level link resolves once (one warning, not per span)
        // and reaches every span without its own `link`.
        let block_link = self.resolve_link(text.link.as_ref(), &text.bindings);
        let mut spans = self.resolve_spans(text, computed, block_link.as_deref());
        self.warn_span_glyphs(&spans);
        let grid = self.span_grid(&mut spans, computed);

        let content_x = padding.content_x(x);
        let content_w = padding.content_w(w);
        let rich = wrap_input(&spans, computed.text_spacing_trim);
        let wrapped = wrap_spans(&rich, content_w, computed.line_break);
        let content_h = wrapped.len() as f64 * grid.line_height;

        let avail = box_h.definite().map(|h| padding.content_h(h));
        let mut clip = false;
        if let Some(avail) = avail
            && exceeds(content_h, avail)
        {
            match computed.text_overflow {
                TextOverflow::Visible => {}
                // `clip` semantics, like the plain block: reserve
                // exactly the authored height and clip at its edge.
                TextOverflow::Clip => clip = true,
                TextOverflow::Shrink | TextOverflow::Ellipsis => {
                    self.diags
                        .push(Diagnostic::new(Code::SpanOverflowUnsupported));
                }
            }
        }
        let fit = fit_vertically(
            box_h,
            clip,
            content_h,
            padding,
            h_bounds,
            computed.vertical_align,
        );
        let (block_h, offset) = (fit.block_h, fit.offset);
        self.warn_block_overflow(avail, content_h, clip);
        let positioned: Vec<TextLine> = wrapped
            .into_iter()
            .enumerate()
            .map(|(i, pieces)| {
                let y = offset + i as f64 * grid.line_height;
                lines::rich_line(&spans, pieces, computed, content_x, content_w, y)
            })
            .collect();

        let block = LayoutItem::Text(TextBlock {
            font_id: grid.block_chain.primary.face.id.clone(),
            fallback_ids: grid.block_chain.fallback_ids.clone(),
            font_size: grid.block_size,
            line_height: grid.line_height,
            letter_spacing: self.sane_letter_spacing(computed.letter_spacing),
            color: self.color_or_black(computed.color.as_deref()),
            synthetic_bold: grid
                .block_chain
                .primary
                .synthetic_bold(computed.font_weight),
            synthetic_italic: grid
                .block_chain
                .primary
                .synthetic_italic(computed.font_style),
            // Rich decoration is per run; the block-level field would
            // only reach empty lines' implicit runs (which draw nothing).
            decorations: Vec::new(),
            opacity: self.sane_opacity(computed.opacity),
            baseline: Some(grid.baseline),
            // Rich links are per run (span override or block fallback);
            // the block-level field stays unset, like decoration.
            link: None,
            // Trimming is block-level; each run re-shapes with it (interior
            // pairs within a run, and the line-head trim on each line's
            // first run — cross-run pairs are a v1 gap).
            text_spacing_trim: computed.text_spacing_trim,
            // Rich spans are horizontal only in v1 (vertical is plain text).
            vertical: None,
            text_combine: None,
            lines: positioned,
        });
        // The box + the split chrome, exactly as the plain builder does it
        // (`super::chrome` is the one home for both).
        let items = self.assemble_block(
            block,
            computed,
            super::BlockGeom {
                x,
                w,
                h: block_h,
                clip,
            },
            fit.slack,
            false,
        );
        Atom {
            height: block_h,
            items,
            boxes: Vec::new(),
            rb: None,
        }
    }
}
