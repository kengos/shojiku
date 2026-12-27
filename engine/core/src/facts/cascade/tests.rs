//! The whole table of `below`, written out: each surface with the rows its
//! inherited keys, its `verticalAlign` and its other keys have. What the engine
//! draws is held to it in `shojiku-authoring`.

use super::*;
use crate::facts::{keys, surfaces};
use ColumnContent as C;
use StyleKey::{FontSize, TextAlign, VerticalAlign};

/// `part: layer layer`, one after the other.
fn written(surface: Surface, key: StyleKey) -> String {
    let rows = below(surface, key).iter().map(|row| {
        let layers: Vec<&str> = row.layers.iter().map(|layer| layer.as_str()).collect();
        format!("{}: {}", row.part.as_str(), layers.join(" "))
    });
    rows.collect::<Vec<_>>().join("; ")
}

/// A surface with its rows for the inherited keys but `textAlign`, for
/// `textAlign`, for `verticalAlign` and for every other key.
type Rows = (Surface, [&'static str; 4]);

const OUTER: &str = "own: outer defaults";
const LABEL_ROW: &str = "label: header table outer defaults";

const TABLE_LAYERS: [Rows; 8] = [
    (
        Header,
        [
            "own: table outer defaults",
            "own: table outer defaults",
            "own: table",
            "",
        ],
    ),
    (
        HeaderGroup,
        [
            "own: table outer defaults",
            "own: table outer defaults",
            "own: table",
            "",
        ],
    ),
    (
        Row,
        [
            "body: table outer defaults",
            "body: table outer defaults",
            "body: table",
            "",
        ],
    ),
    (
        RowLayer,
        [
            "body: row table outer defaults",
            "body: row table outer defaults",
            "body: row table",
            "own: row",
        ],
    ),
    (
        Column(C::Text),
        [
            "body: row table outer defaults",
            "body: row table outer defaults; label: header table outer defaults",
            "body: row table; label: header table",
            "",
        ],
    ),
    (
        Column(C::Cell),
        [
            "content: row table outer defaults",
            "content: row table outer defaults; label: header table outer defaults",
            "label: header table",
            "",
        ],
    ),
    (
        Column(C::QrCode),
        ["", LABEL_ROW, "label: header table", ""],
    ),
    (Column(C::Image), ["", LABEL_ROW, "label: header table", ""]),
];

/// The surfaces that are not a table's own layers.
fn others(surface: Surface) -> [&'static str; 4] {
    match surface {
        Item(ItemKind::CharGrid) => [OUTER, "", "", ""],
        Item(_) => [OUTER, OUTER, "", ""],
        Span => ["run: textItem outer defaults", "", "", "run: textItem"],
        _ => ["", "", "", ""],
    }
}

#[test]
fn every_surface_has_these_rows() {
    for surface in surfaces() {
        let table = TABLE_LAYERS.iter().find(|(listed, _)| *listed == surface);
        let [inherited, aligned, vertical, other] =
            table.map_or(others(surface), |(_, rows)| *rows);
        for key in keys() {
            let expected = match key {
                _ if !takes(surface, key) => "",
                FontSize if surface == Item(ItemKind::CharGrid) => "",
                TextAlign => aligned,
                VerticalAlign => vertical,
                _ if inherits(key) => inherited,
                _ => other,
            };
            assert_eq!(written(surface, key), expected, "{surface:?} {key:?}");
        }
    }
}
