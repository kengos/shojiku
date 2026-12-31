//! Which images that cannot be used count toward `maxCellImages`: one that
//! the decoder of its format refuses, once, when a cell is the first to name
//! it, and no other.

use super::*;
use crate::raster::test_support::WEBP_LOSSY_SCALED_HEIGHT;
use shojiku_core::limit::Set;

/// A `data:` URI of a WebP that ends in its pixels, after `length` bytes.
fn refused(length: usize) -> String {
    let file = &WEBP_LOSSY_SCALED_HEIGHT[..length];
    format!("data:image/webp;base64,{}", STANDARD.encode(file))
}

/// The report of [`refused`] at `path`.
fn unusable(code: &str, path: &str) -> String {
    format!("{code} {path}: inline image: unsupported or malformed image data: Corrupt bitstream")
}

fn capped(max: usize, path: &str) -> String {
    format!(
        "cell_image_assets_capped {path}: per-element cell images exceed the {max} cap; the rest \
         are skipped"
    )
}

/// The keys of what these items of a flow body load under these limits, with
/// the injected files, and the report.
fn load(
    limits: &[(&str, u64)],
    items: &str,
    params: &Value,
    files: &[(&str, Vec<u8>)],
) -> (Vec<String>, Vec<String>) {
    let template = parse_template(&format!(
        "sections:\n  body:\n    type: flow\n    box: {{ x: 0, y: 0, w: 500, h: 700 }}\n    \
         items:\n{items}"
    ))
    .expect("template");
    let mut set = ImageLimits::default();
    for (key, value) in limits {
        assert_eq!(set.set(key, *value), Set::Done, "{key}");
    }
    let files = files
        .iter()
        .map(|(name, file)| (name.to_string(), file.clone()));
    let (store, diags) = prepare_assets_injected(
        &template,
        params,
        &AssetPolicy::default(),
        &set,
        &files.collect(),
    );
    let report = diags.iter().map(|d| {
        let path = d.path.as_deref().unwrap_or("-");
        format!("{} {path}: {}", d.code, d.message)
    });
    let candidates = [
        "dyn:rows[0].img",
        "dyn:rows[1].img",
        "dyn:rows[2].img",
        "dyn:cells[0].img",
    ];
    let keys = candidates.into_iter().filter(|key| store.contains(key));
    let keys: Vec<String> = keys.map(String::from).collect();
    assert_eq!(keys.len(), store.len());
    (keys, report.collect())
}

/// A table of `rows` with these columns.
fn table(columns: &str) -> String {
    format!("      - type: table\n        data: {{ key: rows }}\n        columns:\n{columns}")
}

const COLUMN: &str = "          - { data: { key: img }, type: image }\n";

/// A `repeat` of `cells` with one image.
const REPEAT: &str = "      - type: repeat\n        data: { key: cells }\n        cell:\n          \
     items:\n            - { type: image, box: { w: 9, h: 9 }, data: { key: img } }\n";

const IN_TABLE: &str = "sections.body.items[0]";
const IN_REPEAT: &str = "sections.body.items[1].cell.items[0]";

#[test]
fn an_image_refused_in_a_table_takes_the_place_of_one_in_a_repeat() {
    let params = json!({ "rows": [{ "img": refused(44) }], "cells": [{ "img": png_data_uri() }] });
    let items = table(COLUMN) + REPEAT;
    assert_eq!(
        load(&[("maxCellImages", 1)], &items, &params, &[]),
        (
            vec![],
            vec![
                unusable("invalid_image_data", IN_TABLE),
                capped(1, IN_REPEAT)
            ]
        )
    );
}

#[test]
fn two_columns_that_name_one_refused_image_count_it_once() {
    let params = json!({ "rows": [{ "img": refused(44) }], "cells": [{ "img": png_data_uri() }] });
    let items = table(&COLUMN.repeat(2)) + REPEAT;
    assert_eq!(
        load(&[("maxCellImages", 2)], &items, &params, &[]),
        (
            vec!["dyn:cells[0].img".to_string()],
            vec![unusable("invalid_image_data", IN_TABLE)]
        )
    );
}

#[test]
fn two_names_of_one_refused_file_count_once() {
    let files = [
        ("bad", WEBP_LOSSY_SCALED_HEIGHT[..44].to_vec()),
        ("good", tiny_png(4, 4)),
    ];
    let params = json!({ "rows": [{ "img": "bad" }, { "img": "./bad" }, { "img": "good" }] });
    let refusal = |name: &str| {
        format!(
            "invalid_image_data {IN_TABLE}: asset `{name}`: unsupported or malformed image data: \
             Corrupt bitstream"
        )
    };
    assert_eq!(
        load(&[("maxCellImages", 2)], &table(COLUMN), &params, &files),
        (
            vec!["dyn:rows[2].img".to_string()],
            vec![refusal("bad"), refusal("./bad")]
        )
    );
}

#[test]
fn an_image_that_is_not_one_of_a_row_does_not_count() {
    let columns =
        "          - { data: { key: stamp, scope: document }, type: image }\n".to_string();
    let items = format!(
        "      - {{ type: image, box: {{ w: 9, h: 9 }}, src: '{}' }}\n      \
         - {{ type: image, box: {{ w: 9, h: 9 }}, data: {{ key: logo }} }}\n{}",
        refused(44),
        table(&(columns + COLUMN))
    );
    let params = json!({
        "logo": refused(46),
        "stamp": refused(48),
        "rows": [{ "img": png_data_uri() }],
    });
    assert_eq!(
        load(&[("maxCellImages", 1)], &items, &params, &[]),
        (
            vec!["dyn:rows[0].img".to_string()],
            vec![
                unusable("invalid_image_asset", "sections.body.items[0]"),
                unusable("invalid_image_data", "sections.body.items[1]"),
                unusable("invalid_image_data", "sections.body.items[2]"),
            ]
        )
    );
}

#[test]
fn an_image_over_the_pixel_limit_does_not_count() {
    let files = [("large", tiny_png(2, 1)), ("good", tiny_png(1, 1))];
    let params = json!({ "rows": [{ "img": "large" }, { "img": "good" }] });
    assert_eq!(
        load(
            &[("maxCellImages", 1), ("maxImagePixels", 1)],
            &table(COLUMN),
            &params,
            &files
        ),
        (
            vec!["dyn:rows[1].img".to_string()],
            vec![format!(
                "invalid_image_data {IN_TABLE}: asset `large`: image is 2x1px which exceeds the 1 \
                 pixel cap"
            )]
        )
    );
}
