//! Images with a `src:` over 1,000 characters: the drawn image and
//! `missing_asset` name the asset by the digest of the text.

use crate::common::*;
use shojiku_image::{AssetPolicy, ImageLimits, prepare_assets};

/// The key of `long_svg(4)`, with the SHA-256 `sha256sum` gives for its text.
const KEY_OF_SIDE_4: &str =
    "src-sha256:99189d0a5987c82ad187d22353ea159963a9cd6b9c1d50769f3075faeca1437f";

/// The key of `long_svg(5)`, likewise.
const KEY_OF_SIDE_5: &str =
    "src-sha256:00506634c2c99124926dc9862c1916341a47529dd4d1e265d37a4700cbbfc725";

/// An SVG over 1,000 characters with a square of side `side`.
fn long_svg(side: u32) -> String {
    let padding = " ".repeat(1000);
    format!("<svg viewBox='0 0 8 8'>{padding}<rect width='{side}' height='{side}'/></svg>")
}

/// A `repeat` of two cells, each with the images `first` and `second`.
fn template(first: &str, second: &str) -> String {
    let image = |src: &str| {
        format!(
            "            - {{ type: image, box: {{ w: 10, h: 10 }}, src: {} }}\n",
            json!(src)
        )
    };
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 400, h: 600 }}\n    items:\n      - type: repeat\n        \
         data: {{ key: cells }}\n        grid: {{ columns: 2, rows: 1 }}\n        cell:\n          \
         items:\n{}{}",
        image(first),
        image(second)
    )
}

fn params() -> Value {
    json!({ "cells": [{}, {}] })
}

/// The asset ids of the images on the first page, in drawing order.
fn drawn_ids(doc: &LayoutDocument) -> Vec<String> {
    fn walk(items: &[LayoutItem], ids: &mut Vec<String>) {
        for item in items {
            match item {
                LayoutItem::Clip(clip) => walk(&clip.items, ids),
                LayoutItem::Image(shape) => ids.push(shape.asset_id.clone()),
                _ => {}
            }
        }
    }
    let mut ids = Vec::new();
    walk(&doc.pages[0].items, &mut ids);
    ids
}

#[test]
fn every_cell_draws_its_images_under_the_ids_they_were_loaded_with() {
    let yaml = template(&long_svg(4), &long_svg(5));
    let parsed = parse_template(&yaml).expect("template");
    let (assets, found) = prepare_assets(
        &parsed,
        &params(),
        &AssetPolicy::default(),
        &ImageLimits::default(),
        None,
    );
    assert!(found.is_empty(), "{found:?}");
    let (doc, diags) = run_with_assets(&yaml, params(), Some(&assets));
    assert!(diags.is_empty(), "{diags:?}");
    let ids = drawn_ids(&doc);
    assert_eq!(
        ids,
        [KEY_OF_SIDE_4, KEY_OF_SIDE_5, KEY_OF_SIDE_4, KEY_OF_SIDE_5]
    );
    assert!(ids.iter().all(|id| assets.contains(id)));
}

#[test]
fn missing_asset_names_a_long_src_by_its_digest() {
    let (_, diags) = run(&template(&long_svg(4), "logo.png"), params());
    let missing: Vec<_> = diags
        .iter()
        .filter(|d| d.code == "missing_asset")
        .map(|d| (d.message.as_str(), json!(d.args)))
        .collect();
    assert_eq!(
        missing,
        [
            (
                "image asset `src-sha256:\
                 99189d0a5987c82ad187d22353ea159963a9cd6b9c1d50769f3075faeca1437f\
                 ` was not loaded; item skipped",
                json!({ "key": KEY_OF_SIDE_4 }),
            ),
            (
                "image asset `src:logo.png` was not loaded; item skipped",
                json!({ "key": "src:logo.png" }),
            ),
        ]
    );
}
