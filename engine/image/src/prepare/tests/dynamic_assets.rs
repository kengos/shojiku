//! Dynamic (params-bound `data:`) assets and policy interaction.

use super::*;
use crate::limits::with;

#[test]
fn dynamic_inline_content_flows_through_policy() {
    let tpl = template_with_image("        id: qr\n        data: { key: qr }");
    let params = json!({ "qr": png_data_uri() });

    // Open mode: allowed.
    let (store, diags) = prepare_assets(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "diagnostics: {diags:?}");
    assert!(store.contains("dyn:qr"));

    // BundledOnly without allowlist: denied.
    let policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        ..AssetPolicy::default()
    };
    let (store, diags) = prepare_assets(&tpl, &params, &policy, &ImageLimits::default(), None);
    assert!(store.is_empty());
    assert!(diags.iter().any(|d| d.code == "dynamic_image_denied"));

    // BundledOnly + allowlisted item: allowed again.
    let policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        dynamic_allow: vec!["qr".to_string()],
        ..AssetPolicy::default()
    };
    let (store, diags) = prepare_assets(&tpl, &params, &policy, &ImageLimits::default(), None);
    assert!(diags.is_empty(), "diagnostics: {diags:?}");
    assert!(store.contains("dyn:qr"));

    // Deny list wins even in open mode.
    let policy = AssetPolicy {
        dynamic_deny: vec!["qr".to_string()],
        ..AssetPolicy::default()
    };
    let (store, diags) = prepare_assets(&tpl, &params, &policy, &ImageLimits::default(), None);
    assert!(store.is_empty());
    assert!(diags.iter().any(|d| d.code == "dynamic_image_denied"));
}

#[test]
fn dynamic_svg_text_and_bundled_selection() {
    let dir = temp_dir("dynamic-bundled");
    std::fs::write(dir.join("stamp.png"), tiny_png(2, 2)).expect("write");

    let tpl = template_with_image("        id: qr\n        data: { key: qr }");
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": SVG }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "diagnostics: {diags:?}");
    assert!(matches!(
        &store.get("dyn:qr").expect("qr").kind,
        AssetKind::Svg(_)
    ));

    // Bundled selection via params works even under BundledOnly.
    let policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        ..AssetPolicy::default()
    };
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": "stamp.png" }),
        &policy,
        &ImageLimits::default(),
        Some(&dir),
    );
    assert!(diags.is_empty(), "diagnostics: {diags:?}");
    assert!(store.contains("dyn:qr"));

    // Remote URLs from params are always rejected.
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": "https://evil.example/x.png" }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(store.is_empty());
    assert!(diags.iter().any(|d| d.code == "remote_asset_unsupported"));
}

