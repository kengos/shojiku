//! One load for the same image: the assets of one preparation that name
//! the same image share its content, and each user of an image keeps its
//! own policy decision and its own diagnostics.

use super::*;
use std::sync::Arc;

/// A template of image items in an absolute body, one per line of YAML
/// after `type: image` (`src: logo.png`).
fn images(sources: &[&str]) -> Template {
    let items: String = sources
        .iter()
        .map(|source| {
            format!("      - {{ type: image, box: {{ x: 0, y: 0, w: 9, h: 9 }}, {source} }}\n")
        })
        .collect();
    parse_template(&format!(
        "sections:\n  body:\n    type: absolute\n    items:\n{items}"
    ))
    .expect("template")
}

fn injected(entries: &[(&str, Vec<u8>)]) -> BTreeMap<String, Vec<u8>> {
    entries
        .iter()
        .map(|(k, v)| (k.to_string(), v.clone()))
        .collect()
}

/// Whether two assets of a store hold one and the same content.
fn shared(store: &AssetStore, a: &str, b: &str) -> bool {
    let kind = |id: &str| {
        &store
            .get(id)
            .unwrap_or_else(|| panic!("no asset {id}"))
            .kind
    };
    match (kind(a), kind(b)) {
        (AssetKind::Raster { bytes: a, .. }, AssetKind::Raster { bytes: b, .. }) => {
            Arc::ptr_eq(a, b)
        }
        (AssetKind::Svg(a), AssetKind::Svg(b)) => Arc::ptr_eq(a, b),
        _ => false,
    }
}

/// Every diagnostic as `code path: message`.
fn lines(diags: &Diagnostics) -> Vec<String> {
    diags
        .iter()
        .map(|d| {
            format!(
                "{} {}: {}",
                d.code.as_str(),
                d.path.as_deref().unwrap_or("-"),
                d.message
            )
        })
        .collect()
}

