//! Where a diagnostic is reported to, for code that does not need to know
//! what becomes of it.

use crate::{Diagnostic, DiagnosticCollector, Diagnostics};

/// Receives diagnostics, one at a time.
///
/// A function that only reports takes `&mut impl DiagnosticSink`, so its
/// caller decides whether everything is kept ([`Diagnostics`]) or a limited
/// number ([`DiagnosticCollector`]).
pub trait DiagnosticSink {
    /// Reports `diagnostic`.
    fn push(&mut self, diagnostic: Diagnostic);
}

impl DiagnosticSink for Diagnostics {
    fn push(&mut self, diagnostic: Diagnostic) {
        Diagnostics::push(self, diagnostic);
    }
}

impl DiagnosticSink for DiagnosticCollector {
    fn push(&mut self, diagnostic: Diagnostic) {
        DiagnosticCollector::push(self, diagnostic);
    }
}

#[cfg(test)]
mod tests;
