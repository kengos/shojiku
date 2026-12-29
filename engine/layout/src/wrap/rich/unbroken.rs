//! The one rule that overrides the greedy fill: a paragraph whose DRAWN
//! length fits the line is not broken.
//!
//! The fill breaks on per-character estimates. Ligatures, kerning,
//! `textSpacingTrim` and the vertical glyph forms draw a line shorter than
//! the sum of them, and the engine sizes boxes from that shorter length
//! (an `auto` grid column, a row child with no width, a vertical block or
//! table row with no height). Without this rule such a box would break the
//! text it was sized for.

use shojiku_core::HangingPunctuation;

use super::super::hang::{hung_length, line_end_hangs};
use super::fill::placed;
use super::width::{drawn_length, run_length};
use super::{RichSpan, Styled, text_of};
use crate::fit::exceeds;

/// `paragraph` as one line when that line fits `max_width` as drawn, else
/// `None`. The comma or full stop that `force_end` hangs past the edge is
/// not counted; one that `allow_end` could hang is, because it hangs only
/// from a line that has no room for it.
///
/// Shapes the whole paragraph once, so call it only for a paragraph the
/// fill broke.
pub(super) fn unbroken(
    spans: &[RichSpan],
    paragraph: &[Styled],
    max_width: f64,
    hanging: HangingPunctuation,
) -> Option<Vec<Styled>> {
    let line = placed(spans, paragraph);
    let hung = if line_end_hangs(line, hanging) {
        hung_end(spans, line)
    } else {
        0.0
    };
    (!exceeds(drawn_length(spans, line) - hung, max_width)).then(|| line.to_vec())
}

/// The [`hung_length`] of the punctuation at the end of `line`, measured as
/// the block builders measure it.
fn hung_end(spans: &[RichSpan], line: &[Styled]) -> f64 {
    line.chunk_by(|a, b| a.1 == b.1)
        .next_back()
        .map_or(0.0, |run| {
            let span = &spans[run[0].1];
            hung_length(&text_of(run), span.combine, &|t| run_length(span, t, false))
        })
}