#[test]
fn two_spellings_of_an_injected_file_share_one_asset_content() {
    let tpl = images(&["src: logo.png", "src: ./logo.png", "data: { key: pic }"]);
    let files = injected(&[("logo.png", tiny_png(6, 3))]);
    let params = json!({ "pic": " logo.png " });
    let (store, diags) = prepare_assets_injected(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        &files,
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(shared(&store, "src:logo.png", "src:./logo.png"));
    assert!(shared(&store, "src:logo.png", "dyn:pic"));
}

#[test]
fn two_spellings_of_a_file_on_disk_share_one_asset_content() {
    let dir = temp_dir("shared-spellings");
    std::fs::create_dir_all(dir.join("art")).expect("mkdir");
    std::fs::write(dir.join("art/logo.svg"), SVG).expect("write");
    let tpl = images(&["src: art/logo.svg", "src: art/./logo.svg"]);
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        Some(&dir),
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(shared(&store, "src:art/logo.svg", "src:art/./logo.svg"));
}

#[test]
fn files_with_the_same_bytes_or_the_same_name_in_two_folders_are_two_images() {
    let tpl = images(&["src: a/logo.png", "src: b/logo.png", "src: c/logo.png"]);
    let files = injected(&[
        ("a/logo.png", tiny_png(6, 3)),
        ("b/logo.png", tiny_png(6, 3)),
        ("c/logo.png", tiny_png(2, 2)),
    ]);
    let (store, diags) = prepare_assets_injected(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        &files,
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert!(!shared(&store, "src:a/logo.png", "src:b/logo.png"));
    let size = |id: &str| store.get(id).map(Asset::intrinsic_size);
    assert_eq!(size("src:a/logo.png"), Some((6.0, 3.0)));
    assert_eq!(size("src:c/logo.png"), Some((2.0, 2.0)));
}

#[test]
fn rows_with_the_same_inline_content_share_it() {
    let tpl = parse_template(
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
    let params = json!({ "items": [
        { "photo": png_data_uri() },
        { "photo": SVG },
        { "photo": format!("\n{} ", png_data_uri()) },
        { "photo": SVG },
    ] });
    let (store, diags) = prepare_assets(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(diags.is_empty(), "{diags:?}");
    let key = |row| cell_asset_key("items", row, "photo");
    assert!(shared(&store, &key(0), &key(2)));
    assert!(shared(&store, &key(1), &key(3)));
}

#[cfg(unix)]
#[test]
fn a_link_shares_with_the_file_it_leads_to_and_a_link_out_of_the_root_does_not() {
    use std::os::unix::fs::symlink;
    let dir = temp_dir("shared-links");
    let root = dir.join("root");
    std::fs::create_dir_all(root.join("in")).expect("mkdir");
    std::fs::create_dir_all(dir.join("out")).expect("mkdir");
    std::fs::write(root.join("in/logo.png"), tiny_png(6, 3)).expect("write");
    std::fs::write(dir.join("out/logo.png"), tiny_png(2, 2)).expect("write");
    for (target, link) in [("in", "same"), ("../out", "away")] {
        let _ = std::fs::remove_file(root.join(link));
        symlink(target, root.join(link)).expect("symlink");
    }
    let tpl = images(&[
        "src: in/logo.png",
        "src: same/logo.png",
        "src: away/logo.png",
        "src: away/./logo.png",
    ]);
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        Some(&root),
    );
    assert!(shared(&store, "src:in/logo.png", "src:same/logo.png"));
    assert_eq!(store.len(), 2);
    assert_eq!(
        lines(&diags),
        [
            "asset_traversal sections.body.items[2]: \
             asset path `away/logo.png` escapes the assets directory",
            "asset_traversal sections.body.items[3]: \
             asset path `away/./logo.png` escapes the assets directory",
        ]
    );
}

#[test]
fn a_file_named_as_a_folder_is_not_the_file() {
    // `logo.png/` and `logo.png/.` have the components of `logo.png`, and
    // the file system finds no such folder, whichever is asked for first.
    let dir = temp_dir("shared-as-folder");
    std::fs::write(dir.join("logo.png"), tiny_png(6, 3)).expect("write");
    let tpl = images(&["src: logo.png/", "src: logo.png", "src: logo.png/."]);
    let (store, diags) = prepare_assets(
        &tpl,
        &json!({}),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        Some(&dir),
    );
    assert_eq!(store.len(), 1);
    assert!(store.contains("src:logo.png"));
    let found: Vec<_> = diags
        .iter()
        .map(|d| (d.code.as_str(), d.path.as_deref()))
        .collect();
    assert_eq!(
        found,
        [
            ("invalid_image_asset", Some("sections.body.items[0]")),
            ("invalid_image_asset", Some("sections.body.items[2]")),
        ]
    );
}

#[test]
fn every_user_of_an_unusable_image_reports_it_at_its_own_path() {
    let tpl = images(&[
        "src: bad.png",
        "src: ./bad.png",
        "data: { key: a }",
        "data: { key: b }",
        "src: 'data:text/plain,x'",
        "data: { key: c }",
    ]);
    let files = injected(&[("bad.png", b"junk".to_vec())]);
    let params = json!({ "a": "bad.png", "b": "bad.png", "c": "data:text/plain,x" });
    let (store, diags) = prepare_assets_injected(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        &files,
    );
    assert!(store.is_empty());
    let unknown = "unsupported or malformed image data: unrecognized image format";
    let encoding = "unsupported or malformed image data: only base64 data URIs are supported";
    assert_eq!(
        lines(&diags),
        [
            format!("invalid_image_asset sections.body.items[0]: asset `bad.png`: {unknown}"),
            format!("invalid_image_asset sections.body.items[1]: asset `./bad.png`: {unknown}"),
            format!("invalid_image_data sections.body.items[2]: asset `bad.png`: {unknown}"),
            format!("invalid_image_data sections.body.items[3]: asset `bad.png`: {unknown}"),
            format!("invalid_image_asset sections.body.items[4]: inline image: {encoding}"),
            format!("invalid_image_data sections.body.items[5]: inline image: {encoding}"),
        ]
    );
}

#[test]
fn a_file_that_is_not_there_is_reported_as_each_user_wrote_it() {
    let tpl = images(&["src: no.png", "src: ./no.png", "data: { key: a }"]);
    let params = json!({ "a": "./no.png" });
    let (_, diags) = prepare_assets_injected(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        &BTreeMap::new(),
    );
    let line = |code: &str, item: usize, rel: &str| {
        format!(
            "{code} sections.body.items[{item}]: \
             asset `{rel}`: bundled asset `{rel}` was not injected"
        )
    };
    assert_eq!(
        lines(&diags),
        [
            line("invalid_image_asset", 0, "no.png"),
            line("invalid_image_asset", 1, "./no.png"),
            line("invalid_image_data", 2, "./no.png"),
        ]
    );
}

#[test]
fn an_item_the_policy_refuses_gets_nothing_another_item_loaded() {
    let tpl = images(&[
        "id: free, data: { key: a }",
        "id: closed, data: { key: b }",
        "id: other, data: { key: c }",
        "id: again, data: { key: d }",
    ]);
    let uri = png_data_uri();
    let params = json!({ "a": uri, "b": uri, "c": uri, "d": uri });
    let policy = AssetPolicy {
        mode: AssetMode::BundledOnly,
        dynamic_allow: vec!["free".to_owned(), "closed".to_owned(), "again".to_owned()],
        dynamic_deny: vec!["closed".to_owned()],
    };
    let (store, diags) = prepare_assets(&tpl, &params, &policy, &ImageLimits::default(), None);
    assert!(shared(&store, "dyn:a", "dyn:d"));
    assert_eq!(store.len(), 2);
    let denied = "the asset policy denies dynamic image content for this item";
    assert_eq!(
        lines(&diags),
        [
            format!("dynamic_image_denied sections.body.items[1]: {denied}"),
            format!("dynamic_image_denied sections.body.items[2]: {denied}"),
        ]
    );
}

#[test]
fn every_user_of_an_svg_reports_what_it_leaves_out() {
    let svg = r#"<svg viewBox="0 0 8 8"><text/></svg>"#;
    let tpl = images(&["data: { key: a }", "data: { key: b }"]);
    let params = json!({ "a": svg, "b": svg });
    let (store, diags) = prepare_assets(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(shared(&store, "dyn:a", "dyn:b"));
    let paths: Vec<_> = diags
        .iter()
        .map(|d| (d.code.as_str(), d.path.as_deref()))
        .collect();
    assert_eq!(
        paths,
        [
            ("svg_unsupported", Some("sections.body.items[0]")),
            ("svg_unsupported", Some("sections.body.items[1]")),
        ]
    );
}

#[test]
fn two_items_bound_to_one_unusable_value_both_report_it() {
    let tpl = images(&[
        "data: { key: file }",
        "data: { key: file }",
        "data: { key: inline }",
        "data: { key: inline }",
    ]);
    let params = json!({ "file": "no.png", "inline": "data:x" });
    let (_, diags) = prepare_assets_injected(
        &tpl,
        &params,
        &AssetPolicy::default(),
        &ImageLimits::default(),
        &BTreeMap::new(),
    );
    let line = |item: usize, detail: &str| {
        format!("invalid_image_data sections.body.items[{item}]: {detail}")
    };
    let file = "asset `no.png`: bundled asset `no.png` was not injected";
    let inline = "inline image: unsupported or malformed image data: data URI has no `,` separator";
    assert_eq!(
        lines(&diags),
        [
            line(0, file),
            line(1, file),
            line(2, inline),
            line(3, inline)
        ]
    );
}
