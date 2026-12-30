//! The range of numbers and the count of entries each key takes, as the
//! standard JSON Schema keywords, from the engine's own constants.
//!
//! A length has an upper end everywhere: the size past which the engine drops
//! a resolved length (a corner radius is shrunk to its box instead, so any
//! larger one draws the same). [`extensions`] writes it on every key the
//! catalog gives a length, so a new one has it too. The lower end is the key's own, and
//! every length and every number of points is in one of two tables:
//! [`RANGES`], or [`NEGATIVE`] with why.
//!
//! A range is in points. It holds the number of a value and says nothing of a
//! string (`20000pt`), as JSON Schema has it; a reader that offers units
//! resolves the string first.

use super::{Extension, ext};
use serde_json::{Value, json};
use shojiku_core::facts::{self, ScalarRange};
use shojiku_core::{
    MAX_BINDINGS, MAX_CHAR_GRID_CELLS, MAX_DOCUMENT_ENTRIES, MAX_FORMATS, MAX_GRID_TRACKS,
    MAX_IMPOSITION_PER_PAGE, MAX_PAGE_PT, MAX_ROW_CONDITIONAL_STYLES, MAX_RUBY_ENTRIES,
    MAX_RUBY_LEN, MAX_SPANS, MAX_STYLES,
};
use shojiku_layout_box::MAX_RESOLVED_PT;
use std::collections::BTreeSet;

mod lengths;
#[cfg(test)]
mod tests;

/// The keyword on a grid whose two counts are held together: `keys`, and the
/// `max` of their product.
pub const MAX_CELLS: &str = "x-shojiku-max-cells";

/// The lower end is a value the key takes.
const FROM: &str = "minimum";
/// The lower end is the first value it does not take.
const ABOVE: &str = "exclusiveMinimum";

/// The keys whose numbers stop at zero, each with the keyword that says it.
/// The other keys of `Style` and `LineStyle` with a range take theirs from
/// `shojiku_core::facts`, which the engine reads too.
const RANGES: &[(&str, &str)] = &[
    ("Style.borderRadius", FROM),
    ("Item.text.rubySize", ABOVE),
    ("Item.char_grid.rubySize", ABOVE),
    ("CharGridSpec.cellSize", ABOVE),
    ("CharGridSpec.charGap", FROM),
    ("CharGridSpec.lineGap", FROM),
    ("PageSize.w", ABOVE),
    ("PageSize.h", ABOVE),
    ("GridSpec.gap", FROM),
    ("GridSpec.columnGap", FROM),
    ("GridSpec.rowGap", FROM),
    ("Item.repeat_flow.gap", FROM),
    ("Body.flow.gap", FROM),
    ("Column.width", FROM),
    ("Item.table.cellPadding", FROM),
    ("RowSpec.height", FROM),
    ("RowSpec.minHeight", FROM),
    ("TableHeaderSpec.height", FROM),
    ("OptBox.minWidth", FROM),
    ("OptBox.maxWidth", FROM),
    ("OptBox.minHeight", FROM),
    ("OptBox.maxHeight", FROM),
    ("OptBox.gap", FROM),
    ("OptBox.columnGap", FROM),
    ("OptBox.rowGap", FROM),
    ("OptBox.flexGrow", FROM),
    ("GridTrack", FROM),
    ("InsetSpec", FROM),
    ("InsetSpec.top", FROM),
    ("InsetSpec.right", FROM),
    ("InsetSpec.bottom", FROM),
    ("InsetSpec.left", FROM),
];

/// The lengths and numbers of points that may be negative, and what that is.
pub const NEGATIVE: &[(&str, &str)] = &[
    ("OptBox.x", "left of the parent's edge"),
    ("OptBox.y", "above the parent's edge"),
    (
        "OptBox.w",
        "read as it is; the item is laid out all the same",
    ),
    (
        "OptBox.h",
        "read as it is; the item is laid out all the same",
    ),
    ("BoxSpec.x", "left of the page area"),
    ("BoxSpec.y", "above the page area"),
    (
        "BoxSpec.w",
        "read as it is; the body is laid out all the same",
    ),
    (
        "BoxSpec.h",
        "read as it is; the body is laid out all the same",
    ),
    ("PointSpec.x", "left of the parent's edge"),
    ("PointSpec.y", "above the parent's edge"),
    (
        "EdgeSpec",
        "a margin that pulls the neighbours in, as in CSS",
    ),
    ("EdgeMapRepr.top", "a margin that pulls the item up"),
    ("EdgeMapRepr.right", "a margin that widens the item"),
    ("EdgeMapRepr.bottom", "a margin that pulls the next item up"),
    ("EdgeMapRepr.left", "a margin that pulls the item left"),
    ("TextMark.padding", "a mark drawn inside the text's edges"),
    ("Style.letterSpacing", "tighter letters, as in CSS"),
    ("AnchorOffset.x", "a shift to the left"),
    ("AnchorOffset.y", "a shift up"),
    ("Band.height", "nothing: the layout does not read it"),
];

