//! What a host shows of each kind of refusal, from the parse entry points: the
//! whole diagnostic, and the one-line text a render fails with.

use super::*;
use crate::{parse_definitions, parse_params, parse_template};
use serde_json::{Value, json};

/// The text of a refusal, and its diagnostic as `[code, severity, path, args,
/// message]`.
fn refusal<T>(result: Result<T, CoreError>) -> (String, Value) {
    let err = result.err().expect("refused");
    let diag = err.to_diagnostic();
    let shown = json!([
        diag.code.as_str(),
        diag.severity,
        diag.path,
        diag.args,
        diag.message
    ]);
    (err.to_string(), shown)
}

/// 1,002 events and 100 aliases of them: the 100th goes over 100,000.
fn too_many_alias_events() -> String {
    let ones = vec!["1"; 1000].join(", ");
    format!("a: &a [{ones}]\nb: [{}]\n", vec!["*a"; 100].join(", "))
}

/// 1 MiB of text and 16 aliases of it: the 15th goes over 16 MiB, with the
/// keys and the anchored text itself.
fn too_much_text() -> String {
    format!(
        "a: &a {}\nb: [{}]\n",
        "x".repeat(1_048_576),
        vec!["*a"; 16].join(", ")
    )
}

/// Definitions of one `enum` of 257 values.
fn too_many_enum_values() -> String {
    format!(
        "type: object\nproperties:\n  n: {{ type: integer, enum: [{}] }}\n",
        vec!["1"; 257].join(", ")
    )
}

#[test]
fn an_error_over_a_limit_says_which_its_value_and_what_was_counted() {
    let big = " ".repeat(16_777_217);
    for (result, expected) in [
        (
            parse_params(&big).map(|_| ()),
            (Limit::InputBytes, 16_777_216, Some(16_777_217)),
        ),
        (
            parse_params(&too_many_alias_events()).map(|_| ()),
            (Limit::AliasEvents, 100_000, None),
        ),
        (
            parse_params(&too_much_text()).map(|_| ()),
            (Limit::TextBytes, 16_777_216, None),
        ),
        (
            parse_definitions(&too_many_enum_values()).map(|_| ()),
            (Limit::EnumValues, 256, Some(257)),
        ),
    ] {
        let Err(CoreError::OverLimit {
            limit, most, given, ..
        }) = result
        else {
            panic!("{result:?}")
        };
        assert_eq!((limit, most, given), expected);
    }
}

#[test]
fn the_one_line_text_is_the_one_docdefs_writes_with_the_setting_after_a_limit() {
    fn text<T, E: std::fmt::Display>(result: Result<T, E>) -> String {
        result.err().expect("refused").to_string()
    }
    let big = " ".repeat(16_777_217);
    let enum_values = too_many_enum_values();
    for input in ["a: {b", "a:\n  b: .nan\n", "o:\n  a: 1\n  a: 2\n"] {
        assert_eq!(
            text(parse_params(input)),
            text(docdefs::parse_params(input))
        );
        assert_eq!(
            text(parse_definitions(input)),
            text(docdefs::parse_definitions(input))
        );
    }
    let with = |text: String, key: &str| format!("{text} (`{key}`)");
    assert_eq!(
        text(parse_params(&big)),
        with(text(docdefs::parse_params(&big)), "maxParamsBytes")
    );
    // A limit with a path.
    assert_eq!(
        text(parse_definitions(&enum_values)),
        with(
            text(docdefs::parse_definitions(&enum_values)),
            "maxSchemaEnumValues"
        )
    );
}

#[test]
fn a_document_that_is_not_yaml_names_itself_and_its_line() {
    let detail = "unclosed bracket '{' at line 1, column 4";
    let text = format!("failed to parse YAML/JSON: {detail}");
    for (what, refused) in [
        ("template", refusal(parse_template("a: {b"))),
        ("definitions", refusal(parse_definitions("a: {b"))),
        ("params", refusal(parse_params("a: {b"))),
    ] {
        let diagnostic = json!([
            "parse_error",
            "error",
            null,
            { "what": what, "path": "", "detail": detail, "line": 1.0, "column": 4.0 },
            format!("failed to parse {what} at ``: {detail}"),
        ]);
        assert_eq!(refused, (text.clone(), diagnostic));
    }
}

#[test]
fn an_input_over_the_size_limit_has_no_place() {
    let input = " ".repeat(16_777_217);
    let detail = "the input is 16777217 bytes, over the 16777216-byte input cap";
    for (what, setting, refused) in [
        (
            "template",
            "maxTemplateBytes",
            refusal(parse_template(&input)),
        ),
        (
            "definitions",
            "maxDefinitionsBytes",
            refusal(parse_definitions(&input)),
        ),
        ("params", "maxParamsBytes", refusal(parse_params(&input))),
    ] {
        let diagnostic = json!([
            "parse_error",
            "error",
            null,
            { "what": what, "path": "", "detail": detail, "max": 16_777_216.0, "setting": setting },
            format!("failed to parse {what} at ``: {detail}"),
        ]);
        let text = format!("{what} is over a limit: {detail} (`{setting}`)");
        assert_eq!(refused, (text, diagnostic));
    }
}

