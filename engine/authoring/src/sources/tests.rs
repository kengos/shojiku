//! Unit tests for source parsing/validation: the hard-error render path
//! (`load_sources`) and the diagnostic-surfacing GUI path (`validate_strings`).
//! What `validate_strings` reports of each kind of refusal, and of params that
//! are no object, is in `reports`.

mod reports;

use super::*;
use crate::test_support::SIMPLE;

const BAD_TEMPLATE: &str = "sections:\n  body:\n    type: bogus\n";

#[test]
fn load_sources_parses_and_validates_without_definitions() {
    let s = load_sources(None, SIMPLE, "{}", &InputLimits::default()).unwrap();
    assert!(s.validation.is_empty(), "{:?}", s.validation);
    assert!(s.catalog.is_none());
}

#[test]
fn load_sources_builds_a_catalog_from_definitions() {
    let s = load_sources(
        Some("type: object\nproperties: {}\n"),
        SIMPLE,
        "{}",
        &InputLimits::default(),
    )
    .unwrap();
    assert!(s.catalog.is_some());
}

#[test]
fn load_sources_rejects_a_malformed_template() {
    assert!(load_sources(None, BAD_TEMPLATE, "{}", &InputLimits::default()).is_err());
}

#[test]
fn load_sources_rejects_malformed_definitions() {
    assert!(load_sources(Some("zzz: 1\n"), SIMPLE, "{}", &InputLimits::default()).is_err());
}

#[test]
fn load_sources_rejects_malformed_params() {
    assert!(load_sources(None, SIMPLE, "{ not json", &InputLimits::default()).is_err());
}

#[test]
fn validate_strings_reports_a_clean_template() {
    let diags = validate_strings(None, SIMPLE, Some("{}"), &InputLimits::default());
    assert!(diags.is_empty(), "{diags:?}");
}

#[test]
fn validate_strings_surfaces_a_template_parse_error_as_a_diagnostic() {
    let diags = validate_strings(None, BAD_TEMPLATE, None, &InputLimits::default());
    assert!(diags.iter().any(|d| d.code == "parse_error"));
}

#[test]
fn validate_strings_surfaces_a_definitions_parse_error() {
    assert!(validate_strings(Some("zzz: 1\n"), SIMPLE, None, &InputLimits::default()).has_errors());
}

#[test]
fn validate_strings_surfaces_a_params_parse_error() {
    assert!(
        validate_strings(None, SIMPLE, Some("{ not json"), &InputLimits::default()).has_errors()
    );
}

/// A template written with the `page.margin` array removed in 0.4.0.
const ARRAY_MARGIN: &str =
    "page:\n  margin: [20, 10, 20, 10]\nsections:\n  body:\n    type: flow\n    items: []\n";

#[test]
fn the_removed_margin_array_is_refused_on_both_the_render_and_the_validate_path() {
    // `load_sources` feeds render / preview / inspect on every host;
    // `validate_strings` is the GUI's and the CLI's `validate`. Both refuse
    // the array as a parse error that names the map to write instead.
    let hint = "write the per-side map `{ top, right, bottom, left }` instead";
    let rendered = load_sources(None, ARRAY_MARGIN, "{}", &InputLimits::default())
        .err()
        .expect("the array is removed");
    assert!(rendered.to_string().contains(hint), "{rendered}");
    let validated = validate_strings(None, ARRAY_MARGIN, None, &InputLimits::default());
    let codes: Vec<&str> = validated.iter().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, ["parse_error"]);
    assert!(
        validated.iter().all(|d| d.message.contains(hint)),
        "{validated:?}"
    );
}

#[test]
fn a_list_or_mapping_key_with_no_value_is_one_parse_error_on_both_paths() {
    let template = "sections:\n  body: { type: flow, items: [] }\n";
    let header = "sections:\n  header:\n    items:\n  body: { type: flow, items: [] }\n";
    let definitions = "type: object\nproperties:\n";
    for (defs, template, says) in [
        (None, header, "sections.header.items: a list is needed here"),
        (
            Some(definitions),
            template,
            "properties: a mapping is needed here",
        ),
    ] {
        let diags = validate_strings(defs, template, None, &InputLimits::default());
        let codes: Vec<&str> = diags.iter().map(|d| d.code.as_str()).collect();
        assert_eq!(codes, ["parse_error"]);
        assert!(diags.iter().all(|d| d.message.contains(says)), "{diags:?}");
        let Err(err) = load_sources(defs, template, "{}", &InputLimits::default()) else {
            panic!("{template} loads")
        };
        assert!(err.to_string().contains(says), "{err}");
    }
}
