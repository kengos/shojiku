//! The styled-char wrapping engine: tokenizing, greedy line
//! assembly, and kinsoku over `(char, span)` pairs, so rich spans and
//! plain text (a one-span input) break identically. Tokens are built over
//! the *joined* text — a Latin word crossing a span boundary still wraps
//! as one word, and kinsoku moves characters across span edges.

mod fill;
mod token;
mod unbroken;
mod width;
use fill::fill_paragraph;
use unbroken::unbroken;
pub(crate) use width::max_content_length;

use super::hang::apply_hang;
use super::push_out::apply_kinsoku;
use crate::font::FontFace;
use shojiku_core::{HangingPunctuation, LineBreak, TextCombine, TextOrientation, TextSpacingTrim};

/// One styled input fragment: resolved text plus its measurement inputs
/// (the span's face chain, clamped size, and letter spacing).
pub struct RichSpan<'a> {
    pub text: &'a str,
    pub faces: &'a [&'a FontFace],
    pub size: f64,
    pub letter_spacing: f64,
    /// Vertical orientation, or `None` for horizontal. When set,
    /// a char is measured by its down-advance instead of its horizontal
    /// advance, so the same greedy/kinsoku/hang machinery breaks columns
    /// against the region *height*. Plain vertical text only in v1.
    pub orient: Option<TextOrientation>,
    /// tate-chu-yoko: `digits N` makes runs of up to N consecutive ASCII digits
    /// within this span measure as ONE cell (the span's `size`), and
    /// `all` the span's WHOLE content, matching the combined arrangement.
    /// `None` (and every horizontal span) measures per char.
    pub combine: Option<TextCombine>,
    /// The block's `textSpacingTrim`, which the block builders shape each
    /// run with. It counts in the drawn length only, not in the per-char
    /// estimate.
    pub trim: TextSpacingTrim,
}

/// One fragment of a wrapped line: the input-span index it came from and
/// the characters that landed on this line. Consecutive same-span chars
/// merge into one piece; an empty line has no pieces.
#[derive(Debug, PartialEq, Eq)]
pub struct RichPiece {
    pub span: usize,
    pub text: String,
}

/// A char tagged with the input span it came from.
type Styled = (char, usize);

/// A wrapped line plus whether its trailing punctuation hangs (hanging punctuation):
/// a `hung` line's last character is excluded from alignment width so it
/// sits in the end margin. Always `false` unless hanging is active.
#[derive(Debug, PartialEq, Eq)]
pub struct WrappedLine {
    pub pieces: Vec<RichPiece>,
    pub hung: bool,
}

impl WrappedLine {
    /// The line's text, concatenating its pieces (a single span for the
    /// plain wrapper, several for rich input).
    pub fn text(&self) -> String {
        self.pieces.iter().map(|p| p.text.as_str()).collect()
    }

    /// A plain single-span line that does not hang: the shape the plain
    /// wrapper produces for span 0. Lets a caller that rebuilt line text
    /// (the ellipsis clamp) re-enter the `WrappedLine` stream instead of
    /// keeping a parallel `hung` vector beside bare strings.
    pub fn plain(text: String) -> Self {
        WrappedLine {
            pieces: vec![RichPiece { span: 0, text }],
            hung: false,
        }
    }
}

/// Wraps styled spans to `max_width` pt, splitting paragraphs on `\n`
/// (which may sit inside any span). Returns lines of per-span pieces.
/// Same policy as the plain wrapper it generalizes: greedy fill, CJK
/// chars break anywhere, an over-wide token hard-breaks per char, and
/// [`LineBreak::Normal`] applies kinsoku per paragraph. A line fits until
/// its summed advances exceed `max_width` ([`crate::fit::exceeds`]), so it
/// may be 0.01pt wider. A paragraph that would break under that sum stays
/// one line when its drawn length fits. No hanging punctuation (see
/// [`wrap_spans_hung`]).
pub fn wrap_spans(
    spans: &[RichSpan],
    max_width: f64,
    line_break: LineBreak,
) -> Vec<Vec<RichPiece>> {
    wrap_spans_hung(spans, max_width, line_break, HangingPunctuation::None)
        .into_iter()
        .map(|wl| wl.pieces)
        .collect()
}

