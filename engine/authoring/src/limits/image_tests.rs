//! The image limits through `prepare`: `maxImageBytes`, `maxImagePixels`,
//! `maxSvgNodes` and `maxCellImages`, lowered and raised. An image of
//! exactly the limit is drawn; one over it is an error when the template
//! names it and a skipped image when the params do, under the value in
//! effect; and two documents prepared in one thread do not affect each
//! other.

use super::*;
use crate::prepare::{AssetsInput, Prepared};
use crate::test_support::{png_start, run_assets, run_injected, run_under, wire};
use serde_json::json;
use shojiku_diagnostics::Diagnostics;
use shojiku_layout::LayoutItem;
use std::collections::BTreeMap;

/// A body of one image, its source the YAML line `source`.
fn template(source: &str) -> String {
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 500, h: 700 }}\n    items:\n      - type: image\n        \
         box: {{ w: 100, h: 100 }}\n        {source}\n"
    )
}

fn limit(key: &str, value: u64) -> Limits {
    Limits::from_pairs([(key, value)]).expect("limits")
}

/// Prepares one image, the injected file `image`, named by the template.
fn in_template(file: &[u8], limits: &Limits) -> Result<Prepared, Diagnostics> {
    let files = BTreeMap::from([("image".to_string(), file.to_vec())]);
    run_injected(&template("src: image"), "{}", &files, limits)
}

/// Prepares one image, the injected file `image`, named by the params.
fn in_params(file: &[u8], limits: &Limits) -> Result<Prepared, Diagnostics> {
    let files = BTreeMap::from([("image".to_string(), file.to_vec())]);
    let params = r#"{ "pic": "image" }"#;
    run_injected(&template("data: { key: pic }"), params, &files, limits)
}

/// The number of images drawn (an SVG's is in a clip of its box).
fn images(prepared: &Prepared) -> usize {
    fn count(items: &[LayoutItem]) -> usize {
        let of = |item: &LayoutItem| match item {
            LayoutItem::Image(_) => 1,
            LayoutItem::Clip(clip) => count(&clip.items),
            _ => 0,
        };
        items.iter().map(of).sum()
    }
    let pages = prepared.document.pages.iter();
    pages.map(|page| count(&page.items)).sum()
}

/// `file` is drawn under `limits`, from the template and from the params,
/// and nothing is reported.
fn assert_drawn(file: &[u8], limits: &Limits) {
    for prepared in [in_template(file, limits), in_params(file, limits)] {
        let prepared = prepared.expect("prepare");
        assert_eq!(wire(&prepared.diagnostics), json!([]));
        assert_eq!(images(&prepared), 1);
    }
}

/// `file` is refused under `limits` with `reason`: an error when the
/// template names it, a warning and no image when the params do. The args
/// give the reason, and `over`: the value in effect as `max`, and as
/// `setting` the key that raises it.
fn assert_refused(file: &[u8], limits: &Limits, reason: &str, over: Value) {
    let detail = format!("asset `image`: {reason}");
    let mut args = over;
    args["detail"] = json!(detail);
    let refused = in_template(file, limits).expect_err("one over the limit");
    assert_eq!(
        wire(&refused),
        json!([{
            "severity": "error",
            "code": "invalid_image_asset",
            "category": "asset",
            "message": detail,
            "path": "sections.body.items[0]",
            "args": args,
        }])
    );
    let skipped = in_params(file, limits).expect("the image is skipped");
    assert_eq!(
        wire(&skipped.diagnostics),
        json!([
            {
                "severity": "warning",
                "code": "invalid_image_data",
                "category": "asset",
                "message": detail,
                "path": "sections.body.items[0]",
                "args": args,
            },
            {
                "severity": "warning",
                "code": "missing_asset",
                "category": "asset",
                "message": "image asset `dyn:pic` was not loaded; item skipped",
                "path": "sections.body.items[0]",
                "args": { "key": "dyn:pic" },
            },
        ])
    );
    assert_eq!(images(&skipped), 0);
}

/// An SVG of one filled square, `len` bytes long.
fn svg_of(len: usize) -> Vec<u8> {
    let mut svg = br#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/></svg>"#.to_vec();
    svg.resize(len, b' ');
    svg
}

#[test]
fn an_image_of_exactly_the_byte_limit_is_drawn_and_one_byte_more_is_refused() {
    let hundred = limit("maxImageBytes", 100);
    assert_drawn(&svg_of(100), &hundred);
    assert_refused(
        &svg_of(101),
        &hundred,
        "image data is 101 bytes which exceeds the 100 byte cap",
        json!({ "max": 100.0, "setting": "maxImageBytes" }),
    );
}

