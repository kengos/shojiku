//! The limit on what asset preparation reports: the first 1,000 errors and
//! the first 1,000 warnings, each distinct one once, with
//! `asset_findings_omitted` counting the rest.

use super::*;
use serde_json::Value;

/// A table with one image column bound to `photo` of each row of `items`.
fn template() -> Template {
    parse_template(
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
    .expect("template")
}

fn rows(photos: impl Iterator<Item = String>) -> Value {
    let rows: Vec<Value> = photos.map(|photo| json!({ "photo": photo })).collect();
    json!({ "items": rows })
}

/// What a host with no injected file gets reported, as
/// `(code, path, message)`.
fn reported(template: &Template, params: &Value) -> Vec<(String, Option<String>, String)> {
    let none = BTreeMap::new();
    let (_, diags) = prepare_assets_injected(
        template,
        params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        &none,
    );
    diags
        .iter()
        .map(|d| {
            (
                d.code.as_str().to_owned(),
                d.path.clone(),
                d.message.clone(),
            )
        })
        .collect()
}

const TABLE: &str = "sections.body.items[0]";

/// The warning for a row that names the file `<row>.png`.
fn unreadable(row: usize) -> (String, Option<String>, String) {
    (
        "invalid_image_data".to_owned(),
        Some(TABLE.to_owned()),
        format!("asset `{row}.png`: bundled asset `{row}.png` was not injected"),
    )
}

/// The error for a row that holds the URL `https://example.com/<row>`.
fn remote(row: usize) -> (String, Option<String>, String) {
    (
        "remote_asset_unsupported".to_owned(),
        Some(TABLE.to_owned()),
        format!(
            "remote image `https://example.com/{row}` is not fetched by the engine; \
             bundle the file with the template instead"
        ),
    )
}

fn omitted(count: usize) -> (String, Option<String>, String) {
    (
        "asset_findings_omitted".to_owned(),
        None,
        format!(
            "image preparation reported at most the first 1000 errors and 1000 warnings, \
             and found {count} more"
        ),
    )
}

#[test]
fn warnings_past_the_first_thousand_are_counted() {
    let params = rows((0..1001).map(|row| format!("{row}.png")));
    let mut expected: Vec<_> = (0..1000).map(unreadable).collect();
    expected.push(omitted(1));
    assert_eq!(reported(&template(), &params), expected);
}

#[test]
fn the_count_and_the_limit_are_arguments_of_a_warning() {
    let params = rows((0..1003).map(|row| format!("{row}.png")));
    let (_, diags) = prepare_assets(
        &template(),
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        Some(&temp_dir("omitted")),
    );
    let last = diags.iter().last().expect("a diagnostic");
    assert_eq!(
        serde_json::to_value(last).expect("json"),
        json!({
            "severity": "warning",
            "code": "asset_findings_omitted",
            "category": "limits",
            "args": { "max": 1000.0, "count": 3.0 },
            "message": omitted(3).2,
            "origin": last.origin,
        })
    );
}

#[test]
fn exactly_a_thousand_warnings_are_all_reported() {
    let params = rows((0..1000).map(|row| format!("{row}.png")));
    let expected: Vec<_> = (0..1000).map(unreadable).collect();
    assert_eq!(reported(&template(), &params), expected);
}

#[test]
fn a_problem_every_row_shares_is_reported_once() {
    let params = rows((0..1001).map(|_| "0.png".to_owned()));
    assert_eq!(reported(&template(), &params), [unreadable(0)]);
}

#[test]
fn errors_and_warnings_have_a_limit_each() {
    let params = rows(
        (0..1001).flat_map(|row| [format!("{row}.png"), format!("https://example.com/{row}")]),
    );
    let mut expected: Vec<_> = (0..1000)
        .flat_map(|row| [unreadable(row), remote(row)])
        .collect();
    expected.push(omitted(2));
    assert_eq!(reported(&template(), &params), expected);
}

#[test]
fn an_error_after_a_thousand_warnings_is_reported() {
    let photos = (0..1001).map(|row| format!("{row}.png"));
    let params = rows(photos.chain(["https://example.com/0".to_owned()]));
    let mut expected: Vec<_> = (0..1000).map(unreadable).collect();
    expected.extend([remote(0), omitted(1)]);
    assert_eq!(reported(&template(), &params), expected);
}

#[test]
fn repeated_svg_warnings_are_reported_once() {
    let svg = r#"<svg viewBox="0 0 8 8"><text/><text/></svg>"#;
    let params = rows([svg.to_owned(), svg.to_owned()].into_iter());
    let skipped = "image asset: unsupported element <text> skipped";
    let expected = (
        "svg_unsupported".to_owned(),
        Some(TABLE.to_owned()),
        skipped.to_owned(),
    );
    assert_eq!(reported(&template(), &params), [expected]);
}

#[test]
fn the_cap_on_cell_images_is_only_counted_after_a_thousand_warnings() {
    let unread = (0..1000).map(|row| format!("{row}.png"));
    let loaded = (0..1001).map(|_| SVG.to_owned());
    let mut expected: Vec<_> = (0..1000).map(unreadable).collect();
    expected.push(omitted(1));
    assert_eq!(reported(&template(), &rows(unread.chain(loaded))), expected);
}
