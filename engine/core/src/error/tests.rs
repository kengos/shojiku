//! Tests for the crate error type and its diagnostic mapping.

use super::*;
use shojiku_diagnostics::MAX_ECHO;

#[test]
fn located_maps_to_parse_error_with_location_args() {
    let err = CoreError::Located {
        what: "template",
        path: Echo::from("sections.body"),
        key: None,
        line: 3,
        column: 5,
        message: Echo::from("unknown field `foo`"),
    };
    let diag = err.to_diagnostic();
    assert_eq!(diag.code, "parse_error");
    assert_eq!(diag.path.as_deref(), Some("sections.body"));
    assert_eq!(diag.args.get("line"), Some(&3usize.into()));
    assert_eq!(diag.args.get("column"), Some(&5usize.into()));
    assert!(diag.message.contains("unknown field `foo`"));
}

#[test]
fn located_without_location_omits_line_and_column() {
    let err = CoreError::Located {
        what: "template",
        path: Echo::from("root"),
        key: None,
        line: 0,
        column: 0,
        message: Echo::from("bad"),
    };
    let diag = err.to_diagnostic();
    assert!(!diag.args.contains_key("line"));
    assert!(!diag.args.contains_key("column"));
}

#[test]
fn non_finite_maps_to_its_own_code() {
    let diag = CoreError::NonFinite("params").to_diagnostic();
    assert_eq!(diag.code, "non_finite_number");
    assert!(diag.message.contains("params"));
}

#[test]
fn structural_yaml_and_json_errors_degrade_to_parse_error() {
    let input = "[unterminated";
    let yaml = crate::yaml::parse(input).unwrap_err();
    let diag = CoreError::from_yaml("template", input.len(), yaml).to_diagnostic();
    assert_eq!(diag.code, "parse_error");
    assert!(diag.args.contains_key("detail"));

    let json = serde_json::from_str::<i32>("{").unwrap_err();
    let err = CoreError::from(json);
    assert!(matches!(err, CoreError::Json(_)), "{err:?}");
    assert_eq!(err.to_diagnostic().code, "parse_error");
}

#[test]
fn a_hostile_yaml_document_cannot_blow_up_the_parse_message() {
    // The residual this cycle closes: a syntax/enum-variant failure on the
    // direct `Parse` path used to render the raw serde message, which quotes
    // the offending token verbatim.
    let hostile = format!("[{}", "k".repeat(10_000));
    let refusal = crate::yaml::parse(&hostile).unwrap_err();
    let err = CoreError::from_yaml("template", hostile.len(), refusal);
    assert!(matches!(err, CoreError::Parse(_)), "{err:?}");
    let message = err.to_string();
    assert!(
        message.chars().count() <= MAX_ECHO + 64,
        "unbounded parse echo: {} chars",
        message.chars().count()
    );
}

#[test]
fn a_json_syntax_error_renders_no_control_characters() {
    // The input holds raw ESC and BEL bytes inside a string. `serde_json`
    // refuses them and names the position, so the `Json` message carries
    // none of them. `parse_params` does not read this way: it goes through
    // the YAML door.
    let hostile = r#"{"k": "[31mred"} trailing"#;
    let err = CoreError::from(serde_json::from_str::<serde_json::Value>(hostile).unwrap_err());
    let message = err.to_string();
    assert!(
        !message.chars().any(char::is_control),
        "control character survived into a params error: {message:?}"
    );
}

#[test]
fn a_located_error_bounds_both_the_path_and_the_message() {
    let err = CoreError::Located {
        what: "template",
        path: Echo::from("a".repeat(10_000)),
        key: None,
        line: 1,
        column: 1,
        message: Echo::from(format!("unknown field `{}`", "\u{1b}[2J".repeat(500))),
    };
    let message = err.to_string();
    assert!(!message.chars().any(char::is_control));
    // Two echoed values plus the surrounding prose, each capped at MAX_ECHO.
    assert!(message.chars().count() <= 2 * (MAX_ECHO + 1) + 64);
}

#[test]
fn the_diagnostic_args_stay_bounded_when_the_echo_is_already_at_the_cap() {
    // The two guards compose rather than fight: the field type bounds the
    // value to MAX_ECHO + a marker, and `ArgValue::text` bounds the arg to
    // MAX_ECHO. So the arg is the marker-free head — which is the right wire
    // value, since a consumer re-renders args through its own catalog and has
    // no use for the engine's truncation marker.
    let err = CoreError::Located {
        what: "definitions",
        path: Echo::from("p".repeat(400)),
        key: None,
        line: 0,
        column: 0,
        message: Echo::from("m".repeat(400)),
    };
    let diag = err.to_diagnostic();
    assert_eq!(diag.args.get("detail"), Some(&"m".repeat(MAX_ECHO).into()));
    assert_eq!(diag.args.get("path"), Some(&"p".repeat(MAX_ECHO).into()));
}

#[test]
fn an_item_fault_carries_its_key_and_no_location() {
    let err = CoreError::Located {
        what: "template",
        path: Echo::from("sections.body.items[0]"),
        key: Some(Echo::from("styleNames")),
        line: 0,
        column: 0,
        message: Echo::from("unknown field `styleNames`"),
    };
    let diag = err.to_diagnostic();
    assert_eq!(diag.path.as_deref(), Some("sections.body.items[0]"));
    assert_eq!(diag.args.get("key"), Some(&"styleNames".into()));
    assert!(!diag.args.contains_key("line"));
    assert!(!diag.args.contains_key("column"));
}

#[test]
fn the_size_refusal_quotes_none_of_the_input() {
    // A refusal must not echo a document nobody vetted. The rendered message
    // is two numbers and the artifact name — the marker below is in the
    // input and must not reach the message.
    let marker = "SECRET-\u{1b}]0;pwned\u{7}";
    let oversize = format!("{marker}{}", "#".repeat(crate::MAX_INPUT_BYTES));
    let err = crate::parse_template(&oversize).expect_err("over");
    let rendered = err.to_string();
    assert!(!rendered.contains("SECRET"), "message: {rendered}");
    assert!(!rendered.contains('\u{1b}'), "message: {rendered}");
    assert!(rendered.contains("template"));
    // …and the same holds through the diagnostic the GUI reads.
    let diag = err.to_diagnostic();
    assert_eq!(diag.code, "parse_error");
    let args = format!("{diag:?}");
    assert!(!args.contains("SECRET"), "diagnostic: {args}");
}
