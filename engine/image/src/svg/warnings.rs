//! The notes on what one SVG leaves out: each distinct text once.

/// Warning list with de-duplication (one note per distinct message).
#[derive(Default)]
pub(super) struct Warnings(Vec<String>);

impl Warnings {
    pub(super) fn push(&mut self, msg: &str) {
        if !self.0.iter().any(|w| w == msg) {
            self.0.push(msg.to_string());
        }
    }

    /// The notes, in the order they were first pushed.
    pub(super) fn into_vec(self) -> Vec<String> {
        self.0
    }
}
