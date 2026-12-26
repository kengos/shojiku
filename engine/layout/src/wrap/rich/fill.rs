//! The greedy fill of one paragraph: a token goes on the current line while
//! it fits, a token that does not fit opens a line, and a token wider than
//! a whole line is broken character by character.

use super::super::thai;
use super::token::{Token, is_space, tokenize};
use super::width::{token_width, width_of};
use super::{RichSpan, Styled};
use crate::fit::exceeds;

/// Fills `paragraph` (no line feed in it) into lines at most `max_width`
/// long by the per-character estimate, pushing at least one line.
pub(super) fn fill_paragraph(
    spans: &[RichSpan],
    paragraph: &[Styled],
    max_width: f64,
    lines: &mut Vec<Vec<Styled>>,
) {
    if paragraph.is_empty() {
        lines.push(Vec::new());
        return;
    }

    let mut current: Vec<Styled> = Vec::new();
    let mut current_width = 0.0_f64;

    let push_line =
        |current: &mut Vec<Styled>, current_width: &mut f64, lines: &mut Vec<Vec<Styled>>| {
            let mut line = std::mem::take(current);
            line.truncate(trim_end(&line).len());
            lines.push(line);
            *current_width = 0.0;
        };

    for token in tokenize(spans, paragraph) {
        let (piece, atomic): (Vec<Styled>, bool) = match token {
            Token::Word(w) => (w, false),
            Token::Cjk(c) => (vec![c], false),
            Token::All(a) => (a, true),
            Token::Space(s) => {
                // Spaces never start a new line; they just accumulate.
                if !current.is_empty() {
                    current_width += s.iter().map(|&sc| width_of(spans, sc)).sum::<f64>();
                    current.extend(s);
                }
                continue;
            }
        };
        let piece_width: f64 = token_width(spans, &piece);

        // Note: an empty `current` always has width 0, so the two clauses
        // collapse to "the piece fits the remaining space".
        if !exceeds(current_width + piece_width, max_width) {
            current.extend(piece);
            current_width += piece_width;
            continue;
        }

        if !exceeds(piece_width, max_width) || atomic {
            // An atomic (`all`) token wider than the whole line still
            // places whole on its own line: it draws as ONE cell, so a
            // hard-break could only desynchronize measure and draw. The
            // caller's overflow policy sees the oversized extent. (An
            // oversized atomic token with nothing pending must not open
            // an empty line first.)
            if !current.is_empty() {
                push_line(&mut current, &mut current_width, lines);
            }
            current.extend(piece);
            current_width += piece_width;
            continue;
        }

        // The token alone exceeds the line: hard-break char by char.
        for sc in piece {
            let cw = width_of(spans, sc);
            // Thai clusters must not be cut on either side. A vowel or tone
            // mark attaches to the character BEFORE it, so it never opens a
            // line; a leading vowel (เ แ โ ใ ไ) is written before the
            // consonant it belongs to, so a line never ends with one. Either
            // break would draw the pair detached.
            // The leading-vowel half is bounded to the PAIR: a vowel
            // followed by another leading vowel is degenerate input (a
            // vowel is always pronounced after a consonant), and holding
            // those together too would let params drive one unbreakable
            // line of any length.
            let after_leading_vowel = current
                .last()
                .is_some_and(|&(c, _)| thai::is_thai_leading_vowel(c))
                && !thai::is_thai_leading_vowel(sc.0);
            let breakable = !thai::is_thai_combining(sc.0) && !after_leading_vowel;
            if breakable && !current.is_empty() && exceeds(current_width + cw, max_width) {
                push_line(&mut current, &mut current_width, lines);
            }
            current.push(sc);
            current_width += cw;
        }
    }

    // Trailing content (including whitespace-only lines) becomes a line.
    push_line(&mut current, &mut current_width, lines);
}

/// `paragraph` as the fill places it in a line wide enough for all of it:
/// without the spaces at its two ends.
pub(super) fn placed<'a>(spans: &[RichSpan], paragraph: &'a [Styled]) -> &'a [Styled] {
    let start = paragraph.iter().position(|&sc| !is_space(spans, sc));
    trim_end(&paragraph[start.unwrap_or(0)..])
}

/// `line` without the spaces at its end, as every line is placed.
fn trim_end(line: &[Styled]) -> &[Styled] {
    let end = line.iter().rposition(|&(c, _)| !c.is_whitespace());
    &line[..end.map_or(0, |i| i + 1)]
}
