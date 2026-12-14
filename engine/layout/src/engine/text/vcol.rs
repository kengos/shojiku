//! Shared vertical-writing column geometry: per-column down-extent measurement,
//! along-column `textAlign`, the logical `verticalAlign` column-stack
//! shift, column-left stepping, and the down-extent `…` clamp. One home so
//! the plain block ([`super::vblock`]), rich spans ([`super::vrich`]), and
//! the vertical `list` never disagree on where a column sits.

use std::ops::Range;

use crate::engine::overflow::exceeds;
use crate::font::vertical::{centered_on_axis, char_down, column_axis, combined_advance, em_right};
use crate::font::{FontFace, RunOptions, vertical_extent};
use crate::tree::DecorationSpec;
use crate::wrap::no_line_end;
use shojiku_core::{TextAlign, TextCombine, TextDecoration, TextOrientation, VerticalAlign};
use shojiku_layout_box::Insets;

/// Total down-extent of a run of text in pt: the sum of the SHAPED cell
/// advances (letter spacing and half-width punctuation trimming included) — the same
/// arrangement the renderers draw (`arrange_vertical`), so measure and
/// draw cannot drift. The wrapper's per-char estimate only picks break
/// points; every extent that positions or clamps a column routes through
/// here.
pub(in crate::engine) fn column_extent(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    orient: TextOrientation,
    opts: RunOptions,
) -> f64 {
    vertical_extent(chain, text, size, orient, opts)
}

/// The width (pt) of `columns` vertical columns stacked side by side,
/// each `col_width` pt wide.
pub(in crate::engine) fn stack_width(columns: usize, col_width: f64) -> f64 {
    columns as f64 * col_width
}

/// The column length (pt) `textAlign` aligns, given the column's inked
/// `extent` and the advance `hung_adv` of its hung character: the extent
/// without the hung character, clamped to at least 0.
pub(in crate::engine) fn align_extent(extent: f64, hung_adv: f64) -> f64 {
    (extent - hung_adv).max(0.0)
}

/// The along-column offset (pt) for `textAlign` within a column whose
/// inline basis is `max_down`: `left` → top (0), `center` → middle,
/// `right` → bottom. Slack is clamped ≥ 0, so a column longer than its
/// basis sits at the top rather than shifting up out of the box.
pub(in crate::engine) fn along_offset(align: TextAlign, max_down: f64, extent: f64) -> f64 {
    match align {
        TextAlign::Left => 0.0,
        TextAlign::Center => ((max_down - extent) / 2.0).max(0.0),
        TextAlign::Right => (max_down - extent).max(0.0),
    }
}

/// The left x (pt) of column `i` (0-based): columns step LEFT from the
/// content box's right edge one `col_width` at a time (vertical-writing right-to-left).
pub(in crate::engine) fn column_left(
    content_x: f64,
    content_w: f64,
    col_width: f64,
    i: usize,
) -> f64 {
    content_x + content_w - (i as f64 + 1.0) * col_width
}

/// The inline extent (pt) columns wrap against: the content height of a
/// definite box (`box_h` minus the vertical padding), else the region
/// height `avail_h` minus the vertical padding. With no usable basis (the
/// padding is at least as tall as `box_h`, or, when `box_h` is `None`, at
/// least as tall as `avail_h`, which an auto-height container ancestor
/// sets to 0) the column length is unconstrained (`INFINITY`): one column
/// per paragraph, the CSS auto behavior, instead of one character per
/// column against a zero height.
pub(in crate::engine) fn column_basis(box_h: Option<f64>, avail_h: f64, padding: Insets) -> f64 {
    let basis = padding.content_h(box_h.unwrap_or(avail_h));
    if basis <= 0.0 { f64::INFINITY } else { basis }
}

/// The basis `textAlign` distributes slack against inside a column:
/// `max_down` when finite, else the tallest column's extent `content_h`.
/// Alignment distributes real slack only: an unconstrained basis
/// (`INFINITY`) has none, so columns sit at the top.
pub(in crate::engine) fn align_basis(max_down: f64, content_h: f64) -> f64 {
    if max_down.is_finite() {
        max_down
    } else {
        content_h
    }
}

/// Column-placement geometry shared by the plain ([`super::vblock`]) and
/// rich ([`super::vrich`]) vertical builders.
pub(in crate::engine) struct Cols {
    /// The content box's left edge.
    pub(in crate::engine) content_x: f64,
    /// The content box's width.
    pub(in crate::engine) content_w: f64,
    /// The width of one column (the line height).
    pub(in crate::engine) col_width: f64,
    /// The along-column basis `textAlign` distributes against
    /// ([`align_basis`]).
    pub(in crate::engine) max_down: f64,
    /// The top padding.
    pub(in crate::engine) pad_top: f64,
    /// The along-column `textAlign`.
    pub(in crate::engine) align: TextAlign,
    /// The leftward shift of the whole column stack ([`stack_shift`]).
    pub(in crate::engine) shift: f64,
}

impl Cols {
    /// The top-left `(x, y)` of column `i`: its left x (stepped from the
    /// right edge, shifted left as a stack by the logical `verticalAlign`)
    /// and its block-relative top y (the `textAlign` offset of a column
    /// whose hung-exclusion extent is `align_extent`).
    pub(in crate::engine) fn origin(&self, i: usize, align_extent: f64) -> (f64, f64) {
        (
            column_left(self.content_x, self.content_w, self.col_width, i) - self.shift,
            self.pad_top + along_offset(self.align, self.max_down, align_extent),
        )
    }
}

