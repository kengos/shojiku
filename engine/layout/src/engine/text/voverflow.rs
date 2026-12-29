//! Vertical `textOverflow` policy math: column measurement (wrap + shaped
//! extents + the hung-char alignment basis), the `shrink` fit test (the
//! bisection that probes the fit test is `largest_fitting_size` in
//! [`super::overflow`]), and the `ellipsis` end-column clamp. The
//! overflow axis of a vertical block is its WIDTH (columns stack
//! right-to-left), so these mirror [`super::overflow`] with the axes
//! swapped; the caller ([`super::vblock`]) owns diagnostics and the final
//! block assembly.

use crate::fit::exceeds;
use crate::font::vertical::char_down;
use crate::font::{FontFace, RunOptions};
use crate::wrap::{RichSpan, WrappedLine, estimated_line_count, hung_length, wrap_vertical};
use shojiku_core::{HangingPunctuation, LineBreak, TextOrientation, TextSpacingTrim};

// `MIN_SHRINK_FONT_PT` is read only by the unit tests of `voverflow.rs`
// (`voverflow/tests.rs`, through `use super::*`).
#[cfg(test)]
use super::overflow::MIN_SHRINK_FONT_PT;
use super::overflow::largest_fitting_size;
use super::vcol::{align_extent, column_extent, trim_to};

/// Everything vertical wrap + measurement shares across policy probes:
/// the face chain and the style knobs that shape a column.
pub(super) struct VWrap<'a> {
    pub chain: &'a [&'a FontFace],
    pub orient: TextOrientation,
    pub line_break: LineBreak,
    pub letter_spacing: f64,
    pub trim: TextSpacingTrim,
    pub hanging: HangingPunctuation,
    /// tate-chu-yoko: the active combining mode, if on.
    pub combine: Option<shojiku_core::TextCombine>,
}

impl VWrap<'_> {
    /// The shaping options every extent measurement uses: a column is a
    /// line, so the `trim_start` column-head trim always applies.
    pub(super) fn opts(&self) -> RunOptions {
        RunOptions {
            letter_spacing: self.letter_spacing,
            trim: self.trim,
            line_start: true,
            combine: self.combine,
        }
    }

    /// Wraps `content` into vertical columns at font size `size`, each
    /// column at most `max_down` pt long, with the line-break,
    /// letter-spacing, text-orientation, hanging-punctuation and
    /// tate-chu-yoko settings `self` carries.
    fn wrap(&self, content: &str, size: f64, max_down: f64) -> Vec<WrappedLine> {
        wrap_vertical(
            self.chain,
            content,
            size,
            max_down,
            self.line_break,
            self.letter_spacing,
            self.orient,
            self.hanging,
            self.combine,
            self.trim,
        )
    }

    /// How many columns the per-character estimate breaks `content` into:
    /// [`Self::wrap`] gives as many or fewer.
    fn estimated_columns(&self, content: &str, size: f64, max_down: f64) -> usize {
        let span = RichSpan {
            text: content,
            faces: self.chain,
            size,
            letter_spacing: self.letter_spacing,
            orient: Some(self.orient),
            combine: self.combine,
            trim: self.trim,
        };
        estimated_line_count(&[span], max_down, self.line_break, self.hanging)
    }
}

/// One measured column: the wrapped text plus its inked down-extent and
/// the alignment basis (a hung trailing comma sits past the column end —
/// in the margin — so it is excluded from alignment but kept in the inked
/// extent, mirroring the horizontal `TextLine.width` rule). Travels as one
/// unit so the vectors can never desynchronize.
pub(super) struct VColumn {
    pub line: WrappedLine,
    /// Inked down-extent (hung char included) — the tree's `width`.
    pub extent: f64,
    /// Alignment/height basis (hung char excluded).
    pub align_extent: f64,
}

/// Wraps `content` into columns at `size` and measures each: the shaped
/// extent (measure == draw) plus the hung-exclusion alignment basis (less
/// the [`hung_length`], as on the horizontal plain path).
pub(super) fn measure_columns(v: &VWrap, content: &str, size: f64, max_down: f64) -> Vec<VColumn> {
    v.wrap(content, size, max_down)
        .into_iter()
        .map(|line| {
            let text = line.text();
            let measure = |run: &str| column_extent(v.chain, run, size, v.orient, v.opts());
            let extent = measure(&text);
            let hung = if line.hung {
                hung_length(&text, v.combine, &measure)
            } else {
                0.0
            };
            VColumn {
                line,
                extent,
                align_extent: align_extent(extent, hung),
            }
        })
        .collect()
}

/// Finds the largest font size in `[MIN_SHRINK_FONT_PT, base_size]` whose
/// column count fits `content_w` (the column width scales as
/// `size * lh_mult`). Returns the floor even if it still overflows — the
/// caller detects that by re-measuring and warns. Each probe is one
/// wrap pass by the per-character estimate;
/// [`largest_fitting_size`], the bisection the horizontal fit
/// (`fit_font_size`) also calls, bounds the number of probes.
pub(super) fn fit_columns_size(
    v: &VWrap,
    content: &str,
    base_size: f64,
    lh_mult: f64,
    content_w: f64,
    max_down: f64,
) -> f64 {
    let fits = |size: f64| {
        let columns = v.estimated_columns(content, size, max_down);
        !exceeds(columns as f64 * size * lh_mult, content_w)
    };
    largest_fitting_size(base_size, &fits)
}

/// Ends the last kept column of an `ellipsis` clamp with `…`: appended
/// as-is when the column has room below (`extent + …` fits `max_down`),
/// else the column is trimmed line-end kinsoku-aware to make room ([`trim_to`] —
/// unconditional, since truncation cut content even when this column
/// itself fits). An unconstrained basis (∞ — the auto-height ancestor
/// case) always has room.
pub(super) fn ellipsize_column(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    orient: TextOrientation,
    opts: RunOptions,
    max_down: f64,
) -> String {
    let extent = column_extent(chain, text, size, orient, opts);
    let ellipsis = char_down(chain, '…', size, orient, opts.letter_spacing);
    if !exceeds(extent + ellipsis, max_down) {
        let mut kept = text.to_string();
        kept.push('…');
        return kept;
    }
    trim_to(chain, text, size, orient, opts, max_down)
}

#[cfg(test)]
mod tests;
