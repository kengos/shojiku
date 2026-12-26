//! Kinsoku push-out as a wrap post-pass: a line break that a forbidden
//! character makes wrong moves back to the last allowed place in the line.
//!
//! The characters moved down hold no allowed break themselves, so no
//! character moves twice: a line ends up with characters of its own and of
//! the line before it, and of no other.

use super::hang::{enabled, hangable};
use super::{no_line_end, no_line_start};
use shojiku_core::{HangingPunctuation, LineBreak};

/// A char tagged with its input span (mirrors `wrap::rich::Styled`).
type Styled = (char, usize);

/// Repairs each prohibited break between two of `lines`, once, top to
/// bottom. A line that receives characters can be wider than the box.
pub(super) fn apply_kinsoku(
    lines: &mut [Vec<Styled>],
    mode: LineBreak,
    hanging: HangingPunctuation,
) {
    let mut previous: Option<&mut Vec<Styled>> = None;
    for next in lines {
        if let Some(line) = previous
            && prohibited(line, next, mode, hanging)
            && let Some(at) = last_allowed_break(line, mode)
        {
            push_out(line, at, next);
        }
        previous = Some(next);
    }
}

/// Whether the break between `line` and `next` is prohibited. A `next` that
/// starts with a comma the hang pass will pull up counts as a legal start;
/// one glued to a closing bracket (`。」`) does not hang, so it is pushed
/// out here.
fn prohibited(
    line: &[Styled],
    next: &[Styled],
    mode: LineBreak,
    hanging: HangingPunctuation,
) -> bool {
    let ends_bad = line.last().is_some_and(|&(c, _)| no_line_end(c));
    let starts_bad = next.first().is_some_and(|&(c, _)| no_line_start(c, mode))
        && !(enabled(hanging) && hangable(next, mode));
    ends_bad || starts_bad
}

/// The last index `line` may break before, leaving at least one character
/// in front. Spaces are looked through for the character that would end the
/// line, since they are trimmed from its end; a break never comes before a
/// space. `None` when the line has no such place: its break stays as it is.
fn last_allowed_break(line: &[Styled], mode: LineBreak) -> Option<usize> {
    (1..line.len()).rev().find(|&at| {
        let head = line[at].0;
        // Keep this order: the scan back over the spaces before `at` comes
        // after the checks that read `head` alone.
        !head.is_whitespace()
            && !no_line_start(head, mode)
            && !line[..at]
                .iter()
                .rev()
                .find(|(c, _)| !c.is_whitespace())
                .is_some_and(|&(c, _)| no_line_end(c))
    })
}

/// Moves `line[at..]` to the front of `next`, then drops the spaces this
/// leaves at the end of `line`, as the wrapper does: the line is measured
/// over its whole text, so a space there would shift a centred or
/// end-aligned line. The last character stays even when it is a space, so
/// the line is never emptied.
fn push_out(line: &mut Vec<Styled>, at: usize, next: &mut Vec<Styled>) {
    *next = [&line[at..], next.as_slice()].concat();
    line.truncate(at);
    while line.len() > 1 && line.last().is_some_and(|&(c, _)| c.is_whitespace()) {
        line.pop();
    }
}

#[cfg(test)]
mod tests;
