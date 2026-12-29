//! The line-wrapping harness the `layout_wrap` fuzz target and the corpus
//! replay test both run.
//!
//! Params control the text a block wraps, so the wrapper sees any string at
//! any size and width the style guards admit. The harness wraps the body
//! with [`wrap_spans_hung`] and asserts what the wrapper documents: no
//! character is lost or duplicated, every paragraph gives at least one line
//! and the line count is at most the character count plus the paragraph
//! count, a line wider than the box by more than the engine's overflow
//! slack fits the box at the length it is drawn at or overflows only in its
//! last unit that cannot be split (the characters before that unit fit the
//! box within the slack), a hung line ends in the punctuation that hangs
//! and the rule above holds for the text before that punctuation, and
//! kinsoku moves a character down by at most one line. It also asserts that
//! [`max_content_length`] is finite and not negative and, when letter
//! spacing is not negative, that the body wrapped at that width gives one
//! line for each paragraph.

use super::input::{Input, LENGTH};
use crate::font::FontFace;
use crate::wrap::{RichSpan, WrappedLine, is_comma_full_stop, max_content_length, wrap_spans_hung};
use shojiku_core::facts::{FONT_SIZE, LETTER_SPACING};
use shojiku_core::{HangingPunctuation, LineBreak};

#[cfg(test)]
mod tests;
mod width;

use width::assert_width;

/// Which branches one input ran, for the replay test's positive controls.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct WrapPaths {
    /// The width rule ran (no tate-chu-yoko, `anywhere`, letter spacing not
    /// negative).
    pub width_checked: bool,
    /// The body was wrapped again at its max-content length (letter spacing
    /// not negative).
    pub fit_checked: bool,
    /// The width rule ran on a line wider than the box whose drawn length
    /// fits it: a paragraph the wrapper kept whole.
    pub kept_whole: bool,
    /// [`Self::kept_whole`] on a hung line, whose punctuation is not part
    /// of the length.
    pub kept_whole_hung: bool,
    /// The width rule ran on a line wider than the box that does not fit it
    /// as drawn either.
    pub over_wide: bool,
    /// The width rule ran on a line wider than the box with at least one
    /// character before its last unit, so the check compared a non-empty
    /// prefix with the box.
    pub over_wide_after_prefix: bool,
    /// Kinsoku or hanging moved a character: the line texts differ from
    /// the same body wrapped with `anywhere` and no hanging.
    pub rule_moved: bool,
    /// A line is marked hung, so the hung-line check ran on it.
    pub hung: bool,
}

/// Wraps one fuzz input and asserts the wrapper's documented properties.
///
/// Settings: `w` (box width), `size` (one per span, comma-separated), `ls`
/// (letter spacing), `lb` (`normal`/`strict`/`loose`/`anywhere`), `hang`
/// (`allow-end`/`force-end`), `orient` (`mixed`/`upright` for vertical
/// text) and `combine` (`all`/`digits2`..`digits4`).
///
/// # Panics
///
/// Panics when a property fails; the message names it.
pub fn wrap(chain: &[FontFace], input: &str) -> WrapPaths {
    let input = Input::parse(input);
    let faces: Vec<&FontFace> = chain.iter().collect();
    let width = input.number("w", LENGTH);
    let sizes = input.numbers("size", FONT_SIZE);
    let letter_spacing = input.number("ls", LETTER_SPACING);
    let line_break = input.line_break();
    let hanging = input.hanging();
    let orient = input.orient();
    let combine = input.combine();
    let trim = input.trim();
    let spans: Vec<RichSpan> = input
        .spans()
        .into_iter()
        .enumerate()
        .map(|(i, text)| RichSpan {
            text,
            faces: &faces,
            size: sizes[i % sizes.len()],
            letter_spacing,
            orient,
            combine,
            trim,
        })
        .collect();

    let lines = wrap_spans_hung(&spans, width, line_break, hanging);
    assert!(
        lines == wrap_spans_hung(&spans, width, line_break, hanging),
        "wrapping the same input twice gave different lines"
    );
    assert_conserved(&spans, &lines);
    assert_hung(&lines, hanging);
    let longest = max_content_length(&spans);
    assert!(
        longest.is_finite() && longest >= 0.0,
        "the max-content length is not a length"
    );

    let mut paths = WrapPaths {
        hung: lines.iter().any(|line| line.hung),
        ..WrapPaths::default()
    };
    if letter_spacing >= 0.0 {
        paths.fit_checked = true;
        let fitted = wrap_spans_hung(&spans, longest, line_break, hanging);
        assert_unbroken(&spans, &fitted);
    }
    if line_break == LineBreak::Anywhere && combine.is_none() && letter_spacing >= 0.0 {
        paths.width_checked = true;
        assert_width(&spans, &lines, width, &mut paths);
    }
    if line_break != LineBreak::Anywhere || hanging != HangingPunctuation::None {
        let free = wrap_spans_hung(&spans, width, LineBreak::Anywhere, HangingPunctuation::None);
        paths.rule_moved = !free
            .iter()
            .map(WrappedLine::text)
            .eq(lines.iter().map(WrappedLine::text));
        assert_moved_one_line(&free, &lines);
    }
    paths
}

