//! An `auto` grid column is sized by each cell's width within its
//! `minWidth`/`maxWidth`, plus its left and right margins. A `%` bound or
//! `%` margin of the cell counts as nothing there. The numbers are
//! `(x, w)` of every box in the box index, in document order.

use crate::flex::container_body;

use super::content_sized::{LONG, boxes, container, text};

/// The 260pt grid with the given `columns`: `first`, then a `next` text.
fn grid(columns: &str, first: String) -> (Vec<(f64, f64)>, Vec<String>) {
    let grid = format!("{{ x: 0, y: 0, w: 260, h: 40, type: grid, columns: {columns} }}");
    let children = format!("- {first}\n- {}\n", text("next", ""));
    boxes(&container_body(&grid, &children))
}

/// The boxes of [`grid`] with two `auto` columns.
fn autos(first: String) -> Vec<(f64, f64)> {
    let (got, warnings) = grid("[auto, auto]", first);
    assert!(warnings.is_empty(), "{warnings:?}");
    got
}

#[test]
fn a_cells_min_width_widens_the_column() {
    assert_eq!(
        autos(text("ab", "minWidth: 100")),
        vec![(0.0, 260.0), (0.0, 100.0), (100.0, 24.6)]
    );
}

#[test]
fn a_cells_max_width_narrows_the_column() {
    assert_eq!(
        autos(text(LONG, "maxWidth: 40")),
        vec![(0.0, 260.0), (0.0, 40.0), (40.0, 24.6)]
    );
}

#[test]
fn a_cells_side_margins_are_added_to_the_column() {
    assert_eq!(
        autos(text("ab", "margin: { left: 30, right: 30 }")),
        vec![(0.0, 260.0), (30.0, 13.6), (73.6, 24.6)]
    );
}

#[test]
fn a_cells_authored_width_is_bounded_too() {
    assert_eq!(
        autos(text("ab", "w: 100, maxWidth: 40")),
        vec![(0.0, 260.0), (0.0, 40.0), (40.0, 24.6)]
    );
}

#[test]
fn an_em_margin_is_counted() {
    assert_eq!(
        autos(text("ab", "margin: { left: 2em }")),
        vec![(0.0, 260.0), (20.0, 13.6), (33.6, 24.6)]
    );
}

#[test]
fn a_negative_margin_narrows_the_column() {
    assert_eq!(
        autos(text("ab", "margin: { left: -5 }")),
        vec![(0.0, 260.0), (-5.0, 13.6), (8.6, 24.6)]
    );
}

#[test]
fn bounded_columns_wider_than_the_grid_shrink_together() {
    let grid = "{ x: 0, y: 0, w: 260, h: 40, type: grid, columns: [auto, auto] }";
    let children = format!(
        "- {}\n- {}\n",
        text("ab", "minWidth: 200"),
        text("cd", "minWidth: 200")
    );
    let (got, _) = boxes(&container_body(grid, &children));
    assert_eq!(got, vec![(0.0, 260.0), (0.0, 200.0), (130.0, 200.0)]);
}

#[test]
fn an_fr_column_takes_what_the_bounded_column_leaves() {
    let (got, _) = grid("[auto, 1fr]", text("ab", "minWidth: 100"));
    assert_eq!(got, vec![(0.0, 260.0), (0.0, 100.0), (100.0, 160.0)]);
}

#[test]
fn a_percent_width_is_still_a_share_of_the_grid() {
    assert_eq!(
        autos(text("ab", "w: \"50%\"")),
        vec![(0.0, 260.0), (0.0, 65.0), (130.0, 24.6)]
    );
}

#[test]
fn a_percent_bound_of_a_cell_does_not_size_the_column() {
    assert_eq!(
        autos(text("ab", "minWidth: \"50%\"")),
        vec![(0.0, 260.0), (0.0, 13.6), (13.6, 24.6)]
    );
}

#[test]
fn a_percent_margin_of_a_cell_does_not_size_the_column() {
    assert_eq!(
        autos(text("ab", "margin: { left: \"10%\" }")),
        vec![(0.0, 260.0), (1.36, 12.24), (13.6, 24.6)]
    );
}

#[test]
fn a_percent_margin_inside_a_container_cell_is_a_share_of_the_grid() {
    let cell = container("", &[text("ab", "margin: { left: \"10%\" }")]);
    assert_eq!(
        autos(cell),
        vec![(0.0, 260.0), (0.0, 39.6), (3.96, 35.64), (39.6, 24.6)]
    );
}

#[test]
fn a_cell_with_no_measurable_width_does_not_count_its_min_width() {
    let cell = "{ type: text, text: \"ab\", box: { minWidth: 100 }, \
                style: { writingMode: vertical_rl } }";
    assert_eq!(
        autos(cell.to_string()),
        vec![(0.0, 260.0), (0.0, 100.0), (0.0, 24.6)]
    );
}

#[test]
fn a_cells_negative_bound_is_ignored_and_warned_once() {
    let (got, warnings) = grid("[auto, auto]", text("ab", "minWidth: -5"));
    assert_eq!(got, vec![(0.0, 260.0), (0.0, 13.6), (13.6, 24.6)]);
    assert_eq!(
        warnings,
        vec!["minWidth resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn a_negative_bound_inside_a_container_cell_is_warned_once() {
    let cell = container("", &[text("ab", "minWidth: -5")]);
    let (got, warnings) = grid("[auto, auto]", cell);
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 13.6), (0.0, 13.6), (13.6, 24.6)]
    );
    assert_eq!(
        warnings,
        vec!["minWidth resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn the_widest_cell_of_a_column_decides_its_width() {
    let grid = "{ x: 0, y: 0, w: 260, h: 40, type: grid, columns: [auto, auto] }";
    let children = format!(
        "- {}\n- {}\n- {}\n",
        text("ab", "w: 100"),
        text("next", ""),
        text("cd", "w: 40")
    );
    let (got, _) = boxes(&container_body(grid, &children));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 100.0), (100.0, 24.6), (0.0, 40.0)]
    );
}

#[test]
fn a_spanning_cell_does_not_widen_an_auto_column() {
    let grid = "{ x: 0, y: 0, w: 260, h: 40, type: grid, columns: [auto, auto] }";
    let children = format!(
        "- {}\n- {}\n- {}\n",
        text("wide", "columnSpan: 2, minWidth: 100"),
        text("ab", ""),
        text("next", "")
    );
    let (got, _) = boxes(&container_body(grid, &children));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 100.0), (0.0, 13.6), (13.6, 24.6)]
    );
}
