//! What a schema diagnostic holds: every arg with its exact value, the order
//! of the diagnostics, and a hostile params key stripped and clipped.

use super::*;

/// Every diagnostic of a template that binds nothing, as `[code, args]`.
fn reported(defs: &Definitions, params: Option<serde_json::Value>) -> Vec<serde_json::Value> {
    let template = tpl("      - type: text\n        text: static\n");
    validate(Some(defs), &template, params.as_ref())
        .iter()
        .map(|d| json!([d.code.as_str(), d.args]))
        .collect()
}

#[test]
fn every_params_diagnostic_carries_its_exact_args_in_order() {
    let found = reported(
        &sdefs(),
        Some(json!({
            "count": 0,
            "extra": true,
            "items": [{ "name": 7 }, {}, {}, {}],
            "paid": "yes",
            "rate": 1.5,
            "receipt": { "number": "12345678901", "status": "paid" }
        })),
    );
    let low = "below minimum";
    let high = "above maximum";
    assert_eq!(
        found,
        vec![
            json!(["params_out_of_range", { "key": "count", "value": 0.0, "relation": low, "limit": 1.0 }]),
            json!(["params_unknown_key", { "key": "extra" }]),
            json!(["params_length_out_of_range", { "key": "items", "kind": "items", "count": 4.0, "relation": high, "limit": 3.0 }]),
            json!(["params_type_mismatch", { "key": "items[0].name", "expected": "string", "actual": "number" }]),
            json!(["params_type_mismatch", { "key": "paid", "expected": "boolean", "actual": "string" }]),
            json!(["params_out_of_range", { "key": "rate", "value": 1.5, "relation": high, "limit": 1.0 }]),
            json!(["params_length_out_of_range", { "key": "receipt.number", "kind": "length", "count": 11.0, "relation": high, "limit": 10.0 }]),
            json!(["params_enum_mismatch", { "key": "receipt.status" }]),
        ]
    );
    assert_eq!(
        reported(&sdefs(), Some(json!({}))),
        vec![json!(["params_missing_required", { "key": "receipt" }])]
    );
}

#[test]
fn every_definitions_diagnostic_carries_its_exact_args() {
    let defs = parse_definitions(
        r#"
type: object
properties:
  code: { type: string, format: currency }
  rank: { type: integer, enum: [{ value: 1, label: first }] }
"#,
    )
    .expect("defs");
    assert_eq!(
        reported(&defs, None),
        vec![
            json!(["definitions_format_ignored", { "key": "code", "format": "currency", "type": "string" }]),
            json!(["definitions_enum_labels_ignored", { "key": "rank", "type": "number" }]),
        ]
    );
}

#[test]
fn a_hostile_params_key_is_stripped_then_clipped_without_a_marker() {
    // An escape sequence, a line feed and a right-to-left override, then 300
    // characters: the arg keeps the first 200 that are safe to show, and no
    // `…`, which would be the engine's own text inside a value.
    let key = format!("\u{1b}[31m\n\u{202e}{}", "k".repeat(300));
    let found = reported(
        &sdefs(),
        Some(json!({ "receipt": { "number": "R-1" }, (key): 1 })),
    );
    let shown = format!("[31m{}", "k".repeat(196));
    assert_eq!(found, vec![json!(["params_unknown_key", { "key": shown }])]);
}
