//! Unit tests for the layout pipeline: the happy path (both asset sources),
//! title resolution, and the three error gates (validation / assets / layout).

use super::*;
use crate::limits::Limits;
use crate::sources::load_sources;
use crate::test_support::{SIMPLE, ja_fonts, ja_pack, run};
use shojiku_core::InputLimits;
use shojiku_image::{AssetPolicy, AssetStore};
use std::collections::BTreeMap;

/// A valid inline SVG as bytes — the cheapest bundled asset to inject
/// (no PNG builder needed; the loader classifies leading `<` as SVG).
fn svg_bytes() -> Vec<u8> {
    br#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/></svg>"#.to_vec()
}

#[test]
fn lays_out_a_valid_template_with_the_default_title() {
    let prepared = run(SIMPLE, "{}").unwrap();
    assert_eq!(prepared.document.metadata.title, "Shojiku Document");
    assert!(!prepared.document.pages.is_empty());
    assert!(!prepared.diagnostics.has_errors());
}

#[test]
fn uses_the_template_name_as_title_and_accepts_prebuilt_assets() {
    let tmpl = r#"
name: Invoice
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: text
        text: hi
"#;
    let sources = load_sources(None, tmpl, "{}", &InputLimits::default()).unwrap();
    let pack = ja_pack();
    let prepared = prepare(
        sources,
        PrepareCtx {
            pack: &pack,
            fonts: ja_fonts(),
            assets: AssetsInput::Prebuilt(AssetStore::empty()),
            limits: &Limits::default(),
        },
    )
    .unwrap();
    assert_eq!(prepared.document.metadata.title, "Invoice");
}

#[test]
fn walks_injected_bundled_assets() {
    // The WASM path: a bundled `src:` resolves from injected bytes, no
    // filesystem. A tiny 1x1 PNG keyed by the referenced relative path.
    let tmpl = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: image
        src: logo.svg
        box: { x: 0, y: 0, w: 50, h: 50 }
"#;
    let mut injected: BTreeMap<String, Vec<u8>> = BTreeMap::new();
    injected.insert("logo.svg".to_string(), svg_bytes());
    let sources = load_sources(None, tmpl, "{}", &InputLimits::default()).unwrap();
    let pack = ja_pack();
    let prepared = prepare(
        sources,
        PrepareCtx {
            pack: &pack,
            fonts: ja_fonts(),
            assets: AssetsInput::PrepareInjected {
                policy: &AssetPolicy::default(),
                assets: &injected,
            },
            limits: &Limits::default(),
        },
    )
    .unwrap();
    assert!(!prepared.diagnostics.has_errors());
    assert!(prepared.assets.get("src:logo.svg").is_some());
}

#[test]
fn gates_injected_asset_errors() {
    // A bundled `src:` with no matching injected key errors, same as the
    // filesystem missing-asset gate.
    let tmpl = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: image
        src: logo.svg
        box: { x: 0, y: 0, w: 50, h: 50 }
"#;
    let sources = load_sources(None, tmpl, "{}", &InputLimits::default()).unwrap();
    let pack = ja_pack();
    let err = prepare(
        sources,
        PrepareCtx {
            pack: &pack,
            fonts: ja_fonts(),
            assets: AssetsInput::PrepareInjected {
                policy: &AssetPolicy::default(),
                assets: &BTreeMap::new(),
            },
            limits: &Limits::default(),
        },
    )
    .unwrap_err();
    assert!(err.has_errors());
}

#[test]
fn gates_validation_errors() {
    // An image item with neither `src` nor `data` is an `image_source_missing`
    // validation error (needs no definitions).
    let bad = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: image
        box: { x: 0, y: 0, w: 50, h: 50 }
"#;
    assert!(run(bad, "{}").unwrap_err().has_errors());
}

#[test]
fn gates_asset_errors() {
    // A bundled image with no assets root → an error-severity asset diag
    // (`assets_root_missing`); `run` uses `root: None`.
    let tmpl = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: image
        src: logo.png
        box: { x: 0, y: 0, w: 50, h: 50 }
"#;
    assert!(run(tmpl, "{}").unwrap_err().has_errors());
}

#[test]
fn an_asset_error_every_row_shares_is_returned_once() {
    let tmpl = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 700 }
    items:
      - type: table
        data: { key: rows }
        columns: [{ data: { key: photo }, type: image, width: 100 }]
"#;
    let row = r#"{"photo": "https://example.com/a.png"}"#;
    let refused = run(tmpl, &format!(r#"{{"rows": [{row}, {row}, {row}]}}"#)).unwrap_err();
    assert_eq!(
        listed(&refused),
        [(
            "remote_asset_unsupported",
            Some("sections.body.items[0]"),
            "remote image `https://example.com/a.png` is not fetched by the engine; \
             bundle the file with the template instead"
                .to_owned()
        )]
    );
}

#[test]
fn gates_layout_errors() {
    // Thousands of rows in a tiny region exceed the page cap — a layout-stage
    // error, not a validation one.
    let tmpl = r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 40 }
    items:
      - type: table
        data: { key: rows }
        columns:
          - data: { key: n }
            width: 100
"#;
    let rows: Vec<String> = (0..2000).map(|i| format!("{{\"n\": {i}}}")).collect();
    let params = format!("{{\"rows\": [{}]}}", rows.join(","));
    assert!(run(tmpl, &params).unwrap_err().has_errors());
}

