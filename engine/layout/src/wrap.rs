//! Greedy text wrapping with CJK-aware break opportunities and optional
//! kinsoku (CJK line-break prohibition — one set serves Japanese and
//! Chinese; see `wrap/kinsoku.rs`). Thai, which writes without
//! inter-word spaces, gets its break opportunities from a word segmenter
//! instead (`wrap/thai.rs`). The engine itself works on
//! styled characters (`wrap/rich.rs`) so plain text and rich spans
//! wrap identically; the plain API here is a one-span convenience.

#[cfg(test)]
mod drawn_tests;
mod hang;
#[cfg(test)]
mod hung_tests;
mod kinsoku;
mod push_out;
mod rich;
#[cfg(test)]
mod tests;
mod thai;
#[cfg(test)]
mod thai_tests;
#[cfg(test)]
mod vertical_tests;
#[cfg(test)]
mod width_limit_tests;
#[cfg(test)]
mod zh_tests;

pub(crate) use hang::hung_length;
pub(crate) use kinsoku::{is_comma_full_stop, no_line_end, no_line_start};
pub use rich::{RichPiece, RichSpan, WrappedLine, wrap_spans, wrap_spans_hung};
pub(crate) use rich::{estimated_line_count, max_content_length};
pub(crate) use thai::{is_thai_combining, is_thai_leading_vowel};

use crate::font::FontFace;
use shojiku_core::{HangingPunctuation, LineBreak, TextSpacingTrim};

/// Whether a char may break freely (CJK behavior: break before/after any
/// ideograph or kana).
fn is_cjk(c: char) -> bool {
    matches!(u32::from(c),
        0x1100..=0x11FF      // Hangul Jamo
        | 0x2E80..=0x303F    // CJK radicals, punctuation
        | 0x3040..=0x30FF    // Hiragana, Katakana
        | 0x3130..=0x318F    // Hangul compatibility Jamo
        | 0x3400..=0x4DBF    // CJK ext A
        | 0x4E00..=0x9FFF    // CJK unified
        | 0xAC00..=0xD7AF    // Hangul syllables
        | 0xF900..=0xFAFF    // CJK compatibility
        | 0xFF00..=0xFFEF    // full/half-width forms
    )
}

/// The one horizontal, untrimmed span plain text is wrapped as.
fn plain_span<'a>(
    chain: &'a [&'a FontFace],
    text: &'a str,
    size: f64,
    letter_spacing: f64,
) -> RichSpan<'a> {
    RichSpan {
        text,
        faces: chain,
        size,
        letter_spacing,
        orient: None,
        combine: None,
        trim: TextSpacingTrim::SpaceAll,
    }
}

/// Wraps `text` to fit `max_width` pt at `size` pt, splitting paragraphs on
/// `\n`. A line may be up to 0.01pt wider than `max_width`. `letter_spacing`
/// (pt, may be negative) widens every measured advance, matching
/// [`FontFace::text_width`]. Lines are filled by the sum of those advances,
/// and a paragraph whose drawn width fits `max_width` stays one line even
/// when its sum does not. A token wider than the whole line is hard-broken
/// per char. When `line_break` is
/// [`LineBreak::Normal`], kinsoku is applied per paragraph after wrapping;
/// [`LineBreak::Anywhere`] skips it (break anywhere).
pub fn wrap_text(
    face: &FontFace,
    text: &str,
    size: f64,
    max_width: f64,
    line_break: LineBreak,
    letter_spacing: f64,
) -> Vec<String> {
    wrap_text_chain(&[face], text, size, max_width, line_break, letter_spacing)
}

/// Like [`wrap_text`] but measures over a fallback face chain, so a
/// glyph served by a fallback face contributes its real advance to line
/// breaking (measurement and drawing route through the same chain width).
pub fn wrap_text_chain(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    max_width: f64,
    line_break: LineBreak,
    letter_spacing: f64,
) -> Vec<String> {
    let span = plain_span(chain, text, size, letter_spacing);
    wrap_spans(std::slice::from_ref(&span), max_width, line_break)
        .into_iter()
        .map(|line| line.into_iter().map(|piece| piece.text).collect())
        .collect()
}

/// How many lines [`wrap_text_chain`] gives, or more: see
/// [`estimated_line_count`].
pub(crate) fn estimated_text_lines(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    max_width: f64,
    line_break: LineBreak,
    letter_spacing: f64,
) -> usize {
    let span = plain_span(chain, text, size, letter_spacing);
    estimated_line_count(&[span], max_width, line_break, HangingPunctuation::None)
}

/// Like [`wrap_text_chain`] but hanging-punctuation aware: returns
/// [`WrappedLine`]s so the caller sees which lines end in hung punctuation
/// (excluded from alignment). Used by the plain text block.
#[allow(clippy::too_many_arguments)] // measurement inputs, all primitive
pub fn wrap_text_chain_hung(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    max_width: f64,
    line_break: LineBreak,
    letter_spacing: f64,
    hanging: HangingPunctuation,
    trim: TextSpacingTrim,
) -> Vec<WrappedLine> {
    let span = RichSpan {
        text,
        faces: chain,
        size,
        letter_spacing,
        orient: None,
        combine: None,
        trim,
    };
    wrap_spans_hung(std::slice::from_ref(&span), max_width, line_break, hanging)
}

/// Wraps plain text into vertical columns: the same greedy /
/// kinsoku machinery as [`wrap_text_chain_hung`], but every char is
/// measured by its down-advance so columns break against the region
/// `max_down` (height) instead of a width. Returns [`WrappedLine`]s, one
/// per column, top to bottom (the block builder lays them right to left);
/// `hanging` lets a column-terminating comma / full stop hang past the
/// column bottom (hanging punctuation) exactly like the horizontal end edge.
#[allow(clippy::too_many_arguments)] // measurement inputs, all primitive — wrap_text_chain_hung + orientation
pub fn wrap_vertical(
    chain: &[&FontFace],
    text: &str,
    size: f64,
    max_down: f64,
    line_break: LineBreak,
    letter_spacing: f64,
    orient: shojiku_core::TextOrientation,
    hanging: HangingPunctuation,
    combine: Option<shojiku_core::TextCombine>,
    trim: TextSpacingTrim,
) -> Vec<WrappedLine> {
    let span = RichSpan {
        text,
        faces: chain,
        size,
        letter_spacing,
        orient: Some(orient),
        combine,
        trim,
    };
    wrap_spans_hung(std::slice::from_ref(&span), max_down, line_break, hanging)
}
