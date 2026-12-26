//! What the walk reports, and where the walk is: every diagnostic is
//! located at the item being laid out when it is reported.
//!
//! The two are one part because they are only right together: the path moves
//! as the walk enters and leaves items, and an emit site (a free function
//! or `shojiku-layout-box` included) gets its item's address without
//! knowing it.

use shojiku_diagnostics::{Diagnostic, DiagnosticSink, Diagnostics};

/// The diagnostics of one layout pass and the structural path of the item
/// currently being laid out (`sections.body.items[3]`), in the grammar of
/// the validate diagnostics.
pub(in crate::engine) struct Reports {
    kept: Diagnostics,
    /// The segments entered so far, joined with `.`.
    path: String,
    /// The length of `path` before each entered segment; empty at document
    /// scope.
    entered: Vec<usize>,
    /// Whether what is reported is discarded.
    muted: bool,
}

impl Reports {
    pub(in crate::engine) fn new() -> Self {
        Self {
            kept: Diagnostics::new(),
            path: String::new(),
            entered: Vec::new(),
            muted: false,
        }
    }

    /// Descends into a node: what is reported until the matching
    /// [`leave`](Self::leave) is located there, or deeper. `segment` may
    /// hold several segments already joined with `.`.
    pub(in crate::engine) fn enter(&mut self, segment: &str) {
        self.entered.push(self.path.len());
        if !self.path.is_empty() {
            self.path.push('.');
        }
        self.path.push_str(segment);
    }

    /// Leaves the node entered last.
    pub(in crate::engine) fn leave(&mut self) {
        let parent = self.entered.pop().unwrap_or_default();
        self.path.truncate(parent);
    }

    /// The path of the node entered last; empty at document scope.
    pub(in crate::engine) fn path(&self) -> &str {
        &self.path
    }

    /// Reports `diagnostic`. One without a path gets the current one; at
    /// document scope it stays without, which is what a statement about the
    /// whole document should be.
    pub(in crate::engine) fn push(&mut self, mut diagnostic: Diagnostic) {
        if self.muted {
            return;
        }
        if diagnostic.path.is_none() && !self.entered.is_empty() {
            diagnostic.path = Some(self.path.clone());
        }
        self.kept.push(diagnostic);
    }

    /// Discards what is reported from here on, and returns whether it was
    /// discarded already, for [`unmute`](Self::unmute).
    pub(in crate::engine) fn mute(&mut self) -> bool {
        std::mem::replace(&mut self.muted, true)
    }

    /// Ends the [`mute`](Self::mute) that returned `muted`.
    pub(in crate::engine) fn unmute(&mut self, muted: bool) {
        self.muted = muted;
    }

    /// Everything that was reported, each distinct diagnostic once: one item
    /// can report the same thing twice, when a table row is measured and
    /// drawn, or when a child's width is resolved by the row's plan and
    /// again by the child.
    pub(in crate::engine) fn finish(self) -> Diagnostics {
        let mut kept = self.kept;
        kept.dedup();
        kept
    }
}

impl DiagnosticSink for Reports {
    fn push(&mut self, diagnostic: Diagnostic) {
        Reports::push(self, diagnostic);
    }
}

#[cfg(test)]
mod tests;
