//! One case per place that reports a diagnostic for each authored key or
//! item: 1,001 of them give the first 1,000 and a count of one.

use super::*;

/// Asserts that `template` reports `code` 1,000 times at the messages and
/// paths `expected` gives for each index, then the count of the one left.
fn assert_limited(
    definitions: Option<&Definitions>,
    template: &Template,
    expected: impl Fn(usize) -> serde_json::Value,
) {
    let mut records_expected: Vec<_> = (0..1000).map(expected).collect();
    records_expected.push(omitted(1));
    assert_eq!(
        records(&validate(definitions, template, None)),
        records_expected
    );
}

/// An array `rows` of objects with one field, and a field with one format.
fn row_defs() -> Definitions {
    parse_definitions(
        r#"
type: object
properties:
  day: { type: string, format: date, displayFormats: [{ id: ja }] }
  rows:
    type: array
    items: { type: object, properties: { name: { type: string } } }
"#,
    )
    .expect("defs")
}

fn unknown_in(path: &str, source: &str, i: usize) -> serde_json::Value {
    json!([
        "unknown_data_key",
        "error",
        path,
        format!("data key `k{i}` is not declared in {source}"),
    ])
}

#[test]
fn keys_of_a_text() {
    let template = tpl(&text_item(&keys("k", 1001)));
    assert_limited(Some(&row_defs()), &template, |i| {
        unknown_in(TEXT, "definitions", i)
    });
}

#[test]
fn keys_of_the_document_metadata() {
    let template = parse_template(&format!(
        "document: {{ title: \"{}\" }}\nsections:\n  body:\n    type: flow\n    items: []\n",
        keys("k", 1001)
    ))
    .expect("template");
    assert_limited(Some(&row_defs()), &template, |i| {
        unknown_in("document.title", "definitions", i)
    });
}

#[test]
fn keys_of_a_repeat_cell() {
    let template = tpl(&format!(
        r#"      - type: repeat
        data: {{ key: rows }}
        grid: {{ columns: 1, rows: 1 }}
        cell:
          items:
            - {{ type: text, text: "{}" }}
"#,
        keys("k", 1001)
    ));
    assert_limited(Some(&row_defs()), &template, |i| {
        unknown_in(
            "sections.body.items[0].cell.items[0]",
            "array group `rows`",
            i,
        )
    });
}

#[test]
fn keys_of_a_list_entry() {
    let template = tpl(&format!(
        "      - type: list\n        data: {{ key: rows }}\n        text: \"{}\"\n",
        keys("k", 1001)
    ));
    assert_limited(Some(&row_defs()), &template, |i| {
        unknown_in(TEXT, "array group `rows`", i)
    });
}

#[test]
fn keys_with_characters_an_interpolation_does_not_take() {
    let template = tpl(&text_item(&keys("あ", 1001)));
    assert_limited(None, &template, |i| charset(&format!("{{あ{i}}}")));
}

#[test]
fn formats_picked_for_a_declared_name() {
    let picks: String = (0..1001).map(|i| format!("{{d:f{i}}}")).collect();
    let template = tpl(&format!(
        "{}        bindings: {{ d: {{ key: day }} }}\n",
        text_item(&picks)
    ));
    assert_limited(Some(&row_defs()), &template, |i| {
        json!([
            "unknown_format",
            "error",
            "sections.body.items[0].bindings.d",
            format!("format `f{i}` is not declared for `day`"),
        ])
    });
}

#[test]
fn images_without_a_source() {
    let template = tpl(&"      - type: image\n        box: { w: 10, h: 10 }\n".repeat(1001));
    assert_limited(None, &template, |i| {
        json!([
            "image_source_missing",
            "error",
            format!("sections.body.items[{i}]"),
            "image items need `src` or `data`",
        ])
    });
}
