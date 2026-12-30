//! What an SVG leaves out: at most 1,000 distinct warnings for one SVG, the
//! last of them saying so when there are more, each reported once at a place
//! that uses the SVG, however many rows show it.

use super::*;

/// An SVG with `kinds` different warnings, `invalid gradient `x1` `v<n>``.
fn svg(kinds: usize) -> String {
    let gradients: String = (0..kinds)
        .map(|i| format!("<linearGradient id='g' x1='v{i}'/>"))
        .collect();
    format!("<svg viewBox='0 0 8 8'>{gradients}</svg>")
}

/// A table whose image column is bound to `photo` of each row of `items`.
fn table(rows: &[String]) -> (Template, Value) {
    let template = parse_template(
        r#"
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: table
        data: { key: items }
        columns: [{ data: { key: photo }, type: image }]
"#,
    )
    .expect("template");
    let rows: Vec<Value> = rows.iter().map(|svg| json!({ "photo": svg })).collect();
    (template, json!({ "items": rows }))
}

/// Every diagnostic as `code: message`.
fn reported((template, params): (Template, Value)) -> Vec<String> {
    let (_, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    diags
        .iter()
        .map(|d| format!("{}: {}", d.code.as_str(), d.message))
        .collect()
}

fn ignored(kinds: std::ops::Range<usize>) -> Vec<String> {
    kinds
        .map(|i| format!("svg_unsupported: image asset: invalid gradient `x1` `v{i}` ignored"))
        .collect()
}

const MORE: &str = "svg_unsupported: image asset: more problems in this image are not listed";

fn omitted(count: usize) -> String {
    format!(
        "asset_findings_omitted: image preparation reported at most the first 1000 errors \
         and 1000 warnings, and found {count} more"
    )
}

#[test]
fn a_thousand_kinds_of_warning_are_all_listed() {
    assert_eq!(reported(table(&[svg(1000)])), ignored(0..1000));
}

#[test]
fn past_a_thousand_kinds_the_last_warning_says_there_are_more() {
    let mut expected = ignored(0..999);
    expected.push(MORE.to_owned());
    for kinds in [1001, 1200] {
        assert_eq!(reported(table(&[svg(kinds)])), expected, "{kinds}");
    }
}

#[test]
fn a_repeated_warning_is_not_one_more_kind() {
    let twice = svg(1000).replace("</svg>", "<linearGradient id='g' x1='v0'/></svg>");
    assert_eq!(reported(table(&[twice])), ignored(0..1000));
}

#[test]
fn rows_that_show_one_svg_count_its_warnings_once() {
    let first = "<svg viewBox='0 0 8 8'><text/></svg>".to_owned();
    let mut expected =
        vec!["svg_unsupported: image asset: unsupported element <text> skipped".to_owned()];
    expected.extend(ignored(0..999));
    expected.push(omitted(1));
    let rows = [first, svg(1000), svg(1000), svg(1000)];
    assert_eq!(reported(table(&rows)), expected);
}

#[test]
fn an_svg_at_two_places_is_reported_and_counted_at_each() {
    let template = parse_template(
        r#"
sections:
  body:
    type: absolute
    items:
      - { type: image, box: { x: 0, y: 0, w: 9, h: 9 }, data: { key: a } }
      - { type: image, box: { x: 9, y: 0, w: 9, h: 9 }, data: { key: b } }
"#,
    )
    .expect("template");
    let mut expected = ignored(0..1000);
    expected.push(omitted(1000));
    let params = json!({ "a": svg(1000), "b": svg(1000) });
    assert_eq!(reported((template, params)), expected);
}

#[test]
fn two_svgs_at_one_place_are_each_reported() {
    let text = |name: &str| format!("<svg viewBox='0 0 8 8'><{name}/></svg>");
    assert_eq!(
        reported(table(&[text("text"), text("image"), text("text")])),
        [
            "svg_unsupported: image asset: unsupported element <text> skipped",
            "svg_unsupported: image asset: unsupported element <image> skipped",
        ]
    );
}

#[test]
fn an_svg_two_items_name_the_same_way_is_reported_at_the_first() {
    let template = parse_template(
        r#"
sections:
  body:
    type: absolute
    items:
      - { type: image, box: { x: 0, y: 0, w: 9, h: 9 }, src: "<svg viewBox='0 0 8 8'><text/></svg>" }
      - { type: image, box: { x: 9, y: 0, w: 9, h: 9 }, src: "<svg viewBox='0 0 8 8'><text/></svg>" }
"#,
    )
    .expect("template");
    assert_eq!(
        reported((template, json!({}))),
        ["svg_unsupported: image asset: unsupported element <text> skipped"]
    );
}
