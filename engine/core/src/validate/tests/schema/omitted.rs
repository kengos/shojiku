//! The limit on the definitions diagnostics and the one on the params
//! diagnostics: what is listed, and the one diagnostic that counts the rest.

use super::*;

/// Every diagnostic of params whose `count` rows each miss one required key,
/// as `[code, severity, args, message]`.
fn reported(count: usize) -> Vec<serde_json::Value> {
    let defs = parse_definitions(
        r#"
type: object
properties:
  rows:
    type: array
    items:
      type: object
      required: [name]
      properties:
        name: { type: string }
"#,
    )
    .expect("defs");
    let template = tpl("      - type: text\n        text: static\n");
    let params = json!({ "rows": vec![json!({}); count] });
    records(&validate(Some(&defs), &template, Some(&params)))
}

fn records(diags: &Diagnostics) -> Vec<serde_json::Value> {
    diags
        .iter()
        .map(|d| json!([d.code.as_str(), d.severity, d.args, d.message]))
        .collect()
}

fn missing(row: usize) -> serde_json::Value {
    let key = format!("rows[{row}].name");
    json!([
        "params_missing_required",
        "warning",
        { "key": key },
        format!("params do not contain required key `{key}`"),
    ])
}

#[test]
fn a_thousand_problems_are_all_listed() {
    let expected: Vec<_> = (0..1000).map(missing).collect();
    assert_eq!(reported(1000), expected);
}

#[test]
fn past_a_thousand_one_diagnostic_counts_the_rest() {
    for (found, count, message) in [
        (1001, 1.0, "1 more problems in params are not listed"),
        (4000, 3000.0, "3000 more problems in params are not listed"),
    ] {
        let mut expected: Vec<_> = (0..1000).map(missing).collect();
        expected.push(json!(["params_findings_omitted", "warning", { "count": count }, message]));
        assert_eq!(reported(found), expected);
    }
}

#[test]
fn the_count_is_of_what_was_found_not_of_what_is_listed() {
    // An arg holds 200 characters, so these keys read the same and their
    // diagnostics are listed as one.
    let shown = "k".repeat(200);
    let params: serde_json::Map<_, _> = (0..1500)
        .map(|i| (format!("{shown}{i}"), json!(1)))
        .collect();
    let defs =
        parse_definitions("type: object\nproperties: { a: { type: string } }\n").expect("defs");
    let template = tpl("      - type: text\n        text: static\n");
    assert_eq!(
        records(&validate(Some(&defs), &template, Some(&params.into()))),
        vec![
            json!([
                "params_unknown_key",
                "warning",
                { "key": shown },
                format!("params key `{shown}` is not declared in definitions"),
            ]),
            json!([
                "params_findings_omitted",
                "warning",
                { "count": 500.0 },
                "500 more problems in params are not listed",
            ]),
        ]
    );
}

/// Definitions of a required text for each of `names`, whose `format` does not
/// apply.
fn formatted(names: &[String]) -> Definitions {
    let fields: Vec<String> = names
        .iter()
        .map(|name| format!("  {name}: {{ type: string, format: currency }}\n"))
        .collect();
    let yaml = format!(
        "type: object\nrequired: [{}]\nproperties:\n{}",
        names.join(", "),
        fields.concat()
    );
    parse_definitions(&yaml).expect("defs")
}

fn ignored(key: &str) -> serde_json::Value {
    json!([
        "definitions_format_ignored",
        "warning",
        { "key": key, "format": "currency", "type": "string" },
        format!("`{key}`: format `currency` does not apply to type `string`; treated as plain string"),
    ])
}

fn absent(key: &str) -> serde_json::Value {
    json!([
        "params_missing_required",
        "warning",
        { "key": key },
        format!("params do not contain required key `{key}`"),
    ])
}

fn omitted(code: &str, subject: &str, count: u32) -> serde_json::Value {
    json!([
        code,
        "warning",
        { "count": f64::from(count) },
        format!("{count} more problems in {subject} are not listed"),
    ])
}

#[test]
fn each_document_has_its_thousand_and_its_own_count_after_it() {
    let template = tpl("      - type: text\n        text: static\n");
    for (count, rest) in [(1000, 0), (1001, 1), (1500, 500)] {
        let names: Vec<String> = (0..count).map(|i| format!("f{i:04}")).collect();
        let mut expected: Vec<_> = names[..1000].iter().map(|name| ignored(name)).collect();
        if rest > 0 {
            expected.push(omitted("definitions_findings_omitted", "definitions", rest));
        }
        expected.extend(names[..1000].iter().map(|name| absent(name)));
        if rest > 0 {
            expected.push(omitted("params_findings_omitted", "params", rest));
        }
        let found = validate(Some(&formatted(&names)), &template, Some(&json!({})));
        assert_eq!(records(&found), expected);
    }
}

#[test]
fn the_count_of_definitions_is_of_what_was_found_not_of_what_is_listed() {
    // Keys equal in their first 200 characters, which is what an arg holds.
    let shown = "k".repeat(200);
    let names: Vec<String> = (0..1500).map(|i| format!("{shown}{i:04}")).collect();
    let template = tpl("      - type: text\n        text: static\n");
    assert_eq!(
        records(&validate(Some(&formatted(&names)), &template, None)),
        vec![
            ignored(&shown),
            omitted("definitions_findings_omitted", "definitions", 500),
        ]
    );
}
