//! Kinsoku push-out as a wrap post-pass: a character that may not start or
//! end a line moves off the line edge the greedy wrap put it at.

use super::hang::{enabled, hangable};
use super::{no_line_end, no_line_start};
use shojiku_core::{HangingPunctuation, LineBreak};

/// A char tagged with its input span (mirrors `wrap::rich::Styled`).
type Styled = (char, usize);

/// Applies kinsoku to already-wrapped lines by *pushing out* (push-out):
/// when a line would start with a prohibited character (per `mode`), or
/// end with one, the trailing character of the earlier line is moved down
/// to sit with it. Bounded and terminating — a line is never emptied (so
/// text is never lost and a pathological line just keeps its violation)
/// and each move strictly shrinks the earlier line. Moving a character can
/// leave the next line slightly wider than the box; that is the standard
/// kinsoku trade-off (hanging punctuation / oikomi squeeze are out of scope —
/// see TODO).
pub(super) fn apply_kinsoku(
    lines: &mut [Vec<Styled>],
    mode: LineBreak,
    hanging: HangingPunctuation,
) {
    let hang_commas = enabled(hanging);
    for i in 0..lines.len().saturating_sub(1) {
        // Keep pulling the earlier line's last char down while doing so
        // fixes a violation and leaves at least one char behind.
        while lines[i].len() > 1 {
            let ends_bad = lines[i].last().is_some_and(|&(c, _)| no_line_end(c));
            // When hanging is active, a *hangable* head (a comma whose
            // removal leaves a legal line start) is left for the hang pass
            // to pull up. Any other prohibited head — including a comma
            // glued to a closing bracket (。」) — is pushed out here, so
            // hanging never exposes a new violation.
            let starts_bad = lines[i + 1]
                .first()
                .is_some_and(|&(c, _)| no_line_start(c, mode))
                && !(hang_commas && hangable(&lines[i + 1], mode));
            if !ends_bad && !starts_bad {
                break;
            }
            // `len() > 1` guarantees the pop yields a char (the break
            // arm is the fail-closed guard, not a reachable path).
            let Some(moved) = lines[i].pop() else { break };
            lines[i + 1].insert(0, moved);
            // The pop can re-expose a trailing space that `push_line`
            // already stripped (`He said “` → `He said `), and the line
            // is measured over its whole text, so an unstripped space
            // shifts a centred or end-aligned line. Drop it the same way
            // the wrapper does — never emptying the line, which is the
            // invariant the outer guard keeps.
            while lines[i].len() > 1 && lines[i].last().is_some_and(|&(c, _)| c.is_whitespace()) {
                lines[i].pop();
            }
        }
    }
}
