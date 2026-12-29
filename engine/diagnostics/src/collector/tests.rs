//! Unit tests for the collector: the limit of each severity, what counts as
//! the same diagnostic, and every short sequence against a plain reading of
//! the rule.

use super::*;
use crate::Severity;

/// The code the collectors here are finished with; no test pushes it.
const OMITTED: DiagnosticCode = DiagnosticCode::LayoutFindingsOmitted;

fn diagnostic(severity: Severity, path: &str) -> Diagnostic {
    Diagnostic {
        severity,
        ..Diagnostic::new(DiagnosticCode::TextOverflow).with_path(path)
    }
}

/// What a collector ended with: what it kept, and the number it left out.
struct Collected {
    diagnostics: Diagnostics,
    omitted: usize,
}

fn collect(limit: usize, pushed: impl IntoIterator<Item = Diagnostic>) -> Collected {
    let mut collector = DiagnosticCollector::new(limit);
    for diagnostic in pushed {
        collector.push(diagnostic);
    }
    let mut diagnostics = collector.finish(OMITTED);
    let count = diagnostics.items.pop_if(|last| last.code == OMITTED);
    let omitted = count.map_or(0, |last| {
        let count = serde_json::to_value(&last.args["count"]).expect("json");
        count.as_f64().expect("a number") as usize
    });
    Collected {
        diagnostics,
        omitted,
    }
}

/// The paths of what was kept, and the number left out.
fn paths(collected: &Collected) -> (Vec<&str>, usize) {
    let kept = collected.diagnostics.iter();
    let kept = kept.map(|d| d.path.as_deref().expect("a path")).collect();
    (kept, collected.omitted)
}

#[test]
fn a_collector_of_nothing_holds_nothing() {
    assert_eq!(paths(&collect(5, [])), (vec![], 0));
}

#[test]
fn the_first_up_to_the_limit_are_kept_and_the_rest_counted() {
    let three = || ["a", "b", "c"].map(|path| diagnostic(Severity::Error, path));
    assert_eq!(paths(&collect(0, three())), (vec![], 3));
    assert_eq!(paths(&collect(1, three())), (vec!["a"], 2));
    assert_eq!(paths(&collect(2, three())), (vec!["a", "b"], 1));
    assert_eq!(paths(&collect(3, three())), (vec!["a", "b", "c"], 0));
}

#[test]
fn what_was_left_out_is_counted_by_one_diagnostic_after_the_kept_ones() {
    let mut collector = DiagnosticCollector::new(2);
    for path in ["a", "b", "c", "d", "e"] {
        collector.push(diagnostic(Severity::Error, path));
    }
    let line = line!() + 1;
    let finished = collector.finish(DiagnosticCode::TemplateFindingsOmitted);
    let count = Diagnostic {
        origin: Some(format!("{}:{line}", file!())),
        ..Diagnostic::new(DiagnosticCode::TemplateFindingsOmitted)
            .arg("max", 2usize)
            .arg("count", 3usize)
    };
    let kept = ["a", "b"].map(|path| diagnostic(Severity::Error, path));
    assert_eq!(finished.items, [&kept[..], &[count]].concat());
}

#[test]
fn when_nothing_was_left_out_only_the_kept_ones_are_returned() {
    let mut collector = DiagnosticCollector::new(2);
    let kept = ["a", "b"].map(|path| diagnostic(Severity::Error, path));
    for diagnostic in kept.clone() {
        collector.push(diagnostic);
    }
    let finished = collector.finish(DiagnosticCode::TemplateFindingsOmitted);
    assert_eq!(finished.items, kept);
}

#[test]
fn each_severity_has_the_limit_to_itself() {
    let pushed = [
        diagnostic(Severity::Warning, "w1"),
        diagnostic(Severity::Warning, "w2"),
        diagnostic(Severity::Info, "i1"),
        diagnostic(Severity::Error, "e1"),
        diagnostic(Severity::Info, "i2"),
        diagnostic(Severity::Error, "e2"),
    ];
    assert_eq!(paths(&collect(1, pushed)), (vec!["w1", "i1", "e1"], 3));
}

#[test]
fn one_equal_to_a_kept_one_is_never_counted_and_one_equal_to_a_left_out_one_is() {
    let pushed = ["a", "a", "b", "a", "b"].map(|path| diagnostic(Severity::Error, path));
    assert_eq!(paths(&collect(1, pushed)), (vec!["a"], 2));
}

#[test]
fn diagnostics_that_differ_in_code_path_or_message_are_all_kept() {
    let font = |value: f64| {
        Diagnostic::new(DiagnosticCode::InvalidFontSize)
            .arg("value", value)
            .arg("default", 10usize)
    };
    let pushed = vec![
        font(-1.0),
        font(-2.0),
        font(-1.0).with_path("a"),
        font(-1.0).with_path("b"),
        Diagnostic::new(DiagnosticCode::TextOverflow).with_path("a"),
    ];
    let collected = collect(5, pushed.clone());
    assert_eq!(collected.diagnostics.items, pushed);
    assert_eq!(collected.omitted, 0);
}

#[test]
fn of_two_equal_ones_the_first_is_kept() {
    let first = diagnostic(Severity::Error, "a");
    let again = diagnostic(Severity::Error, "a");
    let again = Diagnostic {
        origin: Some("elsewhere.rs:1".to_owned()),
        ..again
    };
    let collected = collect(2, [first.clone(), again]);
    assert_eq!(collected.diagnostics.items, vec![first]);
}

/// The rule read plainly: collect everything, drop the repeats, take the
/// first `limit` of each severity, and count what equals none of those.
fn plain(limit: usize, pushed: &[Diagnostic]) -> (Diagnostics, usize) {
    let mut distinct = Diagnostics {
        items: pushed.to_vec(),
    };
    distinct.dedup();
    let of = |severity| {
        let all = distinct.iter().filter(move |d| d.severity == severity);
        all.take(limit)
    };
    let kept: Vec<&Diagnostic> = of(Severity::Error).chain(of(Severity::Warning)).collect();
    let is_kept = |d: &Diagnostic| {
        kept.iter()
            .any(|k| (k.code, &k.path, &k.message) == (d.code, &d.path, &d.message))
    };
    let items = distinct.iter().filter(|d| is_kept(d)).cloned().collect();
    let omitted = pushed.iter().filter(|d| !is_kept(d)).count();
    (Diagnostics { items }, omitted)
}

#[test]
fn every_short_sequence_agrees_with_the_plain_reading() {
    let alphabet = [
        diagnostic(Severity::Error, "e1"),
        diagnostic(Severity::Error, "e2"),
        diagnostic(Severity::Warning, "w1"),
        diagnostic(Severity::Warning, "w2"),
    ];
    let mut sequences: Vec<Vec<Diagnostic>> = vec![vec![]];
    for length in 1..=5 {
        let longer: Vec<_> = sequences
            .iter()
            .filter(|s| s.len() == length - 1)
            .flat_map(|s| {
                alphabet
                    .iter()
                    .map(|next| [s.as_slice(), std::slice::from_ref(next)].concat())
            })
            .collect();
        sequences.extend(longer);
    }
    assert_eq!(sequences.len(), 1 + 4 + 16 + 64 + 256 + 1024);
    for sequence in &sequences {
        for limit in 0..=3 {
            let collected = collect(limit, sequence.iter().cloned());
            assert_eq!(
                (collected.diagnostics, collected.omitted),
                plain(limit, sequence),
                "limit {limit}: {sequence:?}"
            );
        }
    }
}
