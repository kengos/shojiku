//! `type: char_grid` end to end (`src/engine/char_grid.rs`): cell
//! placement (`cells`), end alignment (`align`), vertical writing
//! (`vertical`), ruby (`ruby`, `ruby_sheets`), sheet pagination (`paginate`), aozora
//! sheet breaks (`sheet_break`), hostile-input guards (`guards`), and text
//! that is drawn to its end or reported (`whole_text`).

use crate::common::*;

mod align;
mod cells;
mod combine;
mod containers;
mod guards;
mod large;
mod paginate;
mod placement;
mod ruby;
mod ruby_sheets;
mod sheet_break;
mod vertical;
mod whole_text;

/// The stroked cell rects (the マス目), distinct from fills.
pub(super) fn grid_rects(page: &LayoutPage) -> Vec<&RectShape> {
    rect_shapes(page)
        .into_iter()
        .filter(|r| r.stroke.is_some() && r.fill.is_none())
        .collect()
}

/// A one-item flow template on a margin-less custom page, with the
/// fixed-pitch face (every full-width glyph exactly 1em) so positions
/// are metric-exact.
pub(super) fn grid_template(page_w: f64, page_h: f64, item_lines: &str) -> String {
    format!(
        "page:\n  size: {{ w: {page_w}, h: {page_h} }}\n  margin: 0\nsections:\n  body:\n    type: flow\n    items:\n      - type: char_grid\n        style: {{ fontFamily: biz-ud-gothic, fontSize: 10 }}\n{item_lines}"
    )
}

/// The main cell block: the text block with the item's 10pt font size
/// (ruby blocks are smaller).
pub(super) fn main_block(page: &LayoutPage) -> &TextBlock {
    text_blocks(page)
        .into_iter()
        .find(|b| b.font_size == 10.0)
        .expect("main cell block")
}

/// A column container (auto height) holding a 3-char, 10-line `char_grid`
/// of 10pt cells (100pt tall) with `grid_box` as its box body, then a 10pt
/// rect. Returns the rect's y and the `(y, h)` of the grid's box in the box
/// index.
fn rect_y_and_box_after_a_grid(grid_box: &str) -> (f64, (f64, f64)) {
    let yaml = format!(
        "page: {{ size: {{ w: 300, h: 300 }}, margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: {{ x: 0, y: 0, w: 200 }}\n        items:\n          - id: g\n            type: char_grid\n            text: abc\n            grid: {{ charsPerLine: 3, lines: 10, cellSize: 10 }}\n            style: {{ fontFamily: biz-ud-gothic, fontSize: 10 }}\n            box: {{ w: 60, {grid_box} }}\n          - type: rect\n            style: {{ borderWidth: 1 }}\n            box: {{ w: 20, h: 10 }}\n"
    );
    let out = run_full(&yaml, json!({}));
    assert!(!out.diagnostics.has_errors(), "{:?}", out.diagnostics);
    let placed = crate::boxes::find(&out.boxes.pages[0], "g");
    // The grid draws its own rects first; the 10pt rect is the last.
    let rect = rect_shapes(&out.document.pages[0])
        .last()
        .expect("the rect")
        .y;
    (rect, (placed.border.y, placed.border.h))
}

#[test]
fn a_flex_grow_char_grid_is_drawn_at_the_flex_grow_share_of_the_column() {
    // The 100pt column gives the grid the 80pt left by the 20pt rect.
    let yaml = "page: { margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: { x: 0, y: 0, w: 200, h: 100 }\n        items:\n          - id: g\n            type: char_grid\n            text: abc\n            grid: { charsPerLine: 3, lines: 1, cellSize: 10 }\n            box: { flexGrow: 1 }\n          - type: rect\n            style: { borderWidth: 1 }\n            box: { w: 20, h: 20 }\n";
    let out = run_full(yaml, json!({}));
    assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    let placed = crate::boxes::find(&out.boxes.pages[0], "g");
    assert_eq!(
        (
            rect_shapes(&out.document.pages[0])
                .last()
                .expect("the rect")
                .y,
            (placed.border.y, placed.border.h)
        ),
        (80.0, (0.0, 80.0))
    );
}

#[test]
fn an_auto_height_char_grid_is_clamped_to_max_height() {
    // The grid is 100pt tall; maxHeight 25 makes its box 25pt.
    assert_eq!(
        rect_y_and_box_after_a_grid("maxHeight: 25"),
        (25.0, (0.0, 25.0))
    );
}

#[test]
fn an_auto_height_char_grid_shorter_than_min_height_is_drawn_at_min_height() {
    assert_eq!(
        rect_y_and_box_after_a_grid("minHeight: 150"),
        (150.0, (0.0, 150.0))
    );
}

#[test]
fn a_char_grid_in_a_stretch_row_takes_the_row_height() {
    // `alignItems` defaults to `stretch`, so a grid without an authored
    // `h` has a box as tall as the 150pt row.
    let yaml = "page: { size: { w: 300, h: 300 }, margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: { x: 0, y: 0, w: 200, h: 150, direction: row }\n        items:\n          - id: g\n            type: char_grid\n            text: abc\n            grid: { charsPerLine: 3, lines: 10, cellSize: 10 }\n            style: { fontFamily: biz-ud-gothic, fontSize: 10 }\n            box: { w: 60 }\n";
    let out = run_full(yaml, json!({}));
    assert!(!out.diagnostics.has_errors(), "{:?}", out.diagnostics);
    let placed = crate::boxes::find(&out.boxes.pages[0], "g");
    assert_eq!((placed.border.y, placed.border.h), (0.0, 150.0));
}
