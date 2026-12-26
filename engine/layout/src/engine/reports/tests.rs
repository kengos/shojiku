//! `Reports`: the path a diagnostic gets, muting, and what the pass ends
//! with.

use super::Reports;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code, DiagnosticSink, Diagnostics};

fn missing(key: &str) -> Diagnostic {
    Diagnostic::new(Code::MissingData)
        .arg("scope", "")
        .arg("key", key)
}

/// Every diagnostic as `message at path`, in order (`-` for no path).
fn listed(diagnostics: &Diagnostics) -> Vec<String> {
    diagnostics
        .iter()
        .map(|d| {
            let path = d.path.as_deref().unwrap_or("-");
            format!("{} at {path}", d.message)
        })
        .collect()
}

#[test]
fn a_diagnostic_is_located_at_the_deepest_node_entered_when_it_is_reported() {
    let mut reports = Reports::new(9);
    reports.push(missing("before"));
    assert_eq!(reports.path(), "");
    reports.enter("sections.body");
    reports.enter("items[3]");
    reports.enter("cell");
    assert_eq!(reports.path(), "sections.body.items[3].cell");
    reports.push(missing("deepest"));
    reports.leave();
    reports.push(missing("item"));
    reports.leave();
    reports.push(missing("body"));
    reports.enter("items[4]");
    reports.push(missing("next item"));
    reports.leave();
    reports.leave();
    assert_eq!(reports.path(), "");
    reports.push(missing("after"));
    assert_eq!(
        listed(&reports.finish(Code::LayoutFindingsOmitted)),
        [
            "params do not contain `before` at -",
            "params do not contain `deepest` at sections.body.items[3].cell",
            "params do not contain `item` at sections.body.items[3]",
            "params do not contain `body` at sections.body",
            "params do not contain `next item` at sections.body.items[4]",
            "params do not contain `after` at -",
        ]
    );
}

#[test]
fn a_diagnostic_that_names_its_own_location_keeps_it() {
    let mut reports = Reports::new(9);
    reports.enter("sections.body");
    reports.push(missing("a").with_path("sections.header.items[0]"));
    assert_eq!(
        listed(&reports.finish(Code::LayoutFindingsOmitted)),
        ["params do not contain `a` at sections.header.items[0]"]
    );
}

#[test]
fn a_function_that_reports_to_a_sink_is_located_too() {
    fn report(sink: &mut impl DiagnosticSink) {
        sink.push(missing("a"));
    }
    let mut reports = Reports::new(9);
    reports.enter("sections.body");
    report(&mut reports);
    assert_eq!(
        listed(&reports.finish(Code::LayoutFindingsOmitted)),
        ["params do not contain `a` at sections.body"]
    );
}

#[test]
fn what_is_reported_while_muted_is_discarded_until_the_outermost_unmute() {
    let mut reports = Reports::new(9);
    let outer = reports.mute();
    reports.push(missing("outer"));
    let inner = reports.mute();
    reports.push(missing("inner"));
    reports.unmute(inner);
    reports.push(missing("still muted"));
    reports.unmute(outer);
    reports.push(missing("heard"));
    assert_eq!(
        listed(&reports.finish(Code::LayoutFindingsOmitted)),
        ["params do not contain `heard` at -"]
    );
}

#[test]
fn the_same_diagnostic_at_the_same_place_is_reported_once() {
    let mut reports = Reports::new(9);
    for segment in ["items[0]", "items[0]", "items[1]"] {
        reports.enter(segment);
        reports.push(missing("a"));
        reports.leave();
    }
    assert_eq!(
        listed(&reports.finish(Code::LayoutFindingsOmitted)),
        [
            "params do not contain `a` at items[0]",
            "params do not contain `a` at items[1]",
        ]
    );
}

#[test]
fn past_the_limit_what_is_reported_is_counted_but_not_what_is_muted() {
    let mut reports = Reports::new(1);
    reports.push(missing("kept"));
    let muted = reports.mute();
    reports.push(missing("muted"));
    reports.unmute(muted);
    reports.push(missing("left out"));
    assert_eq!(
        listed(&reports.finish(Code::LayoutFindingsOmitted)),
        [
            "params do not contain `kept` at -",
            "layout reported at most the first 1 errors and 1 warnings, and found 1 more at -",
        ]
    );
}
