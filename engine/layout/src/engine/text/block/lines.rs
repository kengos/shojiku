//! Plain-text line placement for [`super`]'s `text_block`: wrapping with
//! the block's settings, then measuring and aligning each wrapped line
//! (including the hanging-punctuation exclusion) into placed
//! [`TextLine`]s. The rich counterpart is `super::super::rich`'s `lines`.

use crate::font::{FontFace, RunOptions, run_width};
use crate::style::ComputedStyle;
use crate::tree::TextLine;
use crate::wrap::{WrappedLine, hung_length, wrap_text_chain_hung};

/// Wraps plain text with the block's line-break and hanging-punctuation
/// settings, giving each line's hung flag. Shared by the initial wrap and
/// the `shrink` re-wrap.
pub(super) fn wrap_plain(
    computed: &ComputedStyle,
    faces: &[&FontFace],
    content: &str,
    size: f64,
    content_w: f64,
    letter_spacing: f64,
) -> Vec<WrappedLine> {
    wrap_text_chain_hung(
        faces,
        content,
        size,
        content_w,
        computed.line_break,
        letter_spacing,
        computed.hanging_punctuation,
        computed.text_spacing_trim,
    )
}

/// Geometry and style inputs for laying out wrapped lines into placed
/// [`TextLine`]s (bundled to keep [`positioned_lines`] off the argument
/// lint).
pub(super) struct LineLayout<'a> {
    pub faces: &'a [&'a FontFace],
    pub computed: &'a ComputedStyle,
    pub content_x: f64,
    pub content_w: f64,
    pub offset: f64,
    pub line_height: f64,
    pub size: f64,
    pub letter_spacing: f64,
}

/// Measures each wrapped line with the block's trim (every line begins a
/// line, so `trim_start` applies to its first glyph), then aligns it: a
/// hung trailing punctuation is excluded from the alignment width (it hangs
/// into the end margin) but kept in the reported inked width. Consumes the
/// [`WrappedLine`]s whole — text and `hung` travel together, so an overflow
/// policy can never update one without the other.
pub(super) fn positioned_lines(lines: Vec<WrappedLine>, g: &LineLayout) -> Vec<TextLine> {
    let opts = RunOptions {
        letter_spacing: g.letter_spacing,
        trim: g.computed.text_spacing_trim,
        line_start: true,
        combine: None,
    };
    lines
        .into_iter()
        .enumerate()
        .map(|(i, line)| {
            let text = line.text();
            let measure = |run: &str| run_width(g.faces, run, g.size, opts);
            let line_w = measure(&text);
            let align_w = if line.hung {
                (line_w - hung_length(&text, None, &measure)).max(0.0)
            } else {
                line_w
            };
            let lx =
                super::super::align_x(g.computed.text_align, g.content_x, g.content_w, align_w);
            TextLine {
                text,
                x: lx,
                y: g.offset + i as f64 * g.line_height,
                width: line_w,
                runs: Vec::new(),
            }
        })
        .collect()
}