/// Every diagnostic as `(code, path, message)`.
fn listed(diagnostics: &Diagnostics) -> Vec<(&str, Option<&str>, String)> {
    diagnostics
        .iter()
        .map(|d| (d.code.as_str(), d.path.as_deref(), d.message.clone()))
        .collect()
}

/// The template of [`SIMPLE`] with its text replaced.
fn with_text(text: &str) -> String {
    SIMPLE.replace("hello", &format!("\"{text}\""))
}

fn missing(key: usize) -> (&'static str, Option<&'static str>, String) {
    (
        "missing_data",
        Some("sections.body.items[0]"),
        format!("params do not contain `k{key}`"),
    )
}

#[test]
fn a_render_lists_what_validation_then_the_images_then_the_layout_reported() {
    let tmpl = format!(
        "{}      - type: image\n        data: {{ key: photo }}\n        box: {{ w: 50, h: 50 }}\n",
        with_text("{注}")
    );
    let prepared = run(&tmpl, r#"{"photo": "data:image/png;base64,AAAA"}"#).unwrap();
    let expected = [
        (
            "interpolation_key_charset",
            Some("sections.body.items[0]"),
            "`{注}` prints literally: an interpolation key accepts only A-Z a-z 0-9 _ . — \
             declare a name under `bindings` to bind this key"
                .to_owned(),
        ),
        (
            "invalid_image_data",
            Some("sections.body.items[1]"),
            "inline image: unsupported or malformed image data: unrecognized image format"
                .to_owned(),
        ),
        (
            "missing_asset",
            Some("sections.body.items[1]"),
            "image asset `dyn:photo` was not loaded; item skipped".to_owned(),
        ),
    ];
    assert_eq!(listed(&prepared.diagnostics), expected);
}

const VALIDATION_OMITTED: &str = "validation reported at most the first 1000 errors and \
     1000 warnings in the template, and found 1 more";
const LAYOUT_OMITTED: &str =
    "layout reported at most the first 1000 errors and 1000 warnings, and found 1 more";

#[test]
fn validation_and_layout_each_count_the_warnings_they_did_not_report() {
    // The 1,000 warnings the layout reports are those validation reported.
    let keys: String = (0..1001).map(|i| format!("{{k{i}}}")).collect();
    let prepared = run(&with_text(&keys), "{}").unwrap();
    let mut expected: Vec<_> = (0..1000).map(missing).collect();
    expected.push((
        "template_findings_omitted",
        None,
        VALIDATION_OMITTED.to_owned(),
    ));
    expected.push(("layout_findings_omitted", None, LAYOUT_OMITTED.to_owned()));
    assert_eq!(listed(&prepared.diagnostics), expected);
}

#[test]
fn a_warning_validation_did_not_report_is_still_listed_by_the_layout() {
    // `{注0}` prints as written: a warning of the validation alone. The
    // table's missing array comes after them, past validation's limit.
    let literals: String = (0..1000).map(|i| format!("{{注{i}}}")).collect();
    let tmpl = format!(
        "{}      - type: table\n        data: {{ key: rows }}\n        columns: [{{ data: {{ key: n }}, width: 50 }}]\n",
        with_text(&literals)
    );
    let prepared = run(&tmpl, "{}").unwrap();
    let of_validation = |d: &&(&str, Option<&str>, String)| d.0 == "interpolation_key_charset";
    let listed = listed(&prepared.diagnostics);
    assert_eq!(listed.iter().filter(of_validation).count(), 1000);
    assert_eq!(
        listed[1000..],
        [
            (
                "template_findings_omitted",
                None,
                VALIDATION_OMITTED.to_owned()
            ),
            (
                "missing_data",
                Some("sections.body.items[1]"),
                "params do not contain table data `rows`".to_owned()
            ),
        ]
    );
}

#[test]
fn a_layout_error_found_after_a_thousand_warnings_still_refuses_the_document() {
    let keys: String = (0..1001).map(|i| format!("{{k{i}}}")).collect();
    let tmpl = format!(
        r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 500, h: 40 }}
    items:
      - type: text
        text: "{keys}"
      - type: table
        data: {{ key: rows }}
        columns:
          - data: {{ key: n }}
            width: 100
"#
    );
    let rows: Vec<String> = (0..2000).map(|i| format!("{{\"n\": {i}}}")).collect();
    let refused = run(&tmpl, &format!("{{\"rows\": [{}]}}", rows.join(","))).unwrap_err();
    let mut expected: Vec<_> = (0..1000).map(missing).collect();
    expected.push((
        "template_findings_omitted",
        None,
        VALIDATION_OMITTED.to_owned(),
    ));
    expected.push((
        "page_overflow",
        Some("sections.body.items[1]"),
        "layout exceeded 500 pages; output truncated".to_owned(),
    ));
    expected.push(("layout_findings_omitted", None, LAYOUT_OMITTED.to_owned()));
    assert_eq!(listed(&refused), expected);
}
