//! Grid spans end to end: columnSpan/rowSpan cell runs, span
//! clamping, and the outside-a-grid warning.

use crate::common::*;

#[test]
fn column_span_widens_the_child_across_tracks() {
    // 3 equal 100pt tracks, 10pt gaps: a 2-span child = 210pt wide.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 320, type: grid, columns: 3, columnGap: 10 }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 10, h: 10, columnSpan: 2 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 10, h: 10 } }
"#,
        json!({}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    let rects = rect_shapes(&doc.pages[0]);
    // Rects keep their authored size; the span affects the CELL, so the
    // second child starts in track 3 (x = 2*(100+10) = 220).
    assert_eq!(rects[1].x, 220.0);
}

#[test]
fn row_span_reserves_the_cells_beneath() {
    // 2 columns; first child spans 2 rows: children 2 and 3 stack in
    // column 2, child 4 lands under the spanning child.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 200, type: grid, columns: 2 }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 60, rowSpan: 2 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 20 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 20 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 20 } }
"#,
        json!({}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    let rects = rect_shapes(&doc.pages[0]);
    assert_eq!((rects[0].x, rects[0].y), (0.0, 0.0));
    assert_eq!((rects[1].x, rects[1].y), (100.0, 0.0));
    assert_eq!((rects[2].x, rects[2].y), (100.0, 20.0));
    // Row 0 is 20pt (tallest single-row child), the spanning child pours
    // its leftover 40pt into row 1; child 4 starts at row 2 = y 60.
    assert_eq!((rects[3].x, rects[3].y), (0.0, 60.0));
}

#[test]
fn a_column_fill_with_row_spans_adds_rows_when_the_grid_is_full() {
    // 2 columns, 3 rows (10, 20 and 30pt), filled down then right.
    // Children 1 and 2 take rows 0-1 of each column, child 3 row 2 of
    // column 0. Child 4 spans 2 rows and has no run left, so a row is
    // added and it takes rows 2-3 of column 1. Child 5 takes row 3 of
    // column 0. The grid is full again, so child 6 takes row 4.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 200, type: grid, direction: column, columns: 2, rows: [10, 20, 30] }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 30, rowSpan: 2 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 90, h: 30, rowSpan: 2 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 80, h: 30 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 70, h: 55, rowSpan: 2 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 60, h: 20 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 50, h: 10 } }
"#,
        json!({}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    let rects: Vec<_> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.x, r.y, r.w, r.h))
        .collect();
    // Child 4 is 55pt tall and row 2 gives it 30pt, so row 3 is 25pt and
    // row 4 starts at 10 + 20 + 30 + 25 = 85.
    assert_eq!(
        rects,
        vec![
            (0.0, 0.0, 100.0, 30.0),
            (100.0, 0.0, 90.0, 30.0),
            (0.0, 30.0, 80.0, 30.0),
            (100.0, 30.0, 70.0, 55.0),
            (0.0, 60.0, 60.0, 20.0),
            (0.0, 85.0, 50.0, 10.0),
        ]
    );
}

#[test]
fn hostile_spans_clamp_with_a_diagnostic() {
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 300, type: grid, columns: 3, columnGap: 0 }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 10, h: 10, columnSpan: 1000000 } }
"#,
        json!({}),
    );
    assert!(
        diags.iter().any(|d| d.code == "grid_span_clamped"),
        "{diags:?}"
    );
    assert_eq!(rect_shapes(&doc.pages[0]).len(), 1);
}

#[test]
fn span_keys_outside_a_grid_warn_and_are_inert() {
    let (_, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 300 }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 10, h: 10, columnSpan: 2 } }
"#,
        json!({}),
    );
    assert!(
        diags.iter().any(|d| d.code == "span_outside_grid"),
        "{diags:?}"
    );
}

#[test]
fn row_span_over_explicit_tracks_warns_on_overflow() {
    // Two explicit 20pt rows; a rowSpan-2 child is 60pt tall: the 40pt
    // (+0 gap) spanned budget overflows with a diagnostic.
    let (_, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 200, h: 40, type: grid, columns: 2, rows: [20, 20] }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 60, rowSpan: 2 } }
"#,
        json!({}),
    );
    let hit = diags
        .iter()
        .find(|d| d.code == "grid_span_overflow")
        .unwrap_or_else(|| panic!("{diags:?}"));
    assert!(args_all_numeric(hit), "{hit:?}");
    assert_eq!(arg_num(hit, "child"), Some(60.0));
    assert_eq!(arg_num(hit, "track"), Some(40.0));
    // The span COUNT is the arg — a locale phrases "2 rows" its own way.
    assert_eq!(arg_num(hit, "span"), Some(2.0));
    assert!(
        diags.iter().all(|d| d.code != "grid_row_overflow"),
        "{diags:?}"
    );
}

#[test]
fn a_row_span_shorter_than_the_rows_it_covers_leaves_them_unchanged() {
    // 2 columns; the first child spans 2 rows but is only 10pt tall, while
    // the two single-row children beside it make rows 0 and 1 20pt each.
    // The span already fits in the 40pt it covers, so it adds no height
    // to its last row and the fourth child starts at row 2 = y 40.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 200, type: grid, columns: 2 }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 10, rowSpan: 2 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 20 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 20 } }
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: 20 } }
"#,
        json!({}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    let rects = rect_shapes(&doc.pages[0]);
    assert_eq!((rects[0].x, rects[0].y), (0.0, 0.0));
    assert_eq!((rects[2].x, rects[2].y), (100.0, 20.0));
    assert_eq!((rects[3].x, rects[3].y), (0.0, 40.0));
}

#[test]
fn row_span_basis_height_is_the_spanned_tracks_plus_the_gaps_between_them() {
    // Rows [20, 30] with a 10pt rowGap: the first child spans both rows,
    // so its `100%` height resolves against 20 + 30 + 10 = 60pt.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 200, h: 100, type: grid, columns: 2, rows: [20, 30], rowGap: 10 }
        items:
          - { type: rect, style: { borderWidth: 1 }, box: { w: 100, h: "100%", rowSpan: 2 } }
"#,
        json!({}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    let rects = rect_shapes(&doc.pages[0]);
    assert_eq!(rects.len(), 1);
    assert_eq!(
        (rects[0].x, rects[0].y, rects[0].w, rects[0].h),
        (0.0, 0.0, 100.0, 60.0)
    );
}
