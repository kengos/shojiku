//! What `validate_strings` lists of an input it refuses, one case for each kind
//! of refusal, and of definitions and params it reads and finds wrong.

use super::*;
use serde_json::{Value, json};

const DEFINITIONS: &str =
    "type: object\nrequired: [code]\nproperties: { code: { type: string } }\n";

/// Every diagnostic, as `[code, severity, path, args, message]`.
fn reported(definitions: Option<&str>, params: &str) -> Vec<Value> {
    validate_strings(definitions, SIMPLE, Some(params), &InputLimits::default())
        .iter()
        .map(|d| json!([d.code.as_str(), d.severity, d.path, d.args, d.message]))
        .collect()
}

/// [`reported`] of params alone, on a stack a document this deep needs in a
/// debug build.
fn reported_deep(params: &str) -> Vec<Value> {
    let params = params.to_string();
    std::thread::Builder::new()
        .stack_size(shojiku_core::yaml::DEEP_DOCUMENT_STACK)
        .spawn(move || reported(None, &params))
        .expect("spawn")
        .join()
        .expect("no panic")
}

#[test]
fn each_kind_of_refused_params_is_one_error() {
    let deep = format!("{}{}", "[".repeat(121), "]".repeat(121));
    let ones = vec!["1"; 1000].join(", ");
    let aliases = format!("a: &a [{ones}]\nb: [{}]\n", vec!["*a"; 100].join(", "));
    let big = " ".repeat(16_777_217);
    // A path past 200 characters ends in a marker, but not in an argument.
    let deep_arg = format!("{}[0", "[0]".repeat(66));
    let deep_path = format!("{deep_arg}…");
    for (params, path, shown, line, detail, setting) in [
        (
            "a: {b",
            None,
            "",
            Some((1.0, 4.0)),
            "unclosed bracket '{' at line 1, column 4",
            None,
        ),
        (
            big.as_str(),
            None,
            "",
            None,
            "the input is 16777217 bytes, over the 16777216-byte input cap",
            Some(("maxParamsBytes", 16_777_216.0)),
        ),
        (
            aliases.as_str(),
            None,
            "",
            Some((2.0, 401.0)),
            "alias replay limit exceeded: total_replayed_events=100001 > 100000 at line 1, \
             column 2411 (defined at line 1, column 7) (used at line 2, column 401)",
            Some(("maxInputAliasEvents", 100_000.0)),
        ),
        (
            deep.as_str(),
            Some(deep_path.as_str()),
            deep_arg.as_str(),
            Some((1.0, 121.0)),
            "the document nests deeper than 120 levels",
            None,
        ),
        (
            "a: 1\na: 2\n",
            Some("."),
            ".",
            Some((2.0, 1.0)),
            "the key `a` appears twice in one mapping",
            None,
        ),
    ] {
        let mut args = json!({ "what": "params", "path": shown, "detail": detail });
        if let Some((line, column)) = line {
            args["line"] = json!(line);
            args["column"] = json!(column);
        }
        if let Some((key, max)) = setting {
            args["max"] = json!(max);
            args["setting"] = json!(key);
        }
        assert_eq!(
            reported_deep(params),
            vec![json!([
                "parse_error",
                "error",
                path,
                args,
                format!("failed to parse params at `{shown}`: {detail}"),
            ])]
        );
    }
}

#[test]
fn params_with_a_number_that_is_not_finite_name_its_place() {
    assert_eq!(
        reported(None, "a: .inf\n"),
        vec![json!([
            "non_finite_number",
            "error",
            "a",
            { "what": "params", "path": "a", "line": 1.0, "column": 4.0 },
            "params contains non-finite numbers (NaN/Infinity), which are not allowed",
        ])]
    );
}

#[test]
fn params_that_are_no_object_are_checked_or_reported_when_definitions_are_given() {
    let missing = json!([
        "params_missing_required",
        "warning",
        null,
        { "key": "code" },
        "params do not contain required key `code`",
    ]);
    for (params, expected) in [
        ("{}", missing.clone()),
        ("null", missing.clone()),
        ("", missing),
        (
            "[]",
            json!([
                "params_not_object",
                "warning",
                null,
                { "actual": "array" },
                "params are not an object but array; nothing in them was checked against the definitions",
            ]),
        ),
    ] {
        assert_eq!(reported(Some(DEFINITIONS), params), vec![expected]);
        assert_eq!(reported(None, params), Vec::<Value>::new());
    }
}

/// Definitions of `count` texts, each with a `format` that does not apply.
fn with_problems(count: usize) -> String {
    let fields: Vec<String> = (0..count)
        .map(|i| format!("  f{i:04}: {{ type: string, format: currency }}\n"))
        .collect();
    format!("type: object\nproperties:\n{}", fields.concat())
}

#[test]
fn past_a_thousand_problems_of_definitions_one_warning_counts_the_rest() {
    let listed = |i: usize| {
        let key = format!("f{i:04}");
        json!([
            "definitions_format_ignored",
            "warning",
            null,
            { "key": key, "format": "currency", "type": "string" },
            format!("`{key}`: format `currency` does not apply to type `string`; treated as plain string"),
        ])
    };
    let mut expected: Vec<Value> = (0..1000).map(listed).collect();
    assert_eq!(reported(Some(&with_problems(1000)), "{}"), expected);
    expected.push(json!([
        "definitions_findings_omitted",
        "warning",
        null,
        { "count": 1.0 },
        "1 more problems in definitions are not listed",
    ]));
    assert_eq!(reported(Some(&with_problems(1001)), "{}"), expected);
}

#[test]
fn a_refused_render_says_what_was_over_or_wrong_in_one_line() {
    let big = " ".repeat(16_777_217);
    for (params, text) in [
        (
            "a: {b",
            "failed to parse YAML/JSON: unclosed bracket '{' at line 1, column 4",
        ),
        (
            big.as_str(),
            "params is over a limit: the input is 16777217 bytes, over the 16777216-byte input cap (`maxParamsBytes`)",
        ),
        (
            "a: .nan\n",
            "failed to parse params at `a`: the number `NaN` is not finite; NaN and infinity are not allowed",
        ),
    ] {
        let err = load_sources(None, SIMPLE, params, &InputLimits::default())
            .err()
            .expect("refused");
        assert_eq!(err.to_string(), text);
    }
}
