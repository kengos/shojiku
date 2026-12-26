//! A container sized by its content (no `w`, in a row or an `auto` grid
//! column) measures each child within its `minWidth`/`maxWidth`. A `%`
//! bound has no width to resolve against there and is left out. The
//! numbers are `(x, w)` of every box in the box index, in document order.

use crate::common::*;
use crate::flex::container_body;

const ROW: &str = "{ x: 0, y: 0, w: 260, h: 40, direction: row }";
pub(super) const LONG: &str = "aaaa bbbb cccc dddd eeee";

/// Every box's `(x, w)` to 2 decimals, and every `invalid_size_bound`
/// message.
pub(super) fn boxes(yaml: &str) -> (Vec<(f64, f64)>, Vec<String>) {
    let out = run_full(yaml, json!({}));
    assert!(!out.diagnostics.has_errors(), "{:?}", out.diagnostics);
    let round = |v: f64| (v * 100.0).round() / 100.0;
    let boxes = out.boxes.pages[0]
        .iter()
        .map(|b| (round(b.border.x), round(b.border.w)))
        .collect();
    let warnings = out
        .diagnostics
        .iter()
        .filter(|d| d.code == "invalid_size_bound")
        .map(|d| d.message.clone())
        .collect();
    (boxes, warnings)
}

pub(super) fn text(content: &str, bx: &str) -> String {
    format!("{{ type: text, text: \"{content}\", box: {{ {bx} }}, style: {{ fontSize: 10 }} }}")
}

pub(super) fn container(bx: &str, items: &[String]) -> String {
    format!(
        "{{ type: container, box: {{ {bx} }}, items: [{}] }}",
        items.join(", ")
    )
}

/// The 260pt row: `first`, then a `next` text.
fn row(first: String) -> (Vec<(f64, f64)>, Vec<String>) {
    let children = format!("- {first}\n- {}\n", text("next", ""));
    boxes(&container_body(ROW, &children))
}

#[test]
fn max_width_narrows_the_container_around_its_child() {
    let (got, warnings) = row(container("", &[text(LONG, "maxWidth: 40")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 40.0), (0.0, 40.0), (40.0, 24.6)]
    );
    assert!(warnings.is_empty(), "{warnings:?}");
}

#[test]
fn min_width_widens_the_container_around_its_child() {
    let (got, _) = row(container("", &[text("ab", "minWidth: 100")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 100.0), (0.0, 100.0), (100.0, 24.6)]
    );
}

#[test]
fn an_authored_child_width_is_bounded_too() {
    let (got, _) = row(container("", &[text("ab", "w: 100, maxWidth: 40")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 40.0), (0.0, 40.0), (40.0, 24.6)]
    );
}

#[test]
fn min_width_wins_over_max_width() {
    let (got, _) = row(container("", &[text("ab", "minWidth: 80, maxWidth: 40")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 80.0), (0.0, 80.0), (80.0, 24.6)]
    );
}

#[test]
fn a_bound_reaches_through_nested_containers() {
    let inner = container("", &[text(LONG, "maxWidth: 40")]);
    let (got, _) = row(container("", &[inner]));
    assert_eq!(
        got,
        vec![
            (0.0, 260.0),
            (0.0, 40.0),
            (0.0, 40.0),
            (0.0, 40.0),
            (40.0, 24.6)
        ]
    );
}

#[test]
fn a_nested_containers_own_bound_counts() {
    let inner = container("maxWidth: 40", &[text(LONG, "")]);
    let (got, _) = row(container("", &[inner]));
    assert_eq!(
        got,
        vec![
            (0.0, 260.0),
            (0.0, 40.0),
            (0.0, 40.0),
            (0.0, 40.0),
            (40.0, 24.6)
        ]
    );
}

#[test]
fn a_column_is_as_wide_as_its_widest_bounded_child() {
    let (got, _) = row(container(
        "direction: column",
        &[text(LONG, "maxWidth: 40"), text("ab", "minWidth: 100")],
    ));
    assert_eq!(
        got,
        vec![
            (0.0, 260.0),
            (0.0, 100.0),
            (0.0, 40.0),
            (0.0, 100.0),
            (100.0, 24.6)
        ]
    );
}

#[test]
fn a_row_adds_up_its_bounded_children() {
    let (got, _) = row(container(
        "direction: row, gap: 5",
        &[text(LONG, "maxWidth: 40"), text("ab", "minWidth: 100")],
    ));
    assert_eq!(
        got,
        vec![
            (0.0, 260.0),
            (0.0, 145.0),
            (0.0, 40.0),
            (45.0, 100.0),
            (145.0, 24.6)
        ]
    );
}

