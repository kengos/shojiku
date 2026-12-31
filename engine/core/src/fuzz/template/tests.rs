//! Unit tests for the template harness: its definitions report nothing of
//! their own, it reads what the door accepts, and its assertions fail on a
//! list that breaks the rule.

use super::*;
use shojiku_diagnostics::{Diagnostic, DiagnosticCode as Code};

const EMPTY: &str = "sections: { body: { type: flow, items: [] } }\n";

#[test]
fn the_definitions_report_nothing_of_their_own() {
    let template = crate::parse_template(EMPTY).expect("template");
    let diags = crate::validate(Some(definitions()), &template, Some(&json!({})));
    assert_eq!(diags, Diagnostics::new());
}

#[test]
fn answers_whether_the_text_is_a_template() {
    assert!(template(EMPTY));
    assert!(!template("sections: 1\n"));
}

#[test]
fn validates_alone_and_against_the_definitions() {
    let text = "sections: { body: { type: flow, items: [{ type: text, text: '{k} {a}' }] } }\n";
    let messages = reports(&crate::parse_template(text).expect("template"))
        .map(|diags| diags.iter().map(|d| d.message.clone()).collect::<Vec<_>>());
    assert_eq!(
        messages,
        [
            vec![],
            vec![
                "data key `k` is not declared in definitions".to_string(),
                "params do not contain `a`".to_string(),
            ],
        ]
    );
}

fn page_number(format: String) -> Value {
    json!({ "type": "page_number", "format": format })
}

#[test]
fn names_within_the_limit_and_long_text_pass() {
    let name = "名".repeat(1000);
    // Only the maps of names are held to the limit.
    assert_names_short(&json!({ "other": { "n".repeat(1001): 1 } }));
    assert_names_short(&json!({
        "styles": { &name: {} },
        "items": [{ "id": &name, "text": "t".repeat(1001) }, page_number("t".repeat(1001))],
    }));
}

#[test]
#[should_panic(expected = "a name is over the limit")]
fn a_name_past_the_limit_fails() {
    assert_names_short(&json!({ "items": [{ "data": { "key": "n".repeat(1001) } }] }));
}

#[test]
#[should_panic(expected = "a name is over the limit")]
fn a_format_past_the_limit_fails() {
    assert_names_short(&json!({ "data": { "key": "a", "format": "n".repeat(1001) } }));
}

#[test]
#[should_panic(expected = "a name is over the limit")]
fn a_map_key_past_the_limit_fails() {
    assert_names_short(&json!({ "bindings": { "n".repeat(1001): { "key": "a" } } }));
}

fn at(code: Code, count: usize) -> Diagnostics {
    let items = (0..count).map(|i| Diagnostic::new(code).with_path(i.to_string()));
    Diagnostics {
        items: items.collect(),
    }
}

#[test]
fn a_full_list_with_its_count_passes() {
    let mut diags = at(Code::UnusedBinding, 1000);
    diags.extend(at(Code::NotAnArray, 1000));
    diags.push(Diagnostic::new(Code::TemplateFindingsOmitted));
    assert_limited(diags);
}

#[test]
#[should_panic(expected = "1001 findings of Error")]
fn an_error_past_the_limit_fails() {
    assert_limited(at(Code::NotAnArray, 1001));
}

#[test]
#[should_panic(expected = "1001 findings of Warning")]
fn a_warning_past_the_limit_fails() {
    assert_limited(at(Code::UnusedBinding, 1001));
}

#[test]
#[should_panic(expected = "a finding is repeated")]
fn a_repeated_finding_fails() {
    let mut diags = at(Code::NotAnArray, 1);
    diags.extend(at(Code::NotAnArray, 1));
    assert_limited(diags);
}
