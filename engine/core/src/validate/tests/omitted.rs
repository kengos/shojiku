//! The limit on the template diagnostics: which are listed, in which order,
//! and the one diagnostic that counts the rest. Each place that reports one
//! diagnostic per authored key or item has its case in `every_place`.

mod every_place;

use super::*;

/// Every diagnostic as `[code, severity, path, message]`.
fn records(diags: &Diagnostics) -> Vec<serde_json::Value> {
    diags
        .iter()
        .map(|d| json!([d.code.as_str(), d.severity, d.path, d.message]))
        .collect()
}

/// The diagnostic that counts the rest, as [`records`] writes it.
fn omitted(count: usize) -> serde_json::Value {
    json!([
        "template_findings_omitted",
        "warning",
        null,
        format!(
            "validation reported at most the first 1000 errors and 1000 warnings \
             in the template, and found {count} more"
        ),
    ])
}

const TEXT: &str = "sections.body.items[0]";

fn unknown_key(key: &str) -> serde_json::Value {
    json!([
        "unknown_data_key",
        "error",
        TEXT,
        format!("data key `{key}` is not declared in definitions"),
    ])
}

fn charset(text: &str) -> serde_json::Value {
    json!([
        "interpolation_key_charset",
        "warning",
        TEXT,
        format!(
            "`{text}` prints literally: an interpolation key accepts only \
             A-Z a-z 0-9 _ . — declare a name under `bindings` to bind this key"
        ),
    ])
}

/// `count` interpolations of one string, `{<prefix>0}{<prefix>1}…`.
fn keys(prefix: &str, count: usize) -> String {
    (0..count).map(|i| format!("{{{prefix}{i}}}")).collect()
}

fn text_item(text: &str) -> String {
    format!("      - type: text\n        text: \"{text}\"\n")
}

fn small_defs() -> Definitions {
    parse_definitions("type: object\nproperties: { known: { type: string } }\n").expect("defs")
}

/// What validation reports of one text item under [`small_defs`].
fn reported(text: &str) -> Vec<serde_json::Value> {
    records(&validate(Some(&small_defs()), &tpl(&text_item(text)), None))
}

#[test]
fn a_thousand_errors_are_all_listed() {
    let expected: Vec<_> = (0..1000).map(|i| unknown_key(&format!("k{i}"))).collect();
    assert_eq!(reported(&keys("k", 1000)), expected);
}

#[test]
fn past_a_thousand_errors_one_diagnostic_counts_the_rest() {
    for (found, count) in [(1001, 1), (3000, 2000)] {
        let mut expected: Vec<_> = (0..1000).map(|i| unknown_key(&format!("k{i}"))).collect();
        expected.push(omitted(count));
        assert_eq!(reported(&keys("k", found)), expected);
    }
}

#[test]
fn the_counting_diagnostic_carries_the_limit_and_the_count() {
    let diags = validate(
        Some(&small_defs()),
        &tpl(&text_item(&keys("k", 1234))),
        None,
    );
    let last = diags.iter().last().expect("a diagnostic");
    assert_eq!(
        json!([last.code.as_str(), last.category, last.args]),
        json!(["template_findings_omitted", "limits", { "max": 1000.0, "count": 234.0 }])
    );
}

#[test]
fn a_repeated_finding_is_listed_once_and_not_counted() {
    assert_eq!(reported(&"{a}".repeat(5000)), vec![unknown_key("a")]);
}

#[test]
fn past_the_limit_only_findings_equal_to_a_listed_one_are_left_out_of_the_count() {
    // `k0` is listed. `k1000` is not, so both of its findings are counted.
    let text = format!("{}{{k0}}{{k1000}}", keys("k", 1001));
    let mut expected: Vec<_> = (0..1000).map(|i| unknown_key(&format!("k{i}"))).collect();
    expected.push(omitted(2));
    assert_eq!(reported(&text), expected);
}

#[test]
fn warnings_past_the_limit_leave_a_later_error_listed() {
    let template = tpl(&format!(
        "{}      - type: image\n        box: {{ w: 10, h: 10 }}\n",
        text_item(&keys("あ", 1500))
    ));
    let mut expected: Vec<_> = (0..1000).map(|i| charset(&format!("{{あ{i}}}"))).collect();
    expected.push(json!([
        "image_source_missing",
        "error",
        "sections.body.items[1]",
        "image items need `src` or `data`",
    ]));
    expected.push(omitted(500));
    let diags = validate(None, &template, None);
    assert!(diags.has_errors());
    assert_eq!(records(&diags), expected);
}

#[test]
fn errors_past_the_limit_leave_a_later_warning_listed() {
    let mut expected: Vec<_> = (0..1000).map(|i| unknown_key(&format!("k{i}"))).collect();
    expected.push(charset("{品}"));
    expected.push(omitted(500));
    assert_eq!(reported(&format!("{}{{品}}", keys("k", 1500))), expected);
}

#[test]
fn params_findings_do_not_use_up_the_limit_of_the_template() {
    let params: serde_json::Map<_, _> = (0..1000)
        .map(|i| (format!("p{i:04}"), json!("x")))
        .collect();
    // The charset warning is of the severity the params findings have.
    let template = tpl(&text_item("{gone:date}{品}"));
    let mut expected: Vec<_> = (0..1000)
        .map(|i| {
            json!([
                "params_unknown_key",
                "warning",
                null,
                format!("params key `p{i:04}` is not declared in definitions"),
            ])
        })
        .collect();
    expected.push(unknown_key("gone"));
    expected.push(charset("{品}"));
    let diags = validate(Some(&small_defs()), &template, Some(&params.into()));
    assert_eq!(records(&diags), expected);
}

#[test]
fn params_findings_that_read_the_same_are_listed_once() {
    // An arg holds 200 characters, so these keys read the same.
    let shown = "k".repeat(200);
    let params: serde_json::Map<_, _> = (0..3)
        .map(|i| (format!("{shown}{i}"), json!("x")))
        .collect();
    let template = tpl(&text_item("static"));
    let diags = validate(Some(&small_defs()), &template, Some(&params.into()));
    assert_eq!(
        records(&diags),
        vec![json!([
            "params_unknown_key",
            "warning",
            null,
            format!("params key `{shown}` is not declared in definitions"),
        ])]
    );
}
