//! Vertical column pagination: a flow vertical-writing block needing more columns
//! than its box width holds continues on the NEXT page (fragments of
//! whole columns, right-to-left reading order preserved) instead of
//! extending left past the box. A `clip` block hides its text inside a
//! `Clip` (no split shape, so the router never sends it here). A block the
//! builder warned `vertical_text_overflow` for
//! (`SplitChrome::overflow_warned`) is not split: the whole block is placed
//! on one page. The builder warns it when not even one column fits
//! (`visible`, `shrink` and `ellipsis`), and when a plain block's `shrink`
//! still overflows at its floor. A plain block whose `shrink` or `ellipsis`
//! made the columns fit has nothing to split. A `spans` block models neither
//! policy, so it paginates like `visible`.

use crate::boxes::PlacedBox;
use crate::fit::{exceeds, fit_count};
use crate::tree::{LayoutItem, TextBlock, TextLine};
use shojiku_layout_box::ResolvedBox;

use super::super::super::decoration::DecorationPaint;
use super::super::super::flex::h_auto_margin;
use super::super::super::flow::FlowLayouter;
use super::super::super::{Atom, Basis, Ctx};
use super::super::SplitChrome;
use super::super::metrics::vertical_metrics;
use super::super::vcol::{column_left, stack_width};
use super::{RubyCarry, take_lines};

impl<'a, 'b> Ctx<'a, 'b> {
    /// Places a vertical flow atom: paginated at column boundaries when
    /// its columns overflow the content width and the builder warned no
    /// `vertical_text_overflow` for it, else whole. That warning
    /// means not even one column fits, or a plain block's `shrink` still
    /// overflows at its floor. `parts` are the atom's resolved box, its
    /// split chrome and a copy of its text block, which the router already
    /// took apart; the content box is re-derived from the resolved box +
    /// region exactly as the builder derived it, so the two cannot disagree.
    pub(super) fn place_flow_vertical(
        &mut self,
        atom: Atom,
        parts: (ResolvedBox, SplitChrome, TextBlock),
        ruby: RubyCarry,
        region: &Basis,
        layouter: &mut FlowLayouter,
    ) {
        let (rb, chrome, block) = parts;
        let content_x = rb.content_x();
        let content_w = rb.content_w(rb.w_or_fill(region, 1.0));
        let needed = stack_width(block.lines.len(), block.line_height);
        if !exceeds(needed, content_w) || chrome.overflow_warned {
            layouter.place(h_auto_margin(atom, region), &mut self.diags);
            return;
        }
        // Each fragment gets the metrics of its own columns.
        let placement = atom
            .boxes
            .into_iter()
            .next()
            .map(|p| PlacedBox { text: None, ..p });
        self.place_column_fragments(
            VerticalFragments {
                paint: chrome.paint,
                block,
                placement,
                height: atom.height,
                content: (content_x, content_w),
                ruby,
            },
            rb,
            region,
            layouter,
        );
    }

    /// Splits the block's columns into per-page fragments of `cap` whole
    /// columns, each re-laid from its own page's right edge; every
    /// fragment after the first starts a fresh page (columns READ across
    /// pages — stacking two fragments on one page would break the
    /// right-to-left order). Stops at the page cap (`break_page` warned
    /// `page_overflow`).
    fn place_column_fragments(
        &mut self,
        mut f: VerticalFragments,
        rb: ResolvedBox,
        region: &Basis,
        layouter: &mut FlowLayouter,
    ) {
        let col_w = f.block.line_height;
        let (content_x, content_w) = f.content;
        // `line_height` is sanity-clamped positive and `content_w` finite,
        // so the cap is well-defined; at least one column per page keeps
        // the loop advancing on any hostile ratio.
        let cap = fit_count(content_w, col_w).max(1);
        let all_lines = take_lines(&mut f.block);
        for (k, chunk) in all_lines.chunks(cap).enumerate() {
            if k > 0 && !layouter.break_page(&mut self.diags) {
                return; // page cap hit; `page_overflow` already emitted
            }
            let lines: Vec<TextLine> = chunk
                .iter()
                .enumerate()
                .map(|(j, line)| TextLine {
                    text: line.text.clone(),
                    // The left edge of column `j` of the fragment,
                    // computed by `column_left`, the function `vblock.rs`
                    // and `vrich.rs` use for the columns of an unsplit
                    // block.
                    x: column_left(content_x, content_w, col_w, j),
                    y: line.y,
                    width: line.width,
                    // Rich runs ride the fragment (their x/width are
                    // column-relative down-offsets; only the column moved).
                    runs: line.runs.clone(),
                })
                .collect();
            let fblock = TextBlock {
                lines,
                ..f.block.clone()
            };
            let mut items = Vec::with_capacity(2);
            // This fragment's ruby readings, shifted with their columns
            // (only x moves on a column split).
            let lo = k * cap;
            let ruby_items = f.ruby.for_lines(lo, lo + chunk.len(), |j| {
                let new_x = column_left(content_x, content_w, col_w, j - lo);
                (new_x - all_lines[j].x, 0.0)
            });
            if let Some(paint) = &f.paint {
                // Redrawn whole per fragment (box-decoration-break: clone).
                // Every column fragment keeps the box's full height, so the
                // geometry is the block's own — unlike the horizontal
                // split, which redraws at each fragment's height.
                paint.emit(&mut items, rb.margin[0], rb.border_h(f.height));
            }
            // Each fragment carries its own placement with per-column
            // metrics rebuilt for ITS columns (pure over the block fields).
            let boxes: Vec<PlacedBox> = f
                .placement
                .iter()
                .map(|p| {
                    let mut frag = p.clone();
                    frag.text = Some(vertical_metrics(&fblock));
                    frag
                })
                .collect();
            items.push(LayoutItem::Text(fblock));
            items.extend(ruby_items);
            let fragment = Atom {
                height: f.height,
                items,
                boxes,
                rb: Some(rb),
            };
            layouter.place(h_auto_margin(fragment, region), &mut self.diags);
        }
    }
}

/// One vertical block's split parts, bundled so the fragment loop's
/// signature stays flat.
struct VerticalFragments {
    /// The block's decoration as replayable paint — redrawn whole per
    /// fragment (`box-decoration-break: clone`), so per-side borders and
    /// `double` strokes survive a column split.
    paint: Option<DecorationPaint>,
    block: TextBlock,
    placement: Option<PlacedBox>,
    height: f64,
    /// Content-box `(x, w)` in atom coordinates — the same basis the
    /// builder stepped columns from.
    content: (f64, f64),
    /// The block's ruby readings + their owning columns, re-anchored per
    /// fragment.
    ruby: RubyCarry,
}