#[test]
fn a_raised_byte_limit_draws_an_image_the_default_refuses() {
    assert_refused(
        &svg_of(8_388_609),
        &Limits::default(),
        "image data is 8388609 bytes which exceeds the 8388608 byte cap",
        json!({ "max": 8_388_608.0, "setting": "maxImageBytes" }),
    );
    let raised = limit("maxImageBytes", 8_388_609);
    assert_drawn(&svg_of(8_388_609), &raised);
    assert_refused(
        &svg_of(8_388_610),
        &raised,
        "image data is 8388610 bytes which exceeds the 8388609 byte cap",
        json!({ "max": 8_388_609.0, "setting": "maxImageBytes" }),
    );
}

#[test]
fn a_raster_of_exactly_the_pixel_limit_is_drawn_and_one_pixel_more_is_refused() {
    let png = png_start(20, 20, 0);
    assert_drawn(&png, &limit("maxImagePixels", 400));
    assert_refused(
        &png,
        &limit("maxImagePixels", 399),
        "image is 20x20px which exceeds the 399 pixel cap",
        json!({ "max": 399.0, "setting": "maxImagePixels" }),
    );
}

#[test]
fn a_raised_pixel_limit_draws_a_raster_the_default_refuses() {
    // 8,000 x 5,001 is 40,008,000 pixels: 8,000 over the default.
    let png = png_start(8_000, 5_001, 0);
    assert_refused(
        &png,
        &Limits::default(),
        "image is 8000x5001px which exceeds the 40000000 pixel cap",
        json!({ "max": 40_000_000.0, "setting": "maxImagePixels" }),
    );
    assert_drawn(&png, &limit("maxImagePixels", 40_008_000));
    assert_refused(
        &png,
        &limit("maxImagePixels", 40_007_999),
        "image is 8000x5001px which exceeds the 40007999 pixel cap",
        json!({ "max": 40_007_999.0, "setting": "maxImagePixels" }),
    );
}

#[test]
fn a_limit_at_its_largest_value_names_no_setting() {
    // 20,000 x 10,000 is 200,000,000 pixels, over the most the limit can be.
    assert_refused(
        &png_start(20_000, 10_000, 0),
        &limit("maxImagePixels", 178_956_970),
        "image is 20000x10000px which exceeds the 178956970 pixel cap",
        json!({ "max": 178_956_970.0 }),
    );
    // One below it can still be raised, by one.
    assert_refused(
        &png_start(20_000, 10_000, 0),
        &limit("maxImagePixels", 178_956_969),
        "image is 20000x10000px which exceeds the 178956969 pixel cap",
        json!({ "max": 178_956_969.0, "setting": "maxImagePixels" }),
    );
}

#[test]
fn an_image_refused_for_another_reason_names_no_setting() {
    assert_refused(
        b"plain text",
        &Limits::default(),
        "unsupported or malformed image data: unrecognized image format",
        json!({}),
    );
}

