//! The fuzz harness of the template door, which the `core_template` fuzz
//! target and its corpus replay test both call, so CI runs the assertions
//! the fuzzer does.
//!
//! Doc-hidden `pub` rather than feature-gated, for the reason
//! `shojiku_verify`'s fuzz module gives: a feature-gated entry point is
//! compiled by `clippy --all-features` but invisible to the coverage gate.
//! Nothing here is API.

use std::sync::OnceLock;

use docdefs::Definitions;
use serde_json::json;
use shojiku_diagnostics::{Diagnostics, Severity};

/// Definitions with a field of each kind a binding is checked against. They
/// report nothing themselves, so with empty params every finding is the
/// template's.
const DEFINITIONS: &str = r#"
type: object
properties:
  a: { type: string }
  day: { type: string, format: date, displayFormats: [{ id: ja }] }
  done: { type: boolean }
  rows:
    type: array
    items: { type: object, properties: { name: { type: string } } }
"#;

/// The most errors, and the most warnings, validation reports of a template.
const LIMIT: usize = 1000;

fn definitions() -> &'static Definitions {
    static PARSED: OnceLock<Definitions> = OnceLock::new();
    PARSED.get_or_init(|| crate::parse_definitions(DEFINITIONS).expect("the definitions parse"))
}

/// Parses `text` as a template and validates it both ways. Answers whether
/// it parsed.
///
/// # Panics
///
/// Panics when a validation reports more than the limit or repeats itself.
pub fn template(text: &str) -> bool {
    let Some(reports) = reports(text) else {
        return false;
    };
    reports.into_iter().for_each(assert_limited);
    true
}

/// What validation reports of the template `text`: alone, and against the
/// definitions above with empty params. `None` when it does not parse.
fn reports(text: &str) -> Option<[Diagnostics; 2]> {
    let template = crate::parse_template(text).ok()?;
    Some([
        crate::validate(None, &template, None),
        crate::validate(Some(definitions()), &template, Some(&json!({}))),
    ])
}

/// Asserts that no finding is repeated and that each severity stays within
/// [`LIMIT`], the diagnostic that counts the rest aside.
fn assert_limited(mut diags: Diagnostics) {
    let reported = diags.len();
    diags.dedup();
    assert_eq!(diags.len(), reported, "a finding is repeated");
    for severity in [Severity::Error, Severity::Warning] {
        let found = diags
            .iter()
            .filter(|d| d.severity == severity && d.code != "template_findings_omitted")
            .count();
        assert!(found <= LIMIT, "{found} findings of {severity:?}");
    }
}

#[cfg(test)]
mod tests;