#[test]
fn margins_are_added_after_the_bounds() {
    let (got, _) = row(container(
        "",
        &[text(LONG, "maxWidth: 40, margin: { left: 5, right: 7 }")],
    ));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 52.0), (5.0, 40.0), (52.0, 24.6)]
    );
}

#[test]
fn a_percent_min_width_does_not_widen_the_container() {
    let (got, _) = row(container("", &[text("ab", "minWidth: \"50%\"")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 13.6), (0.0, 13.6), (13.6, 24.6)]
    );
}

#[test]
fn a_percent_max_width_applies_only_when_drawn() {
    let (got, _) = row(container("", &[text(LONG, "maxWidth: \"50%\"")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 149.34), (0.0, 74.67), (149.34, 24.6)]
    );
}

#[test]
fn a_negative_max_width_is_ignored_and_warned_once() {
    let (got, warnings) = row(container("", &[text("ab", "maxWidth: -5")]));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 13.6), (0.0, 13.6), (13.6, 24.6)]
    );
    assert_eq!(
        warnings,
        vec!["maxWidth resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn an_auto_grid_column_fits_a_container_with_a_bounded_child() {
    let children = format!(
        "- {}\n- {}\n",
        container("", &[text(LONG, "maxWidth: 40")]),
        text("next", "")
    );
    let grid = "{ x: 0, y: 0, w: 260, h: 40, type: grid, columns: [\"auto\", \"1fr\"] }";
    let (got, _) = boxes(&container_body(grid, &children));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 40.0), (0.0, 40.0), (40.0, 220.0)]
    );
}

/// `first` in a container with `fontSize: 20` inside the 10pt-text row.
fn in_20pt(items: &str) -> Vec<(f64, f64)> {
    let inner = format!("{{ type: container, style: {{ fontSize: 20 }}, items: [{items}] }}");
    let children = format!("- {inner}\n- {}\n", text("next", ""));
    let yaml = container_body(ROW, &children);
    boxes(&format!(
        "defaults: {{ style: {{ fontSize: 10 }} }}\n{yaml}"
    ))
    .0
}

#[test]
fn an_em_bound_reads_the_font_size_of_the_container_around_the_child() {
    let long = format!("{{ type: text, text: \"{LONG}\", box: {{ maxWidth: 5em }} }}");
    assert_eq!(
        in_20pt(&long),
        vec![(0.0, 260.0), (0.0, 100.0), (0.0, 100.0), (100.0, 24.6)]
    );
    assert_eq!(
        in_20pt("{ type: text, text: \"ab\", box: { minWidth: 5em } }"),
        vec![(0.0, 260.0), (0.0, 100.0), (0.0, 100.0), (100.0, 24.6)]
    );
}

#[test]
fn a_container_is_measured_with_its_own_font_size() {
    assert_eq!(
        in_20pt("{ type: text, text: \"abcd efgh\" }"),
        vec![(0.0, 260.0), (0.0, 112.07), (0.0, 112.07), (112.07, 24.6)]
    );
    assert_eq!(
        in_20pt("{ type: container, items: [{ type: text, text: \"ab\", box: { w: 5em } }] }"),
        vec![
            (0.0, 260.0),
            (0.0, 100.0),
            (0.0, 100.0),
            (0.0, 100.0),
            (100.0, 24.6)
        ]
    );
}

#[test]
fn a_container_is_measured_with_the_styles_it_names() {
    let inner = "{ type: container, styleNames: [big], items: [{ type: text, text: \"ab\", box: { w: 5em } }] }";
    let children = format!("- {inner}\n- {}\n", text("next", ""));
    let yaml = container_body(ROW, &children);
    let (got, _) = boxes(&format!("styles: {{ big: {{ fontSize: 20 }} }}\n{yaml}"));
    assert_eq!(
        got,
        vec![(0.0, 260.0), (0.0, 100.0), (0.0, 100.0), (100.0, 24.6)]
    );
}

#[test]
fn a_containers_own_style_does_not_reach_its_box_or_its_siblings() {
    let inner = "{ type: container, box: { padding: { left: 1em } }, style: { fontSize: 20 }, \
                 items: [{ type: text, text: \"ab\", box: { w: 5em } }] }";
    let children = format!(
        "- {inner}\n- {}\n",
        "{ type: container, items: [{ type: text, text: \"x\", box: { w: 5em } }] }"
    );
    let yaml = container_body(ROW, &children);
    let (got, _) = boxes(&format!(
        "defaults: {{ style: {{ fontSize: 10 }} }}\n{yaml}"
    ));
    assert_eq!(
        got,
        vec![
            (0.0, 260.0),
            (0.0, 110.0),
            (10.0, 100.0),
            (110.0, 50.0),
            (110.0, 50.0)
        ]
    );
}
