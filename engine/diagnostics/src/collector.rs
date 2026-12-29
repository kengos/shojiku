//! Collecting diagnostics under a limit: which of them are kept, and how
//! many are left out.

use std::collections::HashSet;

use crate::{Diagnostic, DiagnosticCode, Diagnostics, Severity};

/// Collects diagnostics: each distinct one once, and at most `limit` of each
/// severity, in the order they were pushed.
///
/// Two diagnostics are the same one under the rule of
/// [`Diagnostics::dedup`]. Severities are limited separately, so warnings
/// never take the place of an error. Only what is kept is remembered.
#[derive(Debug)]
pub struct DiagnosticCollector {
    limit: usize,
    kept: Diagnostics,
    /// The identities of `kept`.
    seen: HashSet<(DiagnosticCode, Option<String>, String)>,
    errors: usize,
    warnings: usize,
    infos: usize,
    /// How many were pushed past the limit. One equal to a kept diagnostic
    /// is not counted; two equal ones that were both left out count twice.
    omitted: usize,
}

impl DiagnosticCollector {
    /// A collector that keeps at most `limit` diagnostics of each severity.
    #[must_use]
    pub fn new(limit: usize) -> Self {
        Self {
            limit,
            kept: Diagnostics::new(),
            seen: HashSet::new(),
            errors: 0,
            warnings: 0,
            infos: 0,
            omitted: 0,
        }
    }

    /// Keeps `diagnostic`, unless an equal one is kept already or its
    /// severity is at the limit.
    pub fn push(&mut self, diagnostic: Diagnostic) {
        let identity = diagnostic.identity();
        if self.seen.contains(&identity) {
            return;
        }
        let count = match diagnostic.severity {
            Severity::Error => &mut self.errors,
            Severity::Warning => &mut self.warnings,
            Severity::Info => &mut self.infos,
        };
        if *count >= self.limit {
            self.omitted += 1;
            return;
        }
        *count += 1;
        self.seen.insert(identity);
        self.kept.push(diagnostic);
    }

    /// The kept diagnostics. When some were left out, one more diagnostic of
    /// the code `omitted` follows them, with the limit as `max` and the number
    /// left out as `count`. One equal to a kept diagnostic is not counted; two
    /// equal ones that were both left out count twice.
    #[track_caller]
    #[must_use]
    pub fn finish(mut self, omitted: DiagnosticCode) -> Diagnostics {
        if self.omitted > 0 {
            self.kept.push(
                Diagnostic::new(omitted)
                    .arg("max", self.limit)
                    .arg("count", self.omitted),
            );
        }
        self.kept
    }
}

#[cfg(test)]
mod tests;