/// An SVG of `elements` elements: one filled square and empty groups.
fn svg_with(elements: usize) -> Vec<u8> {
    let groups = "<g/>".repeat(elements - 1);
    format!(r#"<svg viewBox="0 0 4 4"><rect width="4" height="4"/>{groups}</svg>"#).into_bytes()
}

#[test]
fn an_svg_of_exactly_the_element_limit_is_drawn_and_one_more_is_refused() {
    let three = limit("maxSvgNodes", 3);
    assert_drawn(&svg_with(3), &three);
    assert_refused(
        &svg_with(4),
        &three,
        "invalid svg: more than 3 elements",
        json!({ "max": 3.0, "setting": "maxSvgNodes" }),
    );
}

#[test]
fn a_raised_element_limit_draws_an_svg_the_default_refuses() {
    assert_refused(
        &svg_with(10_001),
        &Limits::default(),
        "invalid svg: more than 10000 elements",
        json!({ "max": 10_000.0, "setting": "maxSvgNodes" }),
    );
    let raised = limit("maxSvgNodes", 10_001);
    assert_drawn(&svg_with(10_001), &raised);
    assert_refused(
        &svg_with(10_002),
        &raised,
        "invalid svg: more than 10001 elements",
        json!({ "max": 10_001.0, "setting": "maxSvgNodes" }),
    );
}

#[test]
fn an_image_written_in_the_source_is_held_to_the_limits_too() {
    // No asset is injected: this is the arm a host that reads files takes.
    let inline = |elements| {
        let svg = String::from_utf8(svg_with(elements)).expect("utf-8");
        template(&format!("src: '{svg}'"))
    };
    let three = limit("maxSvgNodes", 3);
    let drawn = run_under(&inline(3), "{}", &three).expect("prepare");
    assert_eq!((images(&drawn), wire(&drawn.diagnostics)), (1, json!([])));
    let refused = run_under(&inline(4), "{}", &three).expect_err("one over the limit");
    let detail = "inline image: invalid svg: more than 3 elements";
    assert_eq!(
        wire(&refused),
        json!([{
            "severity": "error",
            "code": "invalid_image_asset",
            "category": "asset",
            "message": detail,
            "path": "sections.body.items[0]",
            "args": { "detail": detail, "max": 3.0, "setting": "maxSvgNodes" },
        }])
    );
}

#[test]
fn a_store_the_host_built_is_not_held_to_the_limits() {
    let drawn = in_template(&svg_of(100), &Limits::default()).expect("prepare");
    let again = run_assets(
        &template("src: image"),
        "{}",
        AssetsInput::Prebuilt(drawn.assets),
        &limit("maxImageBytes", 1),
    )
    .expect("prepare");
    assert_eq!((images(&again), wire(&again.diagnostics)), (1, json!([])));
}

/// Prepares a table of `rows` rows, each with one image of its own.
fn cell_images(rows: usize, limits: &Limits) -> Prepared {
    let template = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    \
         box: { x: 0, y: 0, w: 500, h: 700 }\n    items:\n      - type: table\n        \
         data: { key: rows }\n        columns:\n          \
         - { data: { key: img }, type: image, width: 10 }\n";
    let files = BTreeMap::from([("image".to_string(), svg_of(60))]);
    let params = json!({ "rows": vec![json!({ "img": "image" }); rows] }).to_string();
    run_injected(template, &params, &files, limits).expect("prepare")
}

/// The report of a document whose image of row `skipped`, the only one over
/// the limit `max`, is not loaded.
fn capped(max: f64, skipped: usize) -> Value {
    let key = format!("dyn:rows[{skipped}].img");
    json!([
        {
            "severity": "warning",
            "code": "cell_image_assets_capped",
            "category": "limits",
            "message": format!("per-element cell images exceed the {max} cap; the rest are skipped"),
            "path": "sections.body.items[0]",
            "args": { "max": max, "setting": "maxCellImages" },
        },
        {
            "severity": "warning",
            "code": "missing_asset",
            "category": "asset",
            "message": format!("image asset `{key}` was not loaded; item skipped"),
            "path": "sections.body.items[0].columns[0]",
            "args": { "key": key },
        },
    ])
}

#[test]
fn cell_images_of_exactly_the_limit_are_drawn_and_one_more_is_skipped() {
    let two = limit("maxCellImages", 2);
    let at = cell_images(2, &two);
    assert_eq!((images(&at), wire(&at.diagnostics)), (2, json!([])));
    let over = cell_images(3, &two);
    assert_eq!(
        (images(&over), wire(&over.diagnostics)),
        (2, capped(2.0, 2))
    );
}

#[test]
fn a_raised_limit_draws_the_cell_images_the_default_skips() {
    let default = cell_images(1_001, &Limits::default());
    assert_eq!(images(&default), 1_000);
    assert_eq!(wire(&default.diagnostics), capped(1_000.0, 1_000));
    let raised = limit("maxCellImages", 1_001);
    let at = cell_images(1_001, &raised);
    assert_eq!((images(&at), wire(&at.diagnostics)), (1_001, json!([])));
    let over = cell_images(1_002, &raised);
    assert_eq!(images(&over), 1_001);
    assert_eq!(wire(&over.diagnostics), capped(1_001.0, 1_001));
}

#[test]
fn a_document_does_not_keep_the_image_limits_of_the_one_before() {
    let svg = svg_with(4);
    for lowered in [limit("maxImageBytes", 10), limit("maxSvgNodes", 3)] {
        assert!(in_template(&svg, &lowered).is_err());
        assert_drawn(&svg, &Limits::default());
        assert!(in_template(&svg, &lowered).is_err());
    }
    let png = png_start(20, 20, 0);
    let one_pixel = limit("maxImagePixels", 1);
    assert!(in_template(&png, &one_pixel).is_err());
    assert_drawn(&png, &Limits::default());
    assert!(in_template(&png, &one_pixel).is_err());

    let one = limit("maxCellImages", 1);
    assert_eq!(images(&cell_images(2, &one)), 1);
    assert_eq!(images(&cell_images(2, &Limits::default())), 2);
    assert_eq!(images(&cell_images(2, &one)), 1);
}
