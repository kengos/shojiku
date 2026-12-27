//! Where a style key has no effect or a smaller one, and the items that
//! `box.padding` does not move.
//!
//! `shojiku_core::facts::takes` answers which style keys change a surface's
//! output at all; these rows narrow that answer. Layout does not read them.
//! The tests lay out every surface with and without the keys listed here and
//! compare what is drawn.
//!
//! Among what is not stated here: a text's `mark:` is not drawn on vertical
//! text; a table uses `borderStyle` only with a per-side `borderWidth`; a
//! table's `verticalAlign` moves horizontal text cells only, not vertical
//! text, a QR code, an image or what a `cell:` column holds, and the same holds
//! for one on the body row or a column; the `opacity` of a body row, of a layer
//! over it and of a QR code column fades fills and borders and leaves what the
//! cells hold opaque; and a slant made from an upright face is not drawn on
//! vertical text.

use super::{Extension, ext};
use serde_json::{Value, json};
use shojiku_core::{StyleKey, TextCombineUpright, TextOverflow, WritingMode};

#[cfg(test)]
mod tests;

/// A `text` item with at least one span is laid out by code of its own. The
/// keywords written on `spans` are about that ITEM's `style:`, not about each
/// span's.
const SPANS: &str = "Item.text.spans";

/// The style keys that act in vertical text only. What counts is the writing
/// mode of the text the value reaches, so a horizontal container still passes
/// them on to the vertical text it holds.
const VERTICAL_ONLY: [StyleKey; 2] = [StyleKey::TextOrientation, StyleKey::TextCombineUpright];

/// The items whose drawing fills the whole box, whatever its `padding`.
const IGNORES_PADDING: [&str; 3] = ["Item.rect", "Item.ellipse", "Item.checkbox"];

/// The surfaces whose `opacity` fades their own fill and border, and leaves
/// what they hold opaque. `ContainerItem` is a `repeat`'s cell, a
/// `repeat_flow`'s item and a table column's `cell`.
const DECORATION_ONLY_OPACITY: [&str; 3] = ["Item.qr_code", "Item.container", "ContainerItem"];

/// The rows of a table that hold labels alone. A label of vertical text starts
/// at the top of its row, whatever its `verticalAlign`. A body row and a column
/// carry no such keyword, as each of their cells and labels may run its own way.
const LABEL_ROWS: [&str; 2] = ["TableHeaderSpec.style", "HeaderGroup.style"];

/// Every keyword these rows put into the catalog.
pub fn extensions() -> Vec<Extension> {
    let vertical = json!({ StyleKey::WritingMode.as_str(): WritingMode::VerticalRl });
    let mut out: Vec<Extension> = VERTICAL_ONLY
        .iter()
        .map(|key| {
            let node = format!("Style.{}", key.as_str());
            ext(node, "x-shojiku-effective-when", vertical.clone())
        })
        .collect();
    out.push(ext(
        SPANS,
        "x-shojiku-style-effective-when",
        json!({ StyleKey::HangingPunctuation.as_str(): vertical }),
    ));
    let horizontal = json!({ StyleKey::WritingMode.as_str(): WritingMode::HorizontalTb });
    for node in LABEL_ROWS {
        out.push(ext(
            node,
            "x-shojiku-style-effective-when",
            json!({ StyleKey::VerticalAlign.as_str(): horizontal }),
        ));
    }
    for node in IGNORES_PADDING {
        out.push(ext(node, "x-shojiku-ignores-padding", json!(true)));
    }
    out.push(ext(
        "Item.char_grid",
        "x-shojiku-not-inherited",
        keys(&[StyleKey::FontSize, StyleKey::TextAlign]),
    ));
    for node in DECORATION_ONLY_OPACITY {
        out.push(ext(
            node,
            "x-shojiku-decoration-only",
            keys(&[StyleKey::Opacity]),
        ));
    }
    out.push(ext(
        "Item.char_grid",
        "x-shojiku-inert-values",
        json!({ StyleKey::TextCombineUpright.as_str(): [TextCombineUpright::All] }),
    ));
    out.push(ext(
        SPANS,
        "x-shojiku-inert-values",
        json!({ StyleKey::TextOverflow.as_str(): [TextOverflow::Shrink, TextOverflow::Ellipsis] }),
    ));
    out
}

fn keys(keys: &[StyleKey]) -> Value {
    json!(keys.iter().map(|key| key.as_str()).collect::<Vec<&str>>())
}
