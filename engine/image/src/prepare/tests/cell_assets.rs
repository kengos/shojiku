//! Scoped cell assets: per-element loading, key format, policy
//! denial, and the load cap.

use super::*;
use crate::limits::MAX_CELL_IMAGE_ASSETS;
use shojiku_core::Template;

fn table_template(columns_yaml: &str) -> Template {
    parse_template(&format!(
        r#"
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 500, h: 700 }}
    items:
      - type: table
        data: {{ key: items }}
        columns:
{columns_yaml}
"#
    ))
    .expect("template")
}

fn png_uri() -> String {
    format!("data:image/png;base64,{}", STANDARD.encode(tiny_png(2, 2)))
}

#[test]
fn image_columns_load_one_asset_per_element() {
    let template =
        table_template("          - { data: { key: photo }, type: image, id: photo_col }\n");
    let params = json!({ "items": [ { "photo": png_uri() }, { "photo": png_uri() } ] });
    let (store, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(store.contains(&cell_asset_key("items", 0, "photo")));
    assert!(store.contains(&cell_asset_key("items", 1, "photo")));
}

#[test]
fn cell_asset_key_is_the_shared_format() {
    assert_eq!(cell_asset_key("items", 3, "photo"), "dyn:items[3].photo");
}

#[test]
fn missing_or_non_string_elements_are_skipped_quietly() {
    let template = table_template("          - { data: { key: photo }, type: image }\n");
    let params = json!({ "items": [ {}, { "photo": 5 }, { "photo": png_uri() } ] });
    let (store, _) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(!store.contains(&cell_asset_key("items", 0, "photo")));
    assert!(!store.contains(&cell_asset_key("items", 1, "photo")));
    assert!(store.contains(&cell_asset_key("items", 2, "photo")));
}

#[test]
fn denied_column_id_blocks_the_whole_column() {
    let template =
        table_template("          - { data: { key: photo }, type: image, id: photo_col }\n");
    let params = json!({ "items": [ { "photo": png_uri() } ] });
    let policy = AssetPolicy {
        dynamic_deny: vec!["photo_col".to_string()],
        ..AssetPolicy::default()
    };
    let (store, diags) = prepare_assets(&template, &params, &policy, &ImageLimits::default(), None);
    assert!(diags.iter().any(|d| d.code == "dynamic_image_denied"));
    assert!(!store.contains(&cell_asset_key("items", 0, "photo")));
}

#[test]
fn bundled_only_policy_rejects_inline_cell_content() {
    let template = table_template("          - { data: { key: photo }, type: image }\n");
    let params = json!({ "items": [ { "photo": png_uri() } ] });
    let policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        ..AssetPolicy::default()
    };
    let (store, diags) = prepare_assets(&template, &params, &policy, &ImageLimits::default(), None);
    assert!(diags.iter().any(|d| d.code == "dynamic_image_denied"));
    assert!(!store.contains(&cell_asset_key("items", 0, "photo")));
}

#[test]
fn cell_image_loads_cap_with_a_warning() {
    let template = table_template("          - { data: { key: photo }, type: image }\n");
    let rows: Vec<serde_json::Value> = (0..MAX_CELL_IMAGE_ASSETS + 5)
        .map(|_| json!({ "photo": png_uri() }))
        .collect();
    let params = json!({ "items": rows });
    let (store, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.iter().any(|d| d.code == "cell_image_assets_capped"));
    assert!(store.contains(&cell_asset_key("items", MAX_CELL_IMAGE_ASSETS - 1, "photo")));
    assert!(!store.contains(&cell_asset_key("items", MAX_CELL_IMAGE_ASSETS, "photo")));
}

