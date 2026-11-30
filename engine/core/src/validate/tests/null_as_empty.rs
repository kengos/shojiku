//! The `deprecated_syntax` warning of the reporting parse entry points
//! (`parse_template_reporting`, `parse_definitions_reporting`) for a key with
//! no value, `~` or `null` where the wire type of a key is a list or a mapping: one warning
//! per such key, with `path` for a template and without it for definitions,
//! and none for `[]`, `{}` or an absent key.

use crate::{parse_definitions_reporting, parse_template_reporting};
use shojiku_diagnostics::{ArgValue, Diagnostic, Diagnostics, Severity};

const BODY: &str = "  body: { type: flow, items: [] }\n";

fn args(diag: &Diagnostic) -> Vec<(&str, &str)> {
    diag.args
        .iter()
        .map(|(k, v)| match v {
            ArgValue::Str(s) => (k.as_str(), s.as_str()),
            other => panic!("{other:?}"),
        })
        .collect()
}

/// Asserts `diags` holds one warning, for `key` written as `null`, to be
/// written as `replacement`, with the location `path`.
fn assert_one(diags: &Diagnostics, key: &str, replacement: &str, path: Option<&str>) {
    assert_eq!(diags.len(), 1, "{diags:?}");
    let diag = diags.iter().next().expect("one");
    assert_eq!(diag.code, "deprecated_syntax");
    assert_eq!(diag.severity, Severity::Warning);
    assert_eq!(diag.path.as_deref(), path);
    assert_eq!(
        args(diag),
        [
            ("form", "null"),
            ("key", key),
            ("removed_in", "0.5.0"),
            ("replacement", replacement),
            ("since", "0.4.0"),
        ]
    );
}

fn template_diags(input: &str) -> Diagnostics {
    parse_template_reporting(input).expect("template").1
}

fn definitions_diags(input: &str) -> Diagnostics {
    parse_definitions_reporting(input).expect("definitions").1
}

#[test]
fn a_template_header_list_with_no_value_or_null_warns_with_its_path() {
    // The body's own `items:` is read through serde's buffering, where a null
    // is a parse error rather than an empty list.
    for empty in ["", " ~", " null"] {
        let input = format!("sections:\n  header:\n    items:{empty}\n{BODY}");
        assert_one(
            &template_diags(&input),
            "sections.header.items",
            "[]",
            Some("sections.header.items"),
        );
    }
}

#[test]
fn a_template_mapping_with_no_value_or_null_warns_with_its_path() {
    for key in ["document", "page"] {
        for empty in ["", " ~"] {
            let input = format!("{key}:{empty}\nsections:\n{BODY}");
            assert_one(&template_diags(&input), key, "{}", Some(key));
        }
    }
}

#[test]
fn a_template_with_empty_collections_or_absent_keys_does_not_warn() {
    for input in [
        format!("sections:\n  header:\n    items: []\n{BODY}"),
        format!("sections:\n{BODY}"),
        format!("document: {{}}\npage: {{}}\nsections:\n{BODY}"),
    ] {
        assert!(template_diags(&input).is_empty(), "{input}");
    }
}

#[test]
fn definitions_properties_with_no_value_or_null_warn_without_a_path() {
    for empty in ["", " ~", " null"] {
        let input = format!("type: object\nproperties:{empty}\n");
        assert_one(&definitions_diags(&input), "properties", "{}", None);
    }
}

#[test]
fn definitions_with_an_empty_mapping_or_no_properties_do_not_warn() {
    for input in ["type: object\nproperties: {}\n", "type: object\n"] {
        assert!(definitions_diags(input).is_empty(), "{input}");
    }
}

#[test]
fn definitions_with_no_document_are_refused_so_no_warning_is_returned() {
    // `parse_definitions_reporting` refuses an input with no document (`type`
    // is missing), so it returns no warning. The records of the typed read
    // for an input with no document are tested in `yaml::tests::nulls`
    // (`an_input_with_no_document_is_not_recorded`).
    for input in ["", "# a comment\n"] {
        assert!(parse_definitions_reporting(input).is_err(), "{input:?}");
    }
}

#[test]
fn definitions_required_with_no_value_warns_with_a_list_replacement_and_no_path() {
    let diags = definitions_diags("type: object\nrequired:\nproperties: {}\n");
    assert_one(&diags, "required", "[]", None);
}

#[test]
fn a_nested_definitions_properties_warns_with_its_dotted_key() {
    let input = "type: object\nproperties:\n  a:\n    type: object\n    properties:\n";
    assert_one(
        &definitions_diags(input),
        "properties.a.properties",
        "{}",
        None,
    );
}

#[test]
fn nulls_in_one_document_warn_in_document_order() {
    // `page` is written before `document`, the reverse of the order in which
    // `Template` declares its `document` and `page` fields.
    let input = format!("page:\ndocument:\nsections:\n  header:\n    items:\n{BODY}");
    let keys: Vec<String> = template_diags(&input)
        .iter()
        .map(|d| d.path.clone().expect("path"))
        .collect();
    assert_eq!(keys, ["page", "document", "sections.header.items"]);
}

#[test]
fn a_template_document_or_page_written_null_warns_with_its_path() {
    for key in ["document", "page"] {
        let input = format!("{key}: null\nsections:\n{BODY}");
        assert_one(&template_diags(&input), key, "{}", Some(key));
    }
}

#[test]
fn parse_template_and_parse_definitions_accept_a_null_read_as_empty() {
    let template = format!("sections:\n  header:\n    items:\n{BODY}");
    assert!(crate::parse_template(&template).is_ok());
    assert!(crate::parse_definitions("type: object\nproperties:\n").is_ok());
}
