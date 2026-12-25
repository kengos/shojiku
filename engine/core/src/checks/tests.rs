//! The checks through their two entry points, the findings compared whole
//! and in order, and the one helper branch neither can reach (a `null` never
//! gets to `json_type`: the blank skip catches it first).

use super::{Bound, Counted, Finding, check_definitions, check_params, json_type};
use crate::definitions::{Definitions, FieldType, SchemaType};
use crate::parse_definitions;
use serde_json::json;

#[test]
fn json_type_names_every_value_kind() {
    assert_eq!(json_type(&serde_json::Value::Null), "null");
    assert_eq!(json_type(&json!(true)), "boolean");
    assert_eq!(json_type(&json!(1.5)), "number");
    assert_eq!(json_type(&json!("s")), "string");
    assert_eq!(json_type(&json!([1])), "array");
    assert_eq!(json_type(&json!({})), "object");
}

fn definitions(yaml: &str) -> Definitions {
    parse_definitions(yaml).expect("definitions")
}

#[test]
fn the_definitions_check_reports_ignored_formats_and_labels_in_key_order() {
    let defs = definitions(
        r#"
type: object
properties:
  rows:
    type: array
    items:
      type: object
      properties:
        at: { type: number, format: date-time }
  due:
    type: string
    format: date
    enum: [{ value: "2026-01-01", label: first }]
  hint: { type: string, format: person-name }
"#,
    );
    let mut found = Vec::new();
    check_definitions(&defs, &mut |finding| found.push(finding));
    assert_eq!(
        found,
        vec![
            Finding::EnumLabelsIgnored {
                key: "due".into(),
                field_type: FieldType::Date,
            },
            Finding::FormatIgnored {
                key: "rows.at".into(),
                format: "date-time".into(),
                schema_type: SchemaType::Number,
            },
        ]
    );
}

#[test]
fn the_params_check_reports_every_kind_missing_keys_first() {
    let defs = definitions(
        r#"
type: object
required: [absent]
properties:
  absent: { type: string }
  a: { type: string, minLength: 3 }
  b: { type: string, enum: [x, y] }
  c: { type: integer, maximum: 9 }
  d: { type: number, minimum: 0.5 }
  e:
    type: array
    maxItems: 1
    items: { type: boolean }
"#,
    );
    let params = json!({
        "a": "領収",
        "b": "z",
        "c": 10,
        "d": 0.25,
        "e": [true, "no"],
        "f": { "never": "entered" },
    });
    let mut found = Vec::new();
    check_params(&defs, &params, &mut |finding| found.push(finding));
    assert_eq!(
        found,
        vec![
            Finding::MissingRequired {
                key: "absent".into(),
            },
            Finding::LengthOutOfRange {
                key: "a".into(),
                counted: Counted::Characters,
                count: 2,
                bound: Bound::Minimum,
                limit: 3,
            },
            Finding::EnumMismatch { key: "b".into() },
            Finding::OutOfRange {
                key: "c".into(),
                value: 10.0,
                bound: Bound::Maximum,
                limit: 9.0,
            },
            Finding::OutOfRange {
                key: "d".into(),
                value: 0.25,
                bound: Bound::Minimum,
                limit: 0.5,
            },
            Finding::LengthOutOfRange {
                key: "e".into(),
                counted: Counted::Items,
                count: 2,
                bound: Bound::Maximum,
                limit: 1,
            },
            Finding::TypeMismatch {
                key: "e[1]".into(),
                expected: SchemaType::Boolean,
                actual: "string",
            },
            Finding::UnknownKey { key: "f".into() },
        ]
    );
}

#[test]
fn a_value_exactly_at_a_bound_is_inside_it() {
    let defs = definitions(
        r#"
type: object
properties:
  text: { type: string, minLength: 2, maxLength: 2 }
  number: { type: number, minimum: 1.5, maximum: 1.5 }
  list: { type: array, minItems: 1, maxItems: 1 }
"#,
    );
    let mut found = Vec::new();
    check_params(
        &defs,
        &json!({ "text": "ab", "number": 1.5, "list": [1] }),
        &mut |finding| found.push(finding),
    );
    assert_eq!(found, vec![]);
}

#[test]
fn a_finding_keeps_the_key_as_the_document_spells_it() {
    // Bounding and sanitizing belong to whoever shows the key: a clip here
    // would add its own marker to a diagnostic's arg.
    let key = format!("\u{1b}[31m{}", "k".repeat(300));
    let mut found = Vec::new();
    check_params(
        &definitions("type: object\nproperties: {}\n"),
        &json!({ (key.clone()): 1 }),
        &mut |finding| found.push(finding),
    );
    assert_eq!(found, vec![Finding::UnknownKey { key }]);
}

#[test]
fn an_integer_is_any_whole_number_a_signed_or_an_unsigned_64_bit_one_holds() {
    let defs = definitions("type: object\nproperties:\n  n: { type: integer }\n");
    let found = |value: serde_json::Value| {
        let mut found = Vec::new();
        check_params(&defs, &json!({ "n": value }), &mut |finding| {
            found.push(finding)
        });
        found
    };
    assert_eq!(found(json!(i64::MIN)), vec![]);
    assert_eq!(found(json!(-1)), vec![]);
    assert_eq!(found(json!(u64::MAX)), vec![]);
    assert_eq!(
        found(json!(1.0)),
        vec![Finding::TypeMismatch {
            key: "n".into(),
            expected: SchemaType::Integer,
            actual: "number",
        }]
    );
}
