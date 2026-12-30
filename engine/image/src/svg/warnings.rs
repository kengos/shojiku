//! The notes on what one SVG leaves out: each distinct text once, and a
//! limited number of them.

use std::collections::HashSet;

/// The most notes of one SVG, the closing [`MORE`] included.
pub(crate) const MAX_WARNINGS: usize = 1000;

/// The last note of an SVG with more distinct notes than that.
const MORE: &str = "more problems in this image are not listed";

/// Warning list with de-duplication (one note per distinct message).
#[derive(Default)]
pub(super) struct Warnings {
    kept: Vec<String>,
    seen: HashSet<String>,
    /// Whether the last of `kept` is [`MORE`], after which nothing is kept.
    full: bool,
}

impl Warnings {
    pub(super) fn push(&mut self, msg: &str) {
        if self.full || self.seen.contains(msg) {
            return;
        }
        if self.kept.len() == MAX_WARNINGS {
            self.kept.pop();
            self.kept.push(MORE.to_string());
            self.full = true;
            return;
        }
        self.seen.insert(msg.to_string());
        self.kept.push(msg.to_string());
    }

    /// The notes, in the order they were first pushed.
    pub(super) fn into_vec(self) -> Vec<String> {
        self.kept
    }
}