#[test]
fn dynamic_content_problems_degrade_to_warnings() {
    let tpl = template_with_image("        id: qr\n        data: { key: qr }");

    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(store.is_empty());
    assert!(!diags.has_errors());
    assert!(diags.iter().any(|d| d.code == "missing_data"));

    let (_s, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": 42 }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(!diags.has_errors());
    assert!(diags.iter().any(|d| d.code == "invalid_image_data"));

    let (_s, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": "data:image/png;base64,@@" }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(!diags.has_errors());
    assert!(diags.iter().any(|d| d.code == "invalid_image_data"));

    // Oversized inline SVG text hits the pre-parse byte cap.
    let limits = with("maxImageBytes", 8);
    let (_s, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": SVG }),
        &AssetPolicy::default(),
        &limits,
        None,
    );
    assert!(!diags.has_errors());
    assert!(
        diags
            .iter()
            .any(|d| d.code == "invalid_image_data" && d.message.contains("byte cap"))
    );

    // Dynamic bundled selection of a missing file also degrades.
    let dir = temp_dir("dyn-missing");
    let (_s, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": "nope.png" }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        Some(&dir),
    );
    assert!(!diags.has_errors());
    assert!(diags.iter().any(|d| d.code == "invalid_image_data"));
}

#[test]
fn svg_warnings_surface_as_diagnostics() {
    let tpl = template_with_image("        src: \"<svg viewBox='0 0 4 4'><text>hi</text></svg>\"");
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert_eq!(store.len(), 1);
    assert!(!diags.has_errors());
    assert!(
        diags
            .iter()
            .any(|d| d.code == "svg_unsupported" && d.message.contains("<text>"))
    );
}

#[test]
fn absolute_body_and_svg_data_uris_are_supported() {
    let svg_uri = format!("data:image/svg+xml;base64,{}", STANDARD.encode(SVG));
    let tpl = parse_template(&format!(
        r#"
sections:
  body:
    type: absolute
    items:
      - type: image
        box: {{ x: 0, y: 0, w: 20, h: 20 }}
        src: "{svg_uri}"
"#
    ))
    .expect("template");
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "diagnostics: {diags:?}");
    assert_eq!(store.len(), 1);
    let asset = store.get(&format!("src:{svg_uri}")).expect("asset");
    assert!(matches!(&asset.kind, AssetKind::Svg(tree) if tree.width == 8.0));
}

#[test]
fn items_without_any_source_are_skipped() {
    let tpl = template_with_image("        id: bare");
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(store.is_empty());
    assert!(diags.is_empty());
}

#[test]
fn a_params_gif_whose_first_frame_differs_from_the_screen_is_skipped_with_an_invalid_image_data_warning()
 {
    let tpl = template_with_image("        id: logo\n        data: { key: logo }");
    let gif = crate::raster::test_support::gif_with_frame((1, 1), (0, 0, 100, 100));
    let uri = format!("data:image/gif;base64,{}", STANDARD.encode(gif));
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({ "logo": uri }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(store.is_empty());
    assert!(!diags.has_errors());
    assert!(
        diags
            .iter()
            .any(|d| d.code == "invalid_image_data" && d.message.contains("differs from the")),
        "diags: {diags:?}"
    );
    // The same picture with its frame filling the screen loads.
    let gif = crate::raster::test_support::gif_with_frame((100, 100), (0, 0, 100, 100));
    let uri = format!("data:image/gif;base64,{}", STANDARD.encode(gif));
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({ "logo": uri }),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "diags: {diags:?}");
    assert_eq!(store.len(), 1);
}

#[test]
fn a_denied_image_item_reports_dynamic_image_denied_for_this_item_at_the_item_path() {
    let tpl = template_with_image("        id: qr\n        data: { key: qr }");
    let policy = AssetPolicy {
        dynamic_deny: vec!["qr".to_string()],
        ..AssetPolicy::default()
    };
    let (_store, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": png_data_uri() }),
        &policy,
        &ImageLimits::default(),
        None,
    );
    let denied: Vec<(&str, Option<&str>)> = diags
        .iter()
        .filter(|d| d.code == "dynamic_image_denied")
        .map(|d| (d.message.as_str(), d.path.as_deref()))
        .collect();
    assert_eq!(
        denied,
        vec![(
            "the asset policy denies dynamic image content for this item",
            Some("sections.body.items[0]"),
        )]
    );
}

#[test]
fn a_bundled_only_policy_reports_dynamic_image_denied_for_this_item_on_inline_params_content() {
    let tpl = template_with_image("        data: { key: qr }");
    let policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        ..AssetPolicy::default()
    };
    let (_store, diags) = prepare_assets(
        &tpl,
        &json!({ "qr": png_data_uri() }),
        &policy,
        &ImageLimits::default(),
        None,
    );
    let denied: Vec<(&str, Option<&str>)> = diags
        .iter()
        .filter(|d| d.code == "dynamic_image_denied")
        .map(|d| (d.message.as_str(), d.path.as_deref()))
        .collect();
    assert_eq!(
        denied,
        vec![(
            "the asset policy denies dynamic image content for this item",
            Some("sections.body.items[0]"),
        )]
    );
}