#[test]
fn text_columns_load_nothing() {
    let template = table_template("          - { data: { key: photo } }\n");
    let params = json!({ "items": [ { "photo": png_uri() } ] });
    let (store, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(!store.contains(&cell_asset_key("items", 0, "photo")));
}

#[test]
fn duplicate_columns_share_one_asset_and_missing_arrays_skip() {
    // Two image columns over the same key: the second finds the asset
    // already loaded (dedupe). A table whose params array is missing
    // loads nothing and leaves the diagnostic to the table walk.
    let template = table_template(concat!(
        "          - { data: { key: photo }, type: image }\n",
        "          - { data: { key: photo }, type: image }\n",
    ));
    let params = json!({ "items": [ { "photo": png_uri() } ] });
    let (store, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(store.contains(&cell_asset_key("items", 0, "photo")));
    let (store, diags) = prepare_assets(
        &template,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(!store.contains(&cell_asset_key("items", 0, "photo")));
}

#[test]
fn a_denied_image_column_reports_dynamic_image_denied_for_this_column_at_the_table_path() {
    let template =
        table_template("          - { data: { key: photo }, type: image, id: photo_col }\n");
    let params = json!({ "items": [ { "photo": png_uri() } ] });
    let policy = AssetPolicy {
        dynamic_deny: vec!["photo_col".to_string()],
        ..AssetPolicy::default()
    };
    let (_store, diags) =
        prepare_assets(&template, &params, &policy, &ImageLimits::default(), None);
    let denied: Vec<(&str, Option<&str>)> = diags
        .iter()
        .filter(|d| d.code == "dynamic_image_denied")
        .map(|d| (d.message.as_str(), d.path.as_deref()))
        .collect();
    assert_eq!(
        denied,
        vec![(
            "the asset policy denies dynamic image content for this column",
            Some("sections.body.items[0]"),
        )]
    );
}

#[test]
fn an_image_column_with_exactly_the_cap_of_rows_loads_every_row_without_a_capped_warning() {
    // The cap is checked before each row, so the 1000th row loads and the
    // walk ends without `cell_image_assets_capped`.
    let template = table_template("          - { data: { key: photo }, type: image }\n");
    let rows: Vec<serde_json::Value> = (0..MAX_CELL_IMAGE_ASSETS)
        .map(|_| json!({ "photo": png_uri() }))
        .collect();
    let params = json!({ "items": rows });
    let (store, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(
        !diags.iter().any(|d| d.code == "cell_image_assets_capped"),
        "{diags:?}"
    );
    assert_eq!(store.len(), 1000);
    assert!(store.contains("dyn:items[999].photo"));
}

/// The capped warnings, as `[path, message, args]`, of `columns` image columns
/// over `rows` rows without an image: every column looks at every row.
fn capped_by_checked_elements(columns: usize, rows: usize) -> serde_json::Value {
    let columns: String = (0..columns)
        .map(|n| format!("          - {{ data: {{ key: photo_{n} }}, type: image }}\n"))
        .collect();
    let template = table_template(&columns);
    let params = json!({ "items": vec![serde_json::Value::Null; rows] });
    let (store, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(store.is_empty());
    diags
        .iter()
        .map(|d| json!([d.path, d.message, d.args]))
        .collect()
}

// `maxCellImages` does not raise this cap, so the warning names no setting.
#[test]
fn rows_without_an_image_count_toward_the_checked_elements() {
    assert_eq!(capped_by_checked_elements(1, 1_000_000), json!([]));
    assert_eq!(
        capped_by_checked_elements(1, 1_000_001),
        json!([[
            "sections.body.items[0]",
            "per-element cell images exceed the 1000000 cap; the rest are skipped",
            { "max": 1_000_000.0 },
        ]])
    );
}

#[test]
fn a_million_elements_are_looked_at_over_all_columns_and_one_more_is_capped() {
    assert_eq!(capped_by_checked_elements(2, 500_000), json!([]));
    assert_eq!(
        capped_by_checked_elements(2, 500_001),
        json!([[
            "sections.body.items[0]",
            "per-element cell images exceed the 1000000 cap; the rest are skipped",
            { "max": 1_000_000.0 },
        ]])
    );
}

#[test]
fn the_warning_names_the_cap_on_loaded_images_when_that_one_is_reached() {
    let template = table_template("          - { data: { key: photo }, type: image }\n");
    let rows: Vec<serde_json::Value> = (0..1001).map(|_| json!({ "photo": SVG })).collect();
    let params = json!({ "items": rows });
    let (_, diags) = prepare_assets(
        &template,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    let found: serde_json::Value = diags.iter().map(|d| json!([d.message, d.args])).collect();
    assert_eq!(
        found,
        json!([[
            "per-element cell images exceed the 1000 cap; the rest are skipped",
            { "max": 1_000.0, "setting": "maxCellImages" },
        ]])
    );
}
