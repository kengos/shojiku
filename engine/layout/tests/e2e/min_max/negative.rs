//! A negative `minWidth`/`maxWidth`/`minHeight`/`maxHeight` is invalid in
//! CSS and ignored: the box is laid out as if the bound were unset, and
//! one `invalid_size_bound` warning names the key. Covers the flex row,
//! the flex column and boxes outside flex.

use crate::common::*;
use crate::flex::container_body;

fn bound_warnings(diags: &shojiku_diagnostics::Diagnostics) -> Vec<String> {
    diags
        .iter()
        .filter(|d| d.code == "invalid_size_bound")
        .map(|d| d.message.clone())
        .collect()
}

/// Two unsized row children in a 200pt row with a 10pt gap, the first
/// one carrying `first_box`; the `(x, w)` of each child's filling rect.
fn row_rects(first_box: &str, row_box: &str) -> (Vec<(f64, f64)>, Vec<String>) {
    let child = |bx: &str| {
        format!(
            "- type: container\n  box: {{ h: 20{bx} }}\n  items:\n    - type: rect\n      style: {{ borderWidth: 1 }}\n      box: {{ x: 0, y: 0, w: \"100%\", h: 10 }}\n"
        )
    };
    let children = format!("{}{}", child(first_box), child(""));
    let (doc, diags) = run(&container_body(row_box, &children), json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let rects = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.x, r.w))
        .collect();
    (rects, bound_warnings(&diags))
}

#[test]
fn a_negative_max_width_in_a_row_leaves_the_child_unbounded() {
    let (rects, warnings) = row_rects(
        ", maxWidth: -5",
        "{ x: 0, y: 0, w: 200, h: 40, direction: row, gap: 10 }",
    );
    // (200 - 10) / 2 = 95 per share, as if maxWidth were not written.
    assert_eq!(rects, vec![(0.0, 95.0), (105.0, 95.0)]);
    assert_eq!(
        warnings,
        vec!["maxWidth resolved to -5pt, which is negative; ignoring it"]
    );
}

/// A shrinking 60pt row: a long text child with 20pt side margins (and
/// `first_box` on top), then a fixed 50pt rect; the `(x, w)` of each
/// bordered box.
fn shrinking_row(first_box: &str) -> (Vec<(f64, f64)>, Vec<String>) {
    let children = format!(
        "- type: container\n  box: {{ h: 20, margin: {{ left: 20, right: 20 }}{first_box} }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: ABCDEFGHIJ\n- type: rect\n  style: {{ borderWidth: 1 }}\n  box: {{ w: 50, h: 10 }}\n"
    );
    let yaml = container_body("{ x: 0, y: 0, w: 60, h: 40, direction: row }", &children);
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let rects = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.x, r.w))
        .collect();
    (rects, bound_warnings(&diags))
}

#[test]
fn a_negative_min_width_with_margins_in_a_row_gives_no_floor() {
    // The negative minWidth plus 20 + 20 of margin would be a 35pt outer
    // floor if it were used; without it the child is laid out as one
    // with no minWidth. The boxes overlap because the first child's 10pt
    // outer width is less than the 40pt of its left and right margins.
    let (without, none) = shrinking_row("");
    let (with, warnings) = shrinking_row(", minWidth: -5");
    assert_eq!(without, vec![(20.0, 1.0), (10.0, 50.0)]);
    assert_eq!(with, vec![(20.0, 1.0), (10.0, 50.0)]);
    assert_eq!(none, Vec::<String>::new());
    assert_eq!(
        warnings,
        vec!["minWidth resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn a_negative_max_height_on_a_column_grower_leaves_it_unbounded() {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: container\n  box: { flexGrow: 1, maxHeight: -5 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let rects: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(rects, vec![(0.0, 80.0), (80.0, 20.0)]);
    assert_eq!(
        bound_warnings(&diags),
        vec!["maxHeight resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn a_negative_max_width_outside_flex_keeps_the_authored_width() {
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: rect
        style: { borderWidth: 1 }
        box: { x: 0, y: 0, w: 100, h: 10, maxWidth: -5 }
"#,
        json!({}),
    );
    let rects = rect_shapes(&doc.pages[0]);
    assert_eq!((rects[0].x, rects[0].w), (0.0, 100.0));
    assert_eq!(
        bound_warnings(&diags),
        vec!["maxWidth resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn a_negative_max_height_on_an_auto_container_keeps_the_content_height() {
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 400, h: 400 }
    items:
      - type: container
        box: { maxHeight: -5 }
        items:
          - type: rect
            style: { borderWidth: 1 }
            box: { x: 0, y: 0, w: 50, h: 100 }
      - type: text
        text: after
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({}),
    );
    assert_eq!(cell_pos(&doc.pages[0], "after"), (0.0, 100.0));
    assert_eq!(
        bound_warnings(&diags),
        vec!["maxHeight resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn a_negative_min_width_and_max_width_on_one_child_warn_once_each() {
    // The two warnings differ in their message (the key name), so
    // deduplication by code, path and message keeps both; the row
    // placement pass and the box resolution of the same child each push an
    // identical warning, and the identical pair is collapsed to one.
    let (rects, warnings) = row_rects(
        ", minWidth: -3, maxWidth: -5",
        "{ x: 0, y: 0, w: 200, h: 40, direction: row, gap: 10 }",
    );
    assert_eq!(rects, vec![(0.0, 95.0), (105.0, 95.0)]);
    assert_eq!(
        warnings,
        vec![
            "minWidth resolved to -3pt, which is negative; ignoring it",
            "maxWidth resolved to -5pt, which is negative; ignoring it"
        ]
    );
}

#[test]
fn a_negative_min_height_on_a_column_grower_warns_and_keeps_the_grown_height() {
    // The placement cannot show the ignored floor in a column: a column
    // only grows, and each child's basis is its measured outer height,
    // which already includes the margins, so the old outer floor (-5 + 20
    // of margin = 15pt) is always below the basis. This test pins the
    // warning and the unchanged grown height.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: container\n  box: { flexGrow: 1, minHeight: -5, margin: { top: 10, bottom: 10 } }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let rects: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(rects, vec![(10.0, 60.0), (80.0, 20.0)]);
    assert_eq!(
        bound_warnings(&diags),
        vec!["minHeight resolved to -5pt, which is negative; ignoring it"]
    );
}

#[test]
fn a_negative_percent_bound_reports_its_resolved_length() {
    // -10% of the 200pt row is -20pt, which is what the warning names.
    let (rects, warnings) = row_rects(
        ", maxWidth: \"-10%\"",
        "{ x: 0, y: 0, w: 200, h: 40, direction: row, gap: 10 }",
    );
    assert_eq!(rects, vec![(0.0, 95.0), (105.0, 95.0)]);
    assert_eq!(
        warnings,
        vec!["maxWidth resolved to -20pt, which is negative; ignoring it"]
    );
}