/// [`wrap_spans`] with hanging punctuation: a line-terminating comma or
/// full stop hangs past the end edge instead of wrapping (`hanging` other
/// than `none`), and each returned line carries whether its trailing
/// punctuation is hung. The kinsoku pass is told to leave commas at line
/// starts so the hang pass can pull them up (the two run once each and act
/// on disjoint classes, so they always terminate).
pub fn wrap_spans_hung(
    spans: &[RichSpan],
    max_width: f64,
    line_break: LineBreak,
    hanging: HangingPunctuation,
) -> Vec<WrappedLine> {
    wrap_paragraphs(spans, max_width, line_break, hanging, Measure::Drawn)
}

/// How many lines [`wrap_spans_hung`] gives, or more: a paragraph counts
/// the lines its per-character estimate breaks it into, even when its drawn
/// length fits. Nothing is shaped, so the `shrink` search can call it once
/// for each size it tries.
pub(crate) fn estimated_line_count(
    spans: &[RichSpan],
    max_width: f64,
    line_break: LineBreak,
    hanging: HangingPunctuation,
) -> usize {
    wrap_paragraphs(spans, max_width, line_break, hanging, Measure::Estimate).len()
}

/// The length that decides whether a paragraph breaks at all.
#[derive(PartialEq)]
enum Measure {
    /// The sum of the per-character estimates, which the fill adds up.
    Estimate,
    /// The same, and then the drawn length of a paragraph that sum breaks
    /// ([`unbroken`]).
    Drawn,
}

fn wrap_paragraphs(
    spans: &[RichSpan],
    max_width: f64,
    line_break: LineBreak,
    hanging: HangingPunctuation,
    measure: Measure,
) -> Vec<WrappedLine> {
    let stream = styled(spans);
    let mut out: Vec<WrappedLine> = Vec::new();
    // `split` yields at least one (possibly empty) paragraph, and
    // fill_paragraph pushes at least one line — never-empty result.
    for paragraph in stream.split(|&(c, _)| c == '\n') {
        let mut plines: Vec<Vec<Styled>> = Vec::new();
        fill_paragraph(spans, paragraph, max_width, &mut plines);
        if measure == Measure::Drawn
            && plines.len() > 1
            && let Some(line) = unbroken(spans, paragraph, max_width, hanging)
        {
            plines = vec![line];
        }
        // Per-paragraph fixups: a prohibited char must not be pulled across
        // a `\n` boundary. Every mode but `anywhere` applies kinsoku.
        if line_break != LineBreak::Anywhere {
            apply_kinsoku(&mut plines, line_break, hanging);
        }
        let hung = apply_hang(&mut plines, hanging, line_break);
        for (line, h) in plines.into_iter().zip(hung) {
            out.push(WrappedLine {
                pieces: to_pieces(line),
                hung: h,
            });
        }
    }
    out
}

/// Every character of `spans` in reading order, each with its span index.
fn styled(spans: &[RichSpan]) -> Vec<Styled> {
    spans
        .iter()
        .enumerate()
        .flat_map(|(si, s)| s.text.chars().map(move |c| (c, si)))
        .collect()
}

/// The characters of `run`, without their span tags.
fn text_of(run: &[Styled]) -> String {
    run.iter().map(|&(c, _)| c).collect()
}

/// Merges a line's styled chars into per-span pieces, in reading order.
fn to_pieces(line: Vec<Styled>) -> Vec<RichPiece> {
    let mut pieces: Vec<RichPiece> = Vec::new();
    for (c, si) in line {
        match pieces.last_mut() {
            Some(piece) if piece.span == si => piece.text.push(c),
            _ => pieces.push(RichPiece {
                span: si,
                text: c.to_string(),
            }),
        }
    }
    pieces
}

#[cfg(test)]
mod tests;
