//! Hanging punctuation (hanging punctuation) as a wrap post-pass: a line-terminating
//! comma or full stop hangs past the end edge instead of wrapping to the
//! next line, keeping the line count down.
//!
//! This runs AFTER [`super::push_out`], which is told (via its `hanging`
//! flag) to leave a *hangable* comma at a line start alone so this pass
//! can pull it up. Hangable (the shared [`hangable`] predicate) means the
//! pull leaves a legal line behind: a comma whose removal would expose a
//! prohibited line start (`。」` — the common closing-quote pattern) is
//! NOT hangable, so kinsoku push-out handles it the ordinary way. A line
//! receives **at most one** hung character (standard hanging punctuation hangs a
//! single character into the margin), so the pass is one bounded pull per
//! line — no push-out / pull-up oscillation and no merging of comma
//! runs.

use super::kinsoku::{is_comma_full_stop, no_line_start};
use shojiku_core::{HangingPunctuation, LineBreak, TextCombine};

/// A char tagged with its input span (mirrors `wrap::rich::Styled`).
type Styled = (char, usize);

/// The length of the comma or full stop that hangs at the end of a line.
/// `run` is the line's last run and `combine` its `textCombineUpright`;
/// `measure` gives the length a run is drawn at.
///
/// The punctuation is measured as a run of its own, as it is drawn. Its
/// per-character estimate is longer than the vertical form of a
/// proportional face. The run's length less that of the text before the
/// punctuation is no measure either: a closing bracket there is trimmed
/// only while the punctuation follows it.
///
/// Zero when the punctuation shares one `textCombineUpright: all` cell
/// with other characters: the cell is drawn whole, so no part of it hangs.
///
/// `measure` is a `&dyn Fn` rather than a generic parameter so that this
/// function compiles to a single instantiation.
pub(crate) fn hung_length(
    run: &str,
    combine: Option<TextCombine>,
    measure: &dyn Fn(&str) -> f64,
) -> f64 {
    let Some((at, _)) = run.char_indices().next_back() else {
        return 0.0;
    };
    if combine == Some(TextCombine::All) && at > 0 {
        return 0.0;
    }
    measure(&run[at..])
}

/// Whether hanging is active (either mode hangs; they differ only in
/// alignment, decided by the returned `hung` flags).
pub(super) fn enabled(mode: HangingPunctuation) -> bool {
    mode != HangingPunctuation::None
}

/// Whether the comma or full stop that ends `line` hangs though nothing
/// forced it to: `force_end` keeps it out of the line's length even when
/// it fits.
pub(super) fn line_end_hangs(line: &[Styled], mode: HangingPunctuation) -> bool {
    mode == HangingPunctuation::ForceEnd && line.last().is_some_and(|&(c, _)| is_comma_full_stop(c))
}

/// Whether `line`'s head may hang up onto the previous line: it starts
/// with a comma / full stop AND removing it would not expose a prohibited
/// line start (`。」` stays whole for the kinsoku push-out — kinsoku uses
/// this same predicate to decide what to leave for the hang pass).
pub(super) fn hangable(line: &[Styled], line_break: LineBreak) -> bool {
    line.first().is_some_and(|&(c, _)| is_comma_full_stop(c))
        && !line
            .get(1)
            .is_some_and(|&(c, _)| no_line_start(c, line_break))
}

/// Pulls at most ONE leading comma / full stop per line up onto the
/// previous line (so it hangs), drops a line emptied by that move, and
/// returns the per-line `hung` flag: a hung line's trailing punctuation is
/// excluded from alignment (it sits in the margin). A line is hung when it
/// received a pulled-up (overflowed) punctuation, and additionally — under
/// `force_end` — when it merely ends in one. Terminating by construction:
/// one pull per receiving line, each examined once, left to right.
pub(super) fn apply_hang(
    lines: &mut Vec<Vec<Styled>>,
    mode: HangingPunctuation,
    line_break: LineBreak,
) -> Vec<bool> {
    if !enabled(mode) {
        return vec![false; lines.len()];
    }
    let mut hung: Vec<bool> = Vec::with_capacity(lines.len());
    let mut kept: Vec<Vec<Styled>> = Vec::with_capacity(lines.len());
    // Whether the last kept line already took its one hung character.
    let mut received = false;
    for mut line in std::mem::take(lines) {
        // `hung` holds one flag per kept line, so both are empty exactly at
        // the first line (no previous line to receive).
        if let (Some(h), Some(previous)) = (hung.last_mut(), kept.last_mut())
            && !received
            && hangable(&line, line_break)
            && !previous.is_empty()
        {
            previous.push(line.remove(0));
            received = true;
            *h = true;
            if line.is_empty() {
                // Fully hung up — drop the empty line; the next line meets
                // the same receiver with its one-pull budget spent.
                continue;
            }
        }
        hung.push(line_end_hangs(&line, mode));
        kept.push(line);
        received = false; // this line becomes the next boundary's receiver
    }
    *lines = kept;
    hung
}

#[cfg(test)]
mod tests;