/// The whole numbers that start at one, and the most each may be.
const FROM_ONE: &[(&str, Option<usize>)] = &[
    ("GridSpec.columns", Some(MAX_IMPOSITION_PER_PAGE)),
    ("GridSpec.rows", Some(MAX_IMPOSITION_PER_PAGE)),
    ("CharGridSpec.charsPerLine", Some(MAX_CHAR_GRID_CELLS)),
    ("CharGridSpec.lines", Some(MAX_CHAR_GRID_CELLS)),
    ("HeaderGroup.span", None),
    ("OptBox.columnSpan", Some(MAX_GRID_TRACKS)),
    ("OptBox.rowSpan", Some(MAX_GRID_TRACKS)),
    ("TrackSpec.@integer", Some(MAX_GRID_TRACKS)),
];

/// The most entries of a map or a list, or characters of a string.
const COUNTS: &[(&str, &str, usize)] = &[
    ("Item.text.bindings", "maxProperties", MAX_BINDINGS),
    ("Item.image.bindings", "maxProperties", MAX_BINDINGS),
    ("Item.qr_code.bindings", "maxProperties", MAX_BINDINGS),
    ("Item.list.bindings", "maxProperties", MAX_BINDINGS),
    ("Item.char_grid.bindings", "maxProperties", MAX_BINDINGS),
    ("Item.text.spans", "maxItems", MAX_SPANS),
    ("Item.text.ruby", "maxItems", MAX_RUBY_ENTRIES),
    ("RubyPair.base", "maxLength", MAX_RUBY_LEN),
    ("RubyPair.text", "maxLength", MAX_RUBY_LEN),
    (
        "RowSpec.conditionalStyles",
        "maxItems",
        MAX_ROW_CONDITIONAL_STYLES,
    ),
    ("TrackSpec.@array", "maxItems", MAX_GRID_TRACKS),
    ("Template.styles", "maxProperties", MAX_STYLES),
    ("Template.formats", "maxProperties", MAX_FORMATS),
    ("DocumentMeta.keywords", "maxItems", MAX_DOCUMENT_ENTRIES),
    ("DocumentMeta.authors", "maxItems", MAX_DOCUMENT_ENTRIES),
];

/// The grids whose cells are counted: the two keys and the most their product
/// may be.
const CELLS: [(&str, [&str; 2], usize); 2] = [
    ("GridSpec", ["columns", "rows"], MAX_IMPOSITION_PER_PAGE),
    (
        "CharGridSpec",
        ["charsPerLine", "lines"],
        MAX_CHAR_GRID_CELLS,
    ),
];

/// Every range and count keyword `catalog`'s shapes do not already carry.
pub fn extensions(catalog: &Value) -> Vec<Extension> {
    let mut out = style_ranges();
    out.extend(RANGES.iter().map(|(node, low)| ext(*node, low, json!(0.0))));
    for side in ["PageSize.w", "PageSize.h"] {
        out.push(ext(side, "maximum", json!(MAX_PAGE_PT)));
    }
    let narrower: BTreeSet<String> = out
        .iter()
        .filter(|row| row.keyword == "maximum")
        .map(|row| row.node.clone())
        .collect();
    for node in lengths::nodes(catalog) {
        if narrower.contains(&node) {
            continue;
        }
        if NEGATIVE.iter().any(|(negative, _)| *negative == node) {
            out.push(ext(&node, FROM, json!(-MAX_RESOLVED_PT)));
        }
        out.push(ext(node, "maximum", json!(MAX_RESOLVED_PT)));
    }
    for (node, most) in FROM_ONE {
        out.push(ext(*node, FROM, json!(1)));
        out.extend(most.map(|most| ext(*node, "maximum", json!(most))));
    }
    out.extend(
        COUNTS
            .iter()
            .map(|(node, word, most)| ext(*node, word, json!(most))),
    );
    out.extend(
        CELLS
            .iter()
            .map(|(node, keys, most)| ext(*node, MAX_CELLS, json!({ "keys": keys, "max": most }))),
    );
    out
}

fn style_ranges() -> Vec<Extension> {
    let mut out = Vec::new();
    for key in facts::keys() {
        if let Some(range) = facts::range(key) {
            bounds(&mut out, &format!("Style.{}", key.as_str()), range);
        }
    }
    bounds(&mut out, "LineStyle.width", facts::LINE_WIDTH);
    bounds(&mut out, "LineStyle.opacity", facts::OPACITY);
    out
}

fn bounds(out: &mut Vec<Extension>, node: &str, range: ScalarRange) {
    let low = if range.min_exclusive { ABOVE } else { FROM };
    out.push(ext(node, low, json!(range.min)));
    out.push(ext(node, "maximum", json!(range.max)));
}
