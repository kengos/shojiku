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
use serde_json::{Value, json};
use shojiku_diagnostics::{Diagnostics, Severity};

use crate::Template;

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

/// The most characters a name in a template that parses may have.
const NAME_LIMIT: usize = 1000;

/// The keys whose string is a name wherever a template has them, but for the
/// `format:` of a `page_number`, which is text.
const NAME_KEYS: [&str; 6] = ["key", "format", "id", "anchor", "pattern", "fontFamily"];

/// The keys whose map is keyed by names.
const NAMED_MAPS: [&str; 3] = ["styles", "formats", "bindings"];

fn definitions() -> &'static Definitions {
    static PARSED: OnceLock<Definitions> = OnceLock::new();
    PARSED.get_or_init(|| crate::parse_definitions(DEFINITIONS).expect("the definitions parse"))
}

/// Parses `text` as a template and validates it both ways. Answers whether
/// it parsed.
///
/// # Panics
///
/// Panics when a validation reports more than the limit or repeats itself,
/// and when a `key:`, an `id:`, an `anchor:`, a binding's `format:`, a
/// `pattern:`, a `fontFamily:` or a registry name of the template that parsed
/// is over the length limit.
pub fn template(text: &str) -> bool {
    let Ok(template) = crate::parse_template(text) else {
        return false;
    };
    assert_names_short(&serde_json::to_value(&template).expect("a template serializes"));
    reports(&template).into_iter().for_each(assert_limited);
    true
}

/// What validation reports of `template`: alone, and against the definitions
/// above with empty params.
fn reports(template: &Template) -> [Diagnostics; 2] {
    [
        crate::validate(None, template, None),
        crate::validate(Some(definitions()), template, Some(&json!({}))),
    ]
}

/// Asserts that no string under [`NAME_KEYS`] and no key of [`NAMED_MAPS`] in
/// `node`, a template or a part of one as the wire writes it, is over
/// [`NAME_LIMIT`]. The other fields with the limit are not checked here.
fn assert_names_short(node: &Value) {
    let short = |name: &str| {
        assert!(
            name.chars().count() <= NAME_LIMIT,
            "a name is over the limit"
        )
    };
    match node {
        Value::Array(items) => items.iter().for_each(assert_names_short),
        Value::Object(entries) => {
            let is_text = |key: &str| key == "format" && node["type"] == "page_number";
            for (key, value) in entries {
                match value {
                    Value::String(name) if NAME_KEYS.contains(&key.as_str()) && !is_text(key) => {
                        short(name);
                    }
                    Value::Object(map) if NAMED_MAPS.contains(&key.as_str()) => {
                        map.keys().for_each(|name| short(name));
                    }
                    _ => {}
                }
                assert_names_short(value);
            }
        }
        _ => {}
    }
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
