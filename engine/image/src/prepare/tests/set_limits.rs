//! The limits a host can set (`ImageLimits`), lowered and raised, through
//! the public entry: an image of exactly the limit loads, one over it does
//! not, and the refusal names the value in effect.

use super::*;
use crate::limits::with;
use crate::raster::test_support::png_start;
use shojiku_diagnostics::ArgValue;
use std::collections::BTreeMap;

/// Loads the one image `file` of a template and returns the reason in the
/// refusal, or `None` when it loaded without a diagnostic. A refusal gives the
/// value in effect and the key that raises it.
fn refusal(file: Vec<u8>, key: &str, limit: u64) -> Option<String> {
    let template = template_with_image("        src: image");
    let files = BTreeMap::from([("image".to_string(), file)]);
    let (store, diags) = prepare_assets_injected(
        &template,
        &json!({}),
        &AssetPolicy::default(),
        &with(key, limit),
        &files,
    );
    assert_eq!(store.is_empty(), !diags.is_empty(), "{diags:?}");
    let refused = diags.iter().next()?;
    assert_eq!(refused.code, "invalid_image_asset");
    assert_eq!(refused.args["max"], limit.into());
    assert_eq!(refused.args["setting"], key.into());
    match &refused.args["detail"] {
        ArgValue::Str(detail) => detail.strip_prefix("asset `image`: ").map(String::from),
        other => panic!("{other:?}"),
    }
}

/// An SVG of exactly `bytes` bytes.
fn svg_of(bytes: usize) -> Vec<u8> {
    let mut svg = SVG.as_bytes().to_vec();
    svg.resize(bytes, b' ');
    svg
}

#[test]
fn an_image_has_at_most_the_bytes_of_the_limit() {
    // Under the default of 8,388,608, and one byte past it.
    for limit in [100, 8_388_609] {
        assert_eq!(refusal(svg_of(limit), "maxImageBytes", limit as u64), None);
        let len = limit + 1;
        assert_eq!(
            refusal(svg_of(len), "maxImageBytes", limit as u64),
            Some(format!(
                "image data is {len} bytes which exceeds the {limit} byte cap"
            ))
        );
    }
}

#[test]
fn a_data_uri_has_at_most_the_decoded_bytes_of_the_limit() {
    let load = |bytes: usize| {
        let uri = format!(
            "data:image/svg+xml;base64,{}",
            STANDARD.encode(svg_of(bytes))
        );
        let (store, diags) = prepare_assets(
            &template_with_image("        data: { key: pic }"),
            &json!({ "pic": uri }),
            &AssetPolicy::default(),
            &with("maxImageBytes", 100),
            None,
        );
        let diags: Vec<String> = diags.iter().map(|d| d.message.clone()).collect();
        (store.len(), diags)
    };
    // The base64 of 99, 100 and 101 bytes has the same length.
    assert_eq!(load(99), (1, vec![]));
    assert_eq!(load(100), (1, vec![]));
    let refusal = "inline image: image data is 101 bytes which exceeds the 100 byte cap";
    assert_eq!(load(101), (0, vec![refusal.to_string()]));
}

#[test]
fn a_raster_has_at_most_the_pixels_of_the_limit() {
    // Preparing a PNG reads it up to its pixels, so they are left out.
    let header = |width: u32, height: u32| png_start(width, height, png::ColorType::Grayscale);
    // 12 pixels, and 40,008,000: over the default of 40,000,000.
    for (width, height, pixels) in [(4, 3, 12), (8_000, 5_001, 40_008_000)] {
        let png = header(width, height);
        assert_eq!(refusal(png.clone(), "maxImagePixels", pixels), None);
        let cap = pixels - 1;
        assert_eq!(
            refusal(png, "maxImagePixels", cap),
            Some(format!(
                "image is {width}x{height}px which exceeds the {cap} pixel cap"
            ))
        );
    }
}

#[test]
fn an_svg_has_at_most_the_elements_of_the_limit() {
    let svg = |elements: usize| {
        format!(
            r#"<svg viewBox="0 0 1 1">{}</svg>"#,
            "<g/>".repeat(elements)
        )
        .into_bytes()
    };
    // Under the default of 10,000, and one past it.
    for limit in [3, 10_001] {
        assert_eq!(refusal(svg(limit), "maxSvgNodes", limit as u64), None);
        assert_eq!(
            refusal(svg(limit + 1), "maxSvgNodes", limit as u64),
            Some(format!("invalid svg: more than {limit} elements"))
        );
    }
}

#[test]
fn a_document_loads_at_most_the_cell_images_of_the_limit() {
    let template = parse_template(
        "sections:\n  body:\n    type: flow\n    box: { x: 0, y: 0, w: 500, h: 700 }\n    \
         items:\n      - type: table\n        data: { key: rows }\n        columns:\n          \
         - { data: { key: img }, type: image }\n",
    )
    .expect("template");
    let load = |rows: usize, limit: u64| {
        let rows = vec![json!({ "img": SVG }); rows];
        let (store, diags) = prepare_assets(
            &template,
            &json!({ "rows": rows }),
            &AssetPolicy::default(),
            &with("maxCellImages", limit),
            None,
        );
        let diags = diags.iter();
        let diags = diags.map(|d| (d.code.as_str(), d.args["max"].clone()));
        (store.len(), diags.collect::<Vec<_>>())
    };
    let capped = |max| vec![("cell_image_assets_capped", ArgValue::Num(max))];
    assert_eq!(load(2, 2), (2, vec![]));
    assert_eq!(load(3, 2), (2, capped(2.0)));
    // One past the default of 1,000.
    assert_eq!(load(1_001, 1_001), (1_001, vec![]));
    assert_eq!(load(1_002, 1_001), (1_001, capped(1_001.0)));
}