/// The leftward shift (pt) `verticalAlign` applies to the whole column
/// stack — the CSS-logical mapping for `vertical_rl` (the block axis runs
/// right-to-left): `top` → the right edge (0, the default), `middle` →
/// centered, `bottom` → the left edge. Slack is clamped ≥ 0, so an
/// overflowing stack stays anchored at the right edge.
pub(in crate::engine) fn stack_shift(valign: VerticalAlign, content_w: f64, cols_w: f64) -> f64 {
    let slack = (content_w - cols_w).max(0.0);
    match valign {
        VerticalAlign::Top => 0.0,
        VerticalAlign::Middle => slack / 2.0,
        VerticalAlign::Bottom => slack,
    }
}

/// Resolves a `textDecoration` into a SIDE band for a vertical column, in
/// the tree's vertical [`DecorationSpec`] reading (`offset` = from the
/// column left, [`crate::tree::TextLine::x`], to the band's left edge; the
/// band runs the column's inked down-extent). Underline sits just right of
/// the em cell — the JLREQ side-line (side line) convention for vertical-writing; CSS
/// leaves `text-underline-position: auto` UA-defined in vertical modes —
/// and line-through rides the column axis. Thickness comes from the same
/// font tables as the horizontal spec. Shared by the plain block, rich
/// runs, and the vertical list.
pub(in crate::engine) fn vertical_decoration_specs(
    face: &FontFace,
    kind: TextDecoration,
    size: f64,
    col_w: f64,
) -> Vec<DecorationSpec> {
    let mut specs = Vec::new();
    if kind.underline() {
        let (_, thickness) = face.underline_metrics(size);
        specs.push(DecorationSpec {
            offset: em_right(column_axis(col_w), size),
            thickness,
        });
    }
    if kind.line_through() {
        let (_, thickness) = face.strikeout_metrics(size);
        specs.push(DecorationSpec {
            offset: centered_on_axis(col_w, thickness),
            thickness,
        });
    }
    specs
}

/// Clamps one column to `max_down` pt: keeps the longest char prefix whose
/// down-extent plus a `…` fits, drops trailing line-end kinsoku characters
/// (opening brackets) so a clamp never ends `「…`, and appends `…`.
/// Cumulative per-char advances make it O(n) in the text length (no
/// re-measure per trimmed char). Returns the text unchanged when it fits.
/// Shared by the vertical `list` (per-entry clamp) and the vertical text
/// block's `textOverflow: ellipsis`.
pub(in crate::engine) fn clamp_column_down(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    orient: TextOrientation,
    opts: RunOptions,
    max_down: f64,
) -> String {
    if !exceeds(column_extent(chain, text, size, orient, opts), max_down) {
        return text.to_string();
    }
    trim_to(chain, text, size, orient, opts, max_down)
}

/// The unconditional tail of the clamp: keeps the longest UNIT prefix
/// whose down-extent plus a `…` fits `max_down` and ALWAYS appends the
/// `…` — the `textOverflow: ellipsis` end-column also routes here when
/// truncation cut content even though the last kept column itself fits.
/// A unit is one char, or one tate-chu-yoko combined group ([`trim_units`]) —
/// a combined cell is kept whole or dropped whole, never split.
pub(in crate::engine) fn trim_to(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    orient: TextOrientation,
    opts: RunOptions,
    max_down: f64,
) -> String {
    let ellipsis = char_down(chain, '…', size, orient, opts.letter_spacing);
    let mut acc = 0.0;
    let mut kept = String::new();
    for (range, grouped) in trim_units(text, opts.combine) {
        let slice = &text[range];
        let uw = if grouped {
            // A combined group occupies exactly one cell (the combined
            // arrangement's full-cell advance).
            combined_advance(size, opts.letter_spacing)
        } else {
            slice
                .chars()
                .map(|c| char_down(chain, c, size, orient, opts.letter_spacing))
                .sum()
        };
        if exceeds(acc + uw + ellipsis, max_down) {
            break;
        }
        acc += uw;
        kept.push_str(slice);
    }
    while kept.chars().next_back().is_some_and(no_line_end) {
        let last = kept.chars().next_back().map_or(0, char::len_utf8);
        kept.truncate(kept.len() - last);
    }
    kept.push('…');
    kept
}

/// Splits a column's text into clamp units mirroring the combined
/// arrangement's grouping: under `all` the WHOLE text is one group;
/// under `digits N` each 2..=N ASCII digit run is a group (longer runs
/// stay per char, like the arrangement) and everything else is per-char
/// units. Pure over the text bytes.
fn trim_units(text: &str, combine: Option<TextCombine>) -> Vec<(Range<usize>, bool)> {
    let per_char = |range: Range<usize>, out: &mut Vec<(Range<usize>, bool)>| {
        let base = range.start;
        for (i, c) in text[range].char_indices() {
            out.push((base + i..base + i + c.len_utf8(), false));
        }
    };
    let mut out = Vec::new();
    let n = match combine {
        None => {
            per_char(0..text.len(), &mut out);
            return out;
        }
        Some(TextCombine::All) => {
            if !text.is_empty() {
                out.push((0..text.len(), true));
            }
            return out;
        }
        Some(TextCombine::Digits(n)) => n,
    };
    let bytes = text.as_bytes();
    let (mut rest, mut i) = (0usize, 0usize);
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let mut end = i + 1;
            while end < bytes.len() && bytes[end].is_ascii_digit() {
                end += 1;
            }
            // ASCII digits are one byte each, so byte length == run length.
            if (2..=n as usize).contains(&(end - i)) {
                per_char(rest..i, &mut out);
                out.push((i..end, true));
                rest = end;
            }
            i = end;
        } else {
            i += 1;
        }
    }
    per_char(rest..text.len(), &mut out);
    out
}

#[cfg(test)]
mod tests;
