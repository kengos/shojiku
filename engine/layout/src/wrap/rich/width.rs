//! Lengths along the wrapping axis — the measurement half of the
//! styled-char engine, tate-chu-yoko-aware: the per-char and per-token
//! estimates the greedy fill adds up, and the length a line is drawn
//! at. Split from [`super`] (the tokenize/assemble half) for the line
//! budget.

use shojiku_core::TextCombine;

use crate::font::vertical::{char_down, combined_advance};
use crate::font::{RunOptions, char_width, run_width, vertical_extent};

use super::{RichSpan, Styled, styled, text_of};

/// Whether this span's WHOLE content combines into one cell
/// (`textCombineUpright: all`). Such a span's chars travel as one atomic
/// token that measures one cell and never hard-breaks — splitting could
/// not help (any slice still draws as one cell), and keeping it whole
/// keeps measure == draw.
pub(super) fn is_all(spans: &[RichSpan], si: usize) -> bool {
    spans[si].combine == Some(TextCombine::All)
}

/// Advance of one styled char along the wrapping axis: its horizontal
/// advance (matches `run_width` char by char) for horizontal text, or its
/// vertical down-advance for a vertical span — measured over its own span's
/// chain, size, and letter spacing.
pub(super) fn width_of(spans: &[RichSpan], (c, si): Styled) -> f64 {
    let s = &spans[si];
    match s.orient {
        None => char_width(s.faces, c, s.size, s.letter_spacing),
        Some(o) => char_down(s.faces, c, s.size, o, s.letter_spacing),
    }
}

/// Extent of one whole token, tate-chu-yoko-aware: under `digits N`, a same-span
/// run of 2..=N consecutive ASCII digits measures as ONE cell
/// (`size + letter_spacing`), matching the combined arrangement — longer
/// runs, single digits, and everything else measure per char. Under
/// `all`, a same-span run measures as one cell regardless of content
/// (the tokenizer already made such runs their own tokens). The
/// digit-run hard-break arm stays per char — a group the greedy fill had
/// to split is no longer a group in the per-column arrangement either,
/// so measure and draw agree column by column.
pub(super) fn token_width(spans: &[RichSpan], piece: &[Styled]) -> f64 {
    let mut total = 0.0;
    let mut i = 0;
    while i < piece.len() {
        let (c, si) = piece[i];
        if is_all(spans, si) {
            let run = piece[i..].iter().take_while(|&&(_, rsi)| rsi == si).count();
            total += combined_advance(spans[si].size, spans[si].letter_spacing);
            i += run;
            continue;
        }
        let n = match spans[si].combine {
            Some(TextCombine::Digits(n)) if c.is_ascii_digit() => Some(n),
            _ => None,
        };
        if let Some(n) = n {
            let run = piece[i..]
                .iter()
                .take_while(|&&(rc, rsi)| rsi == si && rc.is_ascii_digit())
                .count();
            if (2..=n as usize).contains(&run) {
                total += combined_advance(spans[si].size, spans[si].letter_spacing);
            } else {
                // The whole run stays per char — consuming it in one step
                // keeps a suffix of an over-long run from re-combining.
                total += piece[i..i + run]
                    .iter()
                    .map(|&pc| width_of(spans, pc))
                    .sum::<f64>();
            }
            i += run;
            continue;
        }
        total += width_of(spans, piece[i]);
        i += 1;
    }
    total
}

/// The length `text`, a run of the span `s`, is drawn at: shaped with the
/// options the block builders shape it with.
pub(super) fn run_length(s: &RichSpan, text: &str, line_start: bool) -> f64 {
    let opts = RunOptions {
        letter_spacing: s.letter_spacing,
        trim: s.trim,
        line_start,
        combine: s.combine,
    };
    match s.orient {
        None => run_width(s.faces, text, s.size, opts),
        Some(o) => vertical_extent(s.faces, text, s.size, o, opts),
    }
}

/// The length `line` is drawn at: one run for each span on it, the first a
/// line start. Equal to the `TextLine::width` the builders give the line.
pub(super) fn drawn_length(spans: &[RichSpan], line: &[Styled]) -> f64 {
    line.chunk_by(|a, b| a.1 == b.1)
        .enumerate()
        .map(|(i, run)| run_length(&spans[run[0].1], &text_of(run), i == 0))
        .sum()
}

/// The width at which `spans` need no wrapping: the longest paragraph
/// (split on `\n`, which may sit inside any span), spaces included, at the
/// length it is drawn at.
pub(crate) fn max_content_length(spans: &[RichSpan]) -> f64 {
    styled(spans)
        .split(|&(c, _)| c == '\n')
        .map(|paragraph| drawn_length(spans, paragraph))
        .fold(0.0_f64, f64::max)
}