#[test]
fn a_limit_on_the_whole_document_has_a_line_and_no_path() {
    for (input, setting, max, (line, column), detail) in [
        (
            too_many_alias_events(),
            "maxInputAliasEvents",
            100_000.0,
            (2.0, 401.0),
            "alias replay limit exceeded: total_replayed_events=100001 > 100000 at line 1, \
             column 2411 (defined at line 1, column 7) (used at line 2, column 401)",
        ),
        (
            too_much_text(),
            "maxParamsBytes",
            16_777_216.0,
            (2.0, 61.0),
            "the text of the document, aliases expanded, is over 16777216 bytes in all at line 2, column 61",
        ),
    ] {
        assert_eq!(
            refusal(parse_params(&input)),
            (
                format!("params is over a limit: {detail} (`{setting}`)"),
                json!([
                    "parse_error",
                    "error",
                    null,
                    {
                        "what": "params",
                        "path": "",
                        "detail": detail,
                        "line": line,
                        "column": column,
                        "max": max,
                        "setting": setting,
                    },
                    format!("failed to parse params at ``: {detail}"),
                ])
            )
        );
    }
}

#[test]
fn a_limit_on_nesting_names_the_node_and_no_setting() {
    let input = format!("{{\"a\": {}}}", "[".repeat(120) + &"]".repeat(120));
    let refused = crate::testing::on_a_deep_document_stack(move || refusal(parse_params(&input)));
    // An echo is 200 characters and a marker; an argument has no marker.
    let path = format!("a{}[", "[0]".repeat(66));
    let detail = "the document nests deeper than 120 levels";
    assert_eq!(
        refused,
        (
            format!("params is over a limit at `{path}…`: {detail}"),
            json!([
                "parse_error",
                "error",
                format!("{path}…"),
                { "what": "params", "path": path, "detail": detail, "line": 1.0, "column": 126.0 },
                format!("failed to parse params at `{path}`: {detail}"),
            ])
        )
    );
}

#[test]
fn a_limit_of_definitions_names_the_field() {
    let input = too_many_enum_values();
    let detail = "`enum` lists more than 256 values";
    assert_eq!(
        refusal(parse_definitions(&input)),
        (
            format!(
                "definitions is over a limit at `properties.n`: {detail} (`maxSchemaEnumValues`)"
            ),
            json!([
                "parse_error",
                "error",
                "properties.n",
                {
                    "what": "definitions",
                    "path": "properties.n",
                    "detail": detail,
                    "max": 256.0,
                    "setting": "maxSchemaEnumValues",
                },
                format!("failed to parse definitions at `properties.n`: {detail}"),
            ])
        )
    );
}

#[test]
fn a_number_that_is_not_finite_names_its_place() {
    let detail = "the number `NaN` is not finite; NaN and infinity are not allowed";
    for (what, refused) in [
        ("template", refusal(parse_template("a:\n  b: .nan\n"))),
        ("definitions", refusal(parse_definitions("a:\n  b: .nan\n"))),
        ("params", refusal(parse_params("a:\n  b: .nan\n"))),
    ] {
        assert_eq!(
            refused,
            (
                format!("failed to parse {what} at `a.b`: {detail}"),
                json!([
                    "non_finite_number",
                    "error",
                    "a.b",
                    { "what": what, "path": "a.b", "line": 2.0, "column": 6.0 },
                    format!("{what} contains non-finite numbers (NaN/Infinity), which are not allowed"),
                ])
            )
        );
    }
}

#[test]
fn a_mistake_at_one_place_names_it() {
    let detail = "the key `a` appears twice in one mapping";
    assert_eq!(
        refusal(parse_params("o:\n  a: 1\n  a: 2\n")),
        (
            format!("failed to parse params at `o`: {detail}"),
            json!([
                "parse_error",
                "error",
                "o",
                { "what": "params", "path": "o", "detail": detail, "line": 3.0, "column": 3.0 },
                format!("failed to parse params at `o`: {detail}"),
            ])
        )
    );
}

#[test]
fn a_labeled_enum_entry_without_its_label_in_an_aliased_list_says_its_line() {
    let input = "type: object\nproperties:\n  status:\n    type: string\n    example: &entries\n      - draft\n      - value: sent\n    enum: *entries\n";
    let detail = "properties.status.enum[1]: missing field `label` at line 7, column 9 \
                  (defined at line 6, column 7) (used at line 8, column 11)";
    let text = format!("failed to parse definitions at `properties.status.enum[1]`: {detail}");
    assert_eq!(
        refusal(parse_definitions(input)),
        (
            text.clone(),
            json!([
                "parse_error",
                "error",
                "properties.status.enum[1]",
                {
                    "what": "definitions",
                    "path": "properties.status.enum[1]",
                    "detail": detail,
                    "line": 8.0,
                    "column": 11.0,
                },
                text,
            ])
        )
    );
}

#[test]
fn a_size_a_host_compared_before_the_read_is_refused_as_the_parse_refuses_it() {
    let input = " ".repeat(16_777_217);
    for (document, parsed) in [
        (Input::Template, parse_template(&input).map(|_| ())),
        (Input::Definitions, parse_definitions(&input).map(|_| ())),
        (Input::Params, parse_params(&input).map(|_| ())),
    ] {
        let compared = CoreError::too_large(document, Some(16_777_217), 16_777_216);
        let parsed = parsed.expect_err("over the size limit");
        assert_eq!(format!("{compared:?}"), format!("{parsed:?}"));
    }
}

#[test]
fn a_stream_over_the_size_limit_gives_no_size() {
    let detail = "the input is over the 10-byte input cap";
    let refused: Result<(), _> = Err(CoreError::too_large(Input::Params, None, 10));
    assert_eq!(
        refusal(refused),
        (
            format!("params is over a limit: {detail} (`maxParamsBytes`)"),
            json!([
                "parse_error",
                "error",
                null,
                { "what": "params", "path": "", "detail": detail, "max": 10.0, "setting": "maxParamsBytes" },
                format!("failed to parse params at ``: {detail}"),
            ])
        )
    );
}
