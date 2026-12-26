//! The limit on the diagnostics of one layout: which are listed, in which
//! order, and the one diagnostic that counts the rest. `unaffected` covers
//! what must not change when there are more than the limit: the pages, the
//! errors, and a measure pass staying unheard.

mod unaffected;

use crate::common::*;

/// A flow body over `items` (YAML indented to the item level).
fn flow_body(items: &str) -> String {
    format!(
        r#"
page: {{ margin: 0 }}
defaults: {{ style: {{ fontFamily: biz-ud-gothic, fontSize: 10, lineHeight: 1.0 }} }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 300, h: 600 }}
    items:
{items}"#
    )
}

/// Every diagnostic as `[code, severity, path, message]`.
fn records(diags: &Diagnostics) -> Vec<Value> {
    diags
        .iter()
        .map(|d| json!([d.code.as_str(), d.severity, d.path, d.message]))
        .collect()
}

/// What a layout of `items` reports, as [`records`] writes it.
fn reported(items: &str, params: Value) -> Vec<Value> {
    records(&run(&flow_body(items), params).1)
}

/// The diagnostic that counts the rest, as [`records`] writes it.
fn omitted(count: usize) -> Value {
    json!([
        "layout_findings_omitted",
        "warning",
        null,
        format!(
            "layout reported at most the first 1000 errors and 1000 warnings, and found {count} more"
        ),
    ])
}

fn missing(path: &str, key: usize) -> Value {
    json!([
        "missing_data",
        "warning",
        path,
        format!("params do not contain `k{key}`"),
    ])
}

fn all_missing(path: &str, count: usize) -> Vec<Value> {
    (0..count).map(|key| missing(path, key)).collect()
}

fn not_an_array(item: usize) -> Value {
    json!([
        "not_an_array",
        "error",
        format!("sections.body.items[{item}]"),
        "`word` is not an array",
    ])
}

/// `count` interpolations of one string, `{k0}{k1}…`.
fn keys(count: usize) -> String {
    (0..count).map(|i| format!("{{k{i}}}")).collect()
}

/// A text item with `count` keys that params do not contain. It draws `x`.
fn text_missing(count: usize) -> String {
    format!(
        "      - {{ type: text, box: {{ w: 100 }}, text: \"x{}\" }}\n",
        keys(count)
    )
}

/// A list bound to a string: one error.
const NOT_AN_ARRAY: &str = "      - { type: list, box: { w: 100, h: 10 }, data: { key: word } }\n";

const ITEM: &str = "sections.body.items[0]";

#[test]
fn a_key_missing_in_every_card_is_listed_once() {
    let items = concat!(
        "      - type: repeat_flow\n",
        "        data: { key: rows }\n",
        "        item: { items: [{ type: text, text: \"{k0}\" }] }\n",
    );
    assert_eq!(
        reported(items, json!({ "rows": [{}, {}, {}] })),
        [json!([
            "missing_data",
            "warning",
            "sections.body.items[0].item.items[0]",
            "params do not contain `k0`",
        ])]
    );
}

#[test]
fn a_thousand_warnings_are_all_listed() {
    assert_eq!(
        reported(&text_missing(1000), json!({})),
        all_missing(ITEM, 1000)
    );
}

#[test]
fn past_a_thousand_warnings_one_diagnostic_counts_the_rest() {
    for (found, count) in [(1001, 1), (3000, 2000)] {
        let mut expected = all_missing(ITEM, 1000);
        expected.push(omitted(count));
        assert_eq!(reported(&text_missing(found), json!({})), expected);
    }
}

#[test]
fn the_counting_diagnostic_carries_the_limit_and_the_count() {
    let (_, diags) = run(&flow_body(&text_missing(1234)), json!({}));
    let last = diags.iter().last().expect("a diagnostic");
    assert_eq!(
        json!([last.code.as_str(), last.category, last.args]),
        json!(["layout_findings_omitted", "limits", { "max": 1000.0, "count": 234.0 }])
    );
}

#[test]
fn errors_and_warnings_are_limited_apart() {
    let params = json!({ "word": "a" });
    // 1,001 warnings, then 1,000 errors: every error is listed.
    let items = format!("{}{}", text_missing(1001), NOT_AN_ARRAY.repeat(1000));
    let mut expected = all_missing(ITEM, 1000);
    expected.extend((1..=1000).map(not_an_array));
    expected.push(omitted(1));
    assert_eq!(reported(&items, params.clone()), expected);
    // One more error than the limit, then warnings: every warning is listed.
    let items = format!("{}{}", NOT_AN_ARRAY.repeat(1001), text_missing(1000));
    let mut expected: Vec<_> = (0..1000).map(not_an_array).collect();
    expected.extend(all_missing("sections.body.items[1001]", 1000));
    expected.push(omitted(1));
    assert_eq!(reported(&items, params), expected);
}

#[test]
fn a_finding_that_is_not_listed_counts_each_time_it_is_found() {
    // The first 1,000 keys are listed once for the three cards; the last one
    // is past the limit in each card.
    let items = format!(
        "      - type: repeat_flow\n        data: {{ key: rows }}\n        item: {{ items: [{{ type: text, text: \"{}\" }}] }}\n",
        keys(1001)
    );
    let listed = reported(&items, json!({ "rows": [{}, {}, {}] }));
    assert_eq!(listed.len(), 1001);
    assert_eq!(listed[1000], omitted(3));
}

#[test]
fn unsupported_notes_of_one_value_are_limited_too() {
    let notes: String = (0..1001).map(|i| format!("［＃注{i}］")).collect();
    let items = concat!(
        "      - type: char_grid\n",
        "        data: { key: value }\n",
        "        markup: aozora\n",
        "        grid: { charsPerLine: 30, lines: 60, cellSize: 10 }\n",
    );
    let mut expected: Vec<_> = (0..1000)
        .map(|i| {
            json!([
                "aozora_note_ignored",
                "warning",
                ITEM,
                format!("aozora note `注{i}` is not one the engine acts on; it renders literally"),
            ])
        })
        .collect();
    expected.push(omitted(1));
    assert_eq!(
        reported(items, json!({ "value": format!("あ{notes}") })),
        expected
    );
}

#[test]
fn the_counting_diagnostic_follows_what_the_whole_document_reports() {
    // `page_margin_too_large` is reported before the items and names none.
    let yaml = flow_body(&text_missing(1000)).replace(
        "page: { margin: 0 }",
        "page: { size: A4, margin: { left: 400, right: 400 } }",
    );
    let listed = records(&run(&yaml, json!({})).1);
    assert_eq!(listed.len(), 1001);
    assert_eq!(listed[0][0], "page_margin_too_large");
    assert_eq!(listed[0][2], Value::Null);
    assert_eq!(listed[1..1000], all_missing(ITEM, 999));
    assert_eq!(listed[1000], omitted(1));
}
