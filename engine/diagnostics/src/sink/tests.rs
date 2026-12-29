//! `DiagnosticSink`: what each kind of collection does with a diagnostic
//! reported through the trait.

use super::DiagnosticSink;
use crate::{Diagnostic, DiagnosticCode as Code, DiagnosticCollector, Diagnostics};

fn report(sink: &mut impl DiagnosticSink) {
    for key in ["a", "a", "b"] {
        sink.push(
            Diagnostic::new(Code::MissingData)
                .arg("scope", "")
                .arg("key", key),
        );
    }
}

fn messages(diagnostics: &Diagnostics) -> Vec<&str> {
    diagnostics.iter().map(|d| d.message.as_str()).collect()
}

#[test]
fn diagnostics_keep_everything_that_is_reported() {
    let mut diagnostics = Diagnostics::new();
    report(&mut diagnostics);
    assert_eq!(
        messages(&diagnostics),
        [
            "params do not contain `a`",
            "params do not contain `a`",
            "params do not contain `b`",
        ]
    );
}

#[test]
fn a_collector_keeps_what_is_reported_up_to_its_limit() {
    let mut collector = DiagnosticCollector::new(1);
    report(&mut collector);
    assert_eq!(
        messages(&collector.finish(Code::LayoutFindingsOmitted)),
        [
            "params do not contain `a`",
            "layout reported at most the first 1 errors and 1 warnings, and found 1 more",
        ]
    );
}