/// `lines`, the body wrapped at its max-content length, are its paragraphs:
/// none of them is broken.
fn assert_unbroken(spans: &[RichSpan], lines: &[WrappedLine]) {
    assert_eq!(
        lines.len(),
        paragraphs(spans),
        "a paragraph broke at the max-content length"
    );
}

/// How many paragraphs the spans hold together.
fn paragraphs(spans: &[RichSpan]) -> usize {
    1 + spans
        .iter()
        .map(|s| s.text.matches('\n').count())
        .sum::<usize>()
}

/// Every non-whitespace character of every span comes out once, in order,
/// in a piece tagged with its span; no piece has a lower span index than
/// the piece before it, and two adjacent pieces of one line never share a
/// span index; no line holds a line feed; and the line count is at least
/// the paragraph count and at most the character count plus the paragraph
/// count.
fn assert_conserved(spans: &[RichSpan], lines: &[WrappedLine]) {
    let mut last_span = 0;
    for line in lines {
        for (i, piece) in line.pieces.iter().enumerate() {
            assert!(
                piece.span >= last_span,
                "a piece has a lower span index than the piece before it"
            );
            assert!(
                i == 0 || line.pieces[i - 1].span != piece.span,
                "two adjacent pieces of one line share a span"
            );
            assert!(
                !piece.text.contains('\n'),
                "a wrapped line holds a line feed"
            );
            last_span = piece.span;
        }
    }
    for (si, span) in spans.iter().enumerate() {
        let wrapped: String = lines
            .iter()
            .flat_map(|line| &line.pieces)
            .filter(|piece| piece.span == si)
            .flat_map(|piece| piece.text.chars())
            .filter(|c| !c.is_whitespace())
            .collect();
        let expected: String = span.text.chars().filter(|c| !c.is_whitespace()).collect();
        assert_eq!(
            wrapped, expected,
            "span {si} lost, gained or reordered a character"
        );
    }
    let text: String = spans.iter().map(|s| s.text).collect();
    let paragraphs = paragraphs(spans);
    let chars = text.chars().filter(|&c| c != '\n').count();
    assert!(lines.len() >= paragraphs, "a paragraph produced no line");
    assert!(
        lines.len() <= chars + paragraphs,
        "more lines than characters plus paragraphs"
    );
}

/// A line is marked hung only when hanging is on, and a hung line ends in
/// the comma or full stop that hangs.
fn assert_hung(lines: &[WrappedLine], hanging: HangingPunctuation) {
    for line in lines.iter().filter(|line| line.hung) {
        assert!(
            hanging != HangingPunctuation::None,
            "a line is hung with hanging off"
        );
        assert!(
            line.text()
                .chars()
                .next_back()
                .is_some_and(is_comma_full_stop),
            "a hung line does not end in a comma or full stop"
        );
    }
}

/// A line takes its characters from at most two adjacent lines of `free`,
/// the same body wrapped with `anywhere` and no hanging. The hung character
/// at the end of a line is left out: it comes from the line below.
/// [`assert_conserved`] checks the order that pairs the two wraps up.
fn assert_moved_one_line(free: &[WrappedLine], lines: &[WrappedLine]) {
    let solid = |line: &WrappedLine| line.text().chars().filter(|c| !c.is_whitespace()).count();
    let mut origins = free
        .iter()
        .enumerate()
        .flat_map(|(i, line)| std::iter::repeat_n(i, solid(line)));
    for line in lines {
        let from: Vec<usize> = origins.by_ref().take(solid(line)).collect();
        let own = &from[..from.len() - usize::from(line.hung)];
        assert!(
            own.iter().all(|&i| i - own[0] <= 1),
            "a line takes characters from more than two lines"
        );
    }
}
