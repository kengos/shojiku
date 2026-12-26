//! The width rule of the wrapping harness: a line fits the box by the
//! wrapper's estimate, or as it is drawn, or but for its last unit that
//! cannot be split.

use super::WrapPaths;
use crate::fit::OVERFLOW_EPS;
use crate::font::vertical::char_down;
use crate::font::{RunOptions, arrange_vertical, char_width, shape_run};
use crate::wrap::{RichSpan, WrappedLine, is_thai_combining, is_thai_leading_vowel};

/// A line wider than `width` by more than [`slack`] fits the box as drawn
/// ([`drawn_length`]) or overflows only in its last unit that cannot be
/// split: the characters before that unit fit the box within the same
/// slack. The punctuation at the end of a hung line is left out. Notes in
/// `paths` which of them happened.
///
/// The width is the wrapper's own estimate (one [`char_width`] or
/// [`char_down`] per character over the character's span). A unit starts at every character
/// boundary except three: before a space or tab, because the wrapper
/// appends spaces to the current line with no width check and never starts
/// a line with one; before a Thai vowel written above or below the
/// character before it, or a Thai tone mark; and between a Thai
/// leading vowel and a following character that is not itself a leading
/// vowel. The wrapper's character-by-character break never breaks at any
/// of the three. The wrapper's greedy fill, which places one token at a
/// time (a Latin word, one CJK character or one Thai segment), breaks at
/// the last two only between tokens, where the line before the token fits,
/// so leaving them out never makes the check fail on a line the wrapper
/// produces.
pub(super) fn assert_width(
    spans: &[RichSpan],
    lines: &[WrappedLine],
    width: f64,
    paths: &mut WrapPaths,
) {
    for line in lines {
        let mut advances: Vec<(char, f64)> = line
            .pieces
            .iter()
            .flat_map(|piece| {
                let span = &spans[piece.span];
                piece.text.chars().map(|c| (c, estimate(span, c)))
            })
            .collect();
        if line.hung {
            advances.pop();
        }
        let total: f64 = advances.iter().map(|&(_, w)| w).sum();
        if total <= width + slack(width) {
            continue;
        }
        if drawn_length(spans, line) <= width + slack(width) {
            paths.kept_whole = true;
            paths.kept_whole_hung |= line.hung;
            continue;
        }
        paths.over_wide = true;
        let last_unit = (1..advances.len())
            .rev()
            .find(|&i| unit_starts(advances[i - 1].0, advances[i].0))
            .unwrap_or(0);
        let before: f64 = advances[..last_unit].iter().map(|&(_, w)| w).sum();
        assert!(
            before <= width + slack(width),
            "a line overflows before its last unbreakable unit"
        );
        paths.over_wide_after_prefix |= last_unit > 0;
    }
}

/// The advance the wrapper adds up for one character.
fn estimate(span: &RichSpan, c: char) -> f64 {
    match span.orient {
        None => char_width(span.faces, c, span.size, span.letter_spacing),
        Some(o) => char_down(span.faces, c, span.size, o, span.letter_spacing),
    }
}

/// The length a line is drawn at, up to the punctuation at the end of a
/// hung line: the sum of the advances of the glyphs before it. They are
/// read from the whole line as the block builders shape it (one run per
/// piece, the first a line start), so no character is measured by itself.
pub(super) fn drawn_length(spans: &[RichSpan], line: &WrappedLine) -> f64 {
    let last = line.pieces.len().saturating_sub(1);
    let mut length = 0.0;
    for (i, piece) in line.pieces.iter().enumerate() {
        let hung = piece.text.char_indices().next_back();
        let end = match hung {
            Some((at, _)) if line.hung && i == last => at,
            _ => piece.text.len(),
        };
        length += glyph_advances(&spans[piece.span], &piece.text, i == 0)
            .into_iter()
            .filter(|&(start, _)| start < end)
            .map(|(_, advance)| advance)
            .sum::<f64>();
    }
    length
}

/// Where each glyph's text starts in the run `text`, and its advance.
fn glyph_advances(span: &RichSpan, text: &str, line_start: bool) -> Vec<(usize, f64)> {
    let opts = RunOptions {
        letter_spacing: span.letter_spacing,
        trim: span.trim,
        line_start,
        combine: span.combine,
    };
    match span.orient {
        None => shape_run(span.faces, text, span.size, opts)
            .iter()
            .map(|g| (g.source.start, g.advance))
            .collect(),
        Some(o) => arrange_vertical(span.faces, text, span.size, o, opts, 0.0)
            .iter()
            .map(|g| (g.source.start, g.advance))
            .collect(),
    }
}

/// Whether a line may break between `prev` and `c`.
pub(super) fn unit_starts(prev: char, c: char) -> bool {
    c != ' '
        && c != '\t'
        && !is_thai_combining(c)
        && !(is_thai_leading_vowel(prev) && !is_thai_leading_vowel(c))
}

/// How far past `width` a sum of advances still counts as fitting: the
/// wrapper's own [`OVERFLOW_EPS`], and a rounding slack, because the wrapper
/// adds token by token and the harness char by char, so the two sums can
/// differ in the last bits.
pub(super) fn slack(width: f64) -> f64 {
    OVERFLOW_EPS + 1e-9 * width.max(1.0)
}
