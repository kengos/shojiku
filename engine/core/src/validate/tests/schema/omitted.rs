//! The limit on the params diagnostics: what is listed, and the one
//! diagnostic that counts the rest.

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
