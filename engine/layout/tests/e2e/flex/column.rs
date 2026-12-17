//! Column flex: stacking, justify/align distribution, auto margins.

use super::*;

#[test]
fn column_flex_children_stack_with_gap() {
    let yaml = container_body("{ x: 0, y: 0, w: 200, h: 100, gap: 10 }", TWO_RECTS);
    assert_eq!(rect_ys(&yaml), vec![0.0, 30.0]);
}

#[test]
fn explicit_box_type_flex_is_accepted_and_equals_the_default() {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, type: flex, gap: 10 }",
        TWO_RECTS,
    );
    assert_eq!(rect_ys(&yaml), vec![0.0, 30.0]);
}

#[test]
fn justify_content_distributes_in_a_definite_height_column() {
    let center = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, gap: 10, justifyContent: center }",
        TWO_RECTS,
    );
    assert_eq!(rect_ys(&center), vec![25.0, 55.0]);
    let end = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, gap: 10, justifyContent: end }",
        TWO_RECTS,
    );
    assert_eq!(rect_ys(&end), vec![50.0, 80.0]);
    let between = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, gap: 10, justifyContent: space_between }",
        TWO_RECTS,
    );
    assert_eq!(rect_ys(&between), vec![0.0, 80.0]);
    let around = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, justifyContent: space_around }",
        TWO_RECTS,
    );
    // free 60 → share 30: lead 15, between 30.
    assert_eq!(rect_ys(&around), vec![15.0, 65.0]);
    let evenly = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, justifyContent: space_evenly }",
        TWO_RECTS,
    );
    assert_eq!(rect_ys(&evenly), vec![20.0, 60.0]);
}

#[test]
fn justify_content_is_inert_in_an_auto_height_column() {
    // No definite height → no free space; children just stack, and the
    // container's auto height is their extent.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, gap: 10, justifyContent: center }",
        TWO_RECTS,
    );
    assert_eq!(rect_ys(&yaml), vec![0.0, 30.0]);
}

#[test]
fn align_items_positions_fixed_width_children_on_the_cross_axis() {
    let one_rect = "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 100, h: 20 }";
    let center = container_body(
        "{ x: 0, y: 0, w: 200, h: 40, alignItems: center }",
        one_rect,
    );
    let (doc, _) = run(&center, json!({}));
    assert_eq!(rect_shapes(&doc.pages[0])[0].x, 50.0);
    let end = container_body("{ x: 0, y: 0, w: 200, h: 40, alignItems: end }", one_rect);
    let (doc, _) = run(&end, json!({}));
    assert_eq!(rect_shapes(&doc.pages[0])[0].x, 100.0);
    // Default (stretch): a fixed-width child aligns like start.
    let default = container_body("{ x: 0, y: 0, w: 200, h: 40 }", one_rect);
    let (doc, _) = run(&default, json!({}));
    assert_eq!(rect_shapes(&doc.pages[0])[0].x, 0.0);
}

#[test]
fn auto_cross_margins_center_and_push_and_beat_align_items() {
    let centered = container_body(
        "{ x: 0, y: 0, w: 200, h: 40 }",
        "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 100, h: 20, margin: { left: auto, right: auto } }",
    );
    let (doc, _) = run(&centered, json!({}));
    assert_eq!(rect_shapes(&doc.pages[0])[0].x, 50.0);
    // A single left auto pushes right, overriding alignItems: start.
    let pushed = container_body(
        "{ x: 0, y: 0, w: 200, h: 40, alignItems: start }",
        "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 100, h: 20, margin: { left: auto } }",
    );
    let (doc, _) = run(&pushed, json!({}));
    assert_eq!(rect_shapes(&doc.pages[0])[0].x, 100.0);
}

#[test]
fn auto_main_margins_absorb_column_free_space_before_justify() {
    let pushed_down = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, justifyContent: center }",
        "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 200, h: 20, margin: { top: auto } }",
    );
    // top auto takes all 80pt of free space; justify gets none.
    assert_eq!(rect_ys(&pushed_down), vec![80.0]);
    let centered = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: rect\n  style: { borderWidth: 1 }\n  box: { w: 200, h: 20, margin: { top: auto, bottom: auto } }",
    );
    assert_eq!(rect_ys(&centered), vec![40.0]);
}

#[test]
fn nested_flex_containers_distribute_recursively() {
    let children = "- type: container\n  box: { h: 30, justifyContent: end }\n  items:\n    - type: rect\n      style: { borderWidth: 1 }\n      box: { w: 200, h: 10 }";
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100, justifyContent: end }",
        children,
    );
    let (doc, _) = run(&yaml, json!({}));
    // Outer: free 70 → inner container at y 70; inner: free 20 → rect +20.
    assert_eq!(rect_shapes(&doc.pages[0])[0].y, 90.0);
}

#[test]
fn column_cross_alignment_shifts_text_lines_and_nested_lines() {
    // A fixed-width text child centers (the text-line x shift), and a
    // fixed-width container child carrying a line item centers with its
    // line coordinates shifted too.
    let children = "- type: text\n  box: { w: 100, h: 12 }\n  text: aaa\n- type: container\n  box: { w: 100, h: 10 }\n  items:\n    - type: line\n      from: { x: 0, y: 0 }\n      to: { x: 100, y: 0 }";
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 60, alignItems: center }",
        children,
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    assert_eq!(cell_pos(&doc.pages[0], "aaa").0, 50.0);
    let line = line_shapes(&doc.pages[0])[0];
    assert_eq!((line.x1, line.x2), (50.0, 150.0));
}

/// A column holding one `flexGrow: 1` child above a fixed 20pt one, both
/// bordered so their boxes report their heights. `column_box` decides
/// whether the parent height is definite.
fn grow_column(column_box: &str) -> Vec<(f64, f64)> {
    let yaml = container_body(
        column_box,
        "- type: container\n  box: { flexGrow: 1 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect()
}

#[test]
fn flex_grow_takes_the_leftover_height_of_a_definite_column() {
    // A column's MAIN axis is the height, so `flexGrow` there is the
    // same flexible-length resolution a row runs on width. The grower
    // starts at its CONTENT height and takes everything the fixed sibling
    // leaves, so the two must exactly fill the parent.
    let r = grow_column("{ x: 0, y: 0, w: 200, h: 100 }");
    assert_eq!(r[0].1, 80.0, "grower takes 100 - 20");
    assert_eq!(r[1].1, 20.0, "an authored `h` is untouched");
    assert_eq!(r[1].0, 80.0, "and is pushed down by the growth");
}

#[test]
fn flex_grow_does_nothing_in_an_auto_height_column() {
    // The discriminating opposite, asserted against the case above: with
    // no definite parent height there is no leftover to take, so the same
    // child keeps its content height. CSS says the same — an indefinite
    // main size means no free space to resolve against.
    let r = grow_column("{ x: 0, y: 0, w: 200 }");
    assert!(r[0].1 < 80.0, "no growth without a height, got {}", r[0].1);
    assert_eq!(r[1].1, 20.0);
    assert_eq!(r[1].0, r[0].1, "stacked directly under the ungrown child");
}

#[test]
fn flex_grow_shares_a_column_by_weight_and_freezes_at_max_height() {
    // Two growers at 1 and 3 split the leftover 3:1 — the assertion that
    // separates a real weighted resolution from "the last child fills".
    // The `maxHeight` on the heavier one then freezes it mid-loop and its
    // surplus goes back to the lighter one, which is what distinguishes
    // the CSS freeze loop from a single clamp-and-stop.
    let child = |extra: &str| {
        format!(
            "- type: container\n  box: {{ flexGrow: 1 }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: a\n\
             - type: container\n  box: {{ flexGrow: 3{extra} }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: b"
        )
    };
    let heights = |extra: &str| {
        let yaml = container_body("{ x: 0, y: 0, w: 200, h: 100 }", &child(extra));
        let (doc, diags) = run(&yaml, json!({}));
        assert!(!diags.has_errors(), "{diags:?}");
        let r = rect_shapes(&doc.pages[0]);
        (r[0].h, r[1].h)
    };
    let (light, heavy) = heights("");
    assert_eq!(light + heavy, 100.0, "the pair fills the column");
    assert!(
        heavy > light,
        "weight 3 outgrows weight 1: {heavy} vs {light}"
    );
    // Freeze the heavy one well under its unclamped share; the whole
    // surplus must land on its sibling rather than being dropped.
    let (light_capped, heavy_capped) = heights(", maxHeight: 30");
    assert_eq!(heavy_capped, 30.0, "frozen at maxHeight");
    assert_eq!(light_capped, 70.0, "and the surplus redistributes");
}

#[test]
fn a_column_that_already_overflows_keeps_its_content_heights() {
    // Grow only: unlike a row, a column does NOT shrink its children back
    // to fit. Shrinking a width re-wraps text and keeps it visible; there
    // is no vertical equivalent, so the children keep the heights they
    // measured and the usual overflow reporting handles the rest.
    let r = grow_column("{ x: 0, y: 0, w: 200, h: 10 }");
    let auto = grow_column("{ x: 0, y: 0, w: 200 }");
    assert!(r[0].1 > 0.0, "grower keeps its content height");
    assert_eq!(r[0].1, auto[0].1, "exactly the height it measures");
    assert_eq!(r[1].1, 20.0, "and the fixed child is not squeezed");
}

#[test]
fn a_negative_flex_grow_on_a_column_child_warns_and_does_not_grow() {
    // The column planner sanitizes `flexGrow` on its own path, BEFORE it
    // decides whether there is anything to grow — so the warning survives
    // the early return that a row-only test would never exercise. Without
    // this, moving the sanitization one line later would lose the
    // diagnostic on this axis and no gate would say so.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: container\n  box: { flexGrow: -1 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(
        diags.iter().any(|d| d.code == "invalid_flex_grow"),
        "{diags:?}"
    );
    // Degraded to 0, so nothing grew: the child keeps its content height
    // and the fixed sibling stacks directly under it.
    let r = rect_shapes(&doc.pages[0]);
    assert!(r[0].h < 80.0, "must not have grown, got {}", r[0].h);
    assert_eq!(r[1].y, r[0].h);
}

#[test]
fn a_max_height_bounds_the_border_box_of_a_grower_with_vertical_margins() {
    // The grower's 10pt top and bottom margins sit outside its
    // maxHeight 50. Its share of the 100pt column is 80 outer, and its
    // outer bound clamps the 80 down to 70: the border box grows to 50,
    // and the fixed 20pt sibling follows at 70, after the bottom margin.
    // Before this change `plan_column` used maxHeight 50 as the outer
    // bound, which reduced the border box to 30.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: container\n  box: { flexGrow: 1, maxHeight: 50, margin: { top: 10, bottom: 10 } }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let r: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(r, vec![(10.0, 50.0), (70.0, 20.0)]);
}

#[test]
fn a_max_height_smaller_than_the_content_keeps_the_border_box_it_measured() {
    // The first grower's content is 80pt tall with a maxHeight of 50, so it
    // measures 50 (outer 70 with its 10pt margins). Its bound is the
    // outer 70, so it keeps its 50pt border box and the second grower
    // takes the other 80. Before this change `plan_column` used maxHeight
    // 50 as the outer bound, which reduced the border box to 30.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 150 }",
        "- type: container\n  box: { flexGrow: 1, maxHeight: 50, margin: { top: 10, bottom: 10 } }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      box: { h: 80 }\n      text: a\n\
         - type: container\n  box: { flexGrow: 1 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let r: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(r, vec![(10.0, 50.0), (70.0, 80.0)]);
}

#[test]
fn a_min_height_with_vertical_margins_keeps_the_border_box_that_fills_the_column() {
    // Pins behavior that did not change: this passes without the vertical
    // margins added to the bounds (on `main`), because the measured height
    // already includes the minHeight, so it does not test the margins added
    // to the bound.
    // The first grower measures its minHeight 60 plus 10pt margins as 80
    // outer. With the fixed 20pt sibling that is exactly the 100pt column,
    // so it keeps a 60pt border box.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: container\n  box: { flexGrow: 1, minHeight: 60, margin: { top: 10, bottom: 10 } }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let r: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(r, vec![(10.0, 60.0), (80.0, 20.0)]);
}

#[test]
fn a_list_min_height_with_vertical_margins_reserves_its_outer_bound_in_the_column() {
    // A `list` does not apply minHeight to its measured height, so the
    // list measures 10 + 10 + 10 = 30 and its minHeight 60 becomes the
    // outer bound 80 (60 plus the 10pt top and bottom margins). The
    // 100pt column leaves 20 for the grower. The list is drawn at its
    // 30pt content height (it ignores minHeight), so the grower starts at
    // 30. Adding no margins to the bound would leave the grower 40;
    // subtracting them, 60. The expected values are temporary: with them
    // the bottom 50pt of the column stays empty. They change once a `list`
    // applies its minHeight to its auto height.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: list\n  data: { key: lines }\n  style: { fontSize: 10, lineHeight: 1.0 }\n  box: { minHeight: 60, margin: { top: 10, bottom: 10 } }\n\
         - type: container\n  box: { flexGrow: 1 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      style: { fontSize: 6 }\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({ "lines": ["a"] }));
    assert!(!diags.has_errors(), "{diags:?}");
    let r: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(r, vec![(30.0, 20.0)]);
}

/// A 100pt column holding a grower, then a `list` whose data key is absent
/// from the params (it warns `missing_data` and produces no atom), then a
/// fixed 20pt child; `list_box` is the list's `box` mapping body. Returns
/// each bordered child's `(y, h)`.
fn grower_beside_an_absent_list(list_box: &str) -> Vec<(f64, f64)> {
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        &format!(
            "- type: container\n  box: {{ flexGrow: 1 }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: a\n\
             - type: list\n  data: {{ key: ghost }}\n  box: {{ {list_box} }}\n\
             - type: container\n  box: {{ h: 20 }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: b"
        ),
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    assert!(diags.iter().any(|d| d.code == "missing_data"), "{diags:?}");
    rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect()
}

#[test]
fn a_list_with_an_absent_data_key_leaves_the_grower_the_free_height() {
    let r = grower_beside_an_absent_list("");
    assert_eq!(r, vec![(0.0, 80.0), (80.0, 20.0)]);
}

#[test]
fn a_min_height_on_a_list_with_an_absent_data_key_reduces_the_grower_by_the_min_height() {
    // Pins behavior that already existed without the vertical margins added
    // to the bounds (on `main`): the list produces no atom, but its
    // minHeight 10 is still a bound in the column's resolution, so the
    // grower gets 70 instead of 80. Recorded here so a change to it is
    // deliberate.
    let r = grower_beside_an_absent_list("minHeight: 10");
    assert_eq!(r, vec![(0.0, 70.0), (70.0, 20.0)]);
}

/// A column of the given box holding a `list` of `count` 10pt lines with
/// `list_box` as its `box` mapping body, then a `flexGrow: 1` container.
/// Returns the grower's `(y, h)`.
fn grower_after_a_list(column_box: &str, list_box: &str, count: usize) -> (f64, f64) {
    let yaml = container_body(
        column_box,
        &format!(
            "- type: list\n  data: {{ key: lines }}\n  style: {{ fontSize: 10, lineHeight: 1.0 }}\n  box: {{ {list_box} }}\n\
             - type: container\n  box: {{ flexGrow: 1 }}\n  style: {{ borderWidth: 1 }}\n  items:\n    - type: text\n      text: b"
        ),
    );
    let lines: Vec<String> = (0..count).map(|i| format!("line {i}")).collect();
    let (doc, diags) = run(&yaml, json!({ "lines": lines }));
    assert!(!diags.has_errors(), "{diags:?}");
    let r = rect_shapes(&doc.pages[0]);
    (r[0].y, r[0].h)
}

#[test]
fn a_column_whose_list_is_drawn_taller_than_its_max_height_does_not_grow_its_grower() {
    // A `list` does not clamp its auto height to maxHeight, so the 100pt
    // list is drawn at 100pt although its hypothetical height is 20. The
    // children's measured heights already fill the 100pt column, so the
    // grower keeps its content height exactly as in an auto-height column,
    // instead of growing to 80pt tall and starting at y 100, the end of
    // the column.
    let list = "maxHeight: 20";
    let fixed = grower_after_a_list("{ x: 0, y: 0, w: 200, h: 100 }", list, 10);
    let auto = grower_after_a_list("{ x: 0, y: 0, w: 200 }", list, 10);
    assert_eq!(fixed, auto);
}

#[test]
fn a_column_whose_measured_heights_equal_its_height_does_not_grow_its_grower() {
    // The 100pt list and the 14pt grower measure 114pt, exactly the
    // column's height, while the list's hypothetical height 20 would leave
    // the grower 94pt. The measured heights fill the column, so the grower
    // keeps its 14pt.
    let list = "maxHeight: 20";
    let fixed = grower_after_a_list("{ x: 0, y: 0, w: 200, h: 114 }", list, 10);
    let auto = grower_after_a_list("{ x: 0, y: 0, w: 200 }", list, 10);
    assert_eq!(fixed, auto);
}

#[test]
fn a_column_whose_list_min_height_overflows_it_does_not_resize_its_grower() {
    // The list measures 10pt and the grower 14pt, which fit the 100pt
    // column, but the list's minHeight 90 makes its hypothetical height
    // 90, and 90 + 14 does not fit. A column never shrinks its children,
    // so the grower keeps its content height.
    let list = "minHeight: 90";
    let fixed = grower_after_a_list("{ x: 0, y: 0, w: 200, h: 100 }", list, 1);
    let auto = grower_after_a_list("{ x: 0, y: 0, w: 200 }", list, 1);
    assert_eq!(fixed, auto);
}

/// A 60pt column (or an auto-height one) holding a `char_grid` of ten 10pt
/// lines (100pt tall) with a `maxHeight` of 20, then a `flexGrow: 1`
/// container. Returns the grower's `(y, h)`.
fn grower_after_a_capped_char_grid(column_box: &str) -> (f64, f64) {
    let yaml = container_body(
        column_box,
        "- type: char_grid\n  text: abc\n  grid: { charsPerLine: 3, lines: 10, cellSize: 10 }\n  box: { w: 60, maxHeight: 20 }\n\
         - type: container\n  box: { flexGrow: 1 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    // The grower follows the grid in document order, so it is the last rect.
    let r = rect_shapes(&doc.pages[0]);
    let grower = r.last().expect("the grower's rect");
    (grower.y, grower.h)
}

#[test]
fn a_column_whose_char_grid_is_drawn_taller_than_its_max_height_does_not_grow_its_grower() {
    // Like a `list`, a `char_grid` does not clamp its auto height to
    // maxHeight, so the 100pt grid is drawn at 100pt although its
    // hypothetical height is 20. The measured heights overflow the 60pt column, so the grower
    // keeps its content height, as in an auto-height column.
    let fixed = grower_after_a_capped_char_grid("{ x: 0, y: 0, w: 200, h: 60 }");
    let auto = grower_after_a_capped_char_grid("{ x: 0, y: 0, w: 200 }");
    assert_eq!(fixed, auto);
}

#[test]
fn flex_grow_under_1_takes_only_that_fraction_of_the_leftover_height() {
    // The grower's content height is 14, so the leftover is 100 - 20 - 14
    // = 66 and flexGrow 0.5 takes half of it: 14 + 33 = 47.
    let yaml = container_body(
        "{ x: 0, y: 0, w: 200, h: 100 }",
        "- type: container\n  box: { flexGrow: 0.5 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: a\n\
         - type: container\n  box: { h: 20 }\n  style: { borderWidth: 1 }\n  items:\n    - type: text\n      text: b",
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    let r: Vec<(f64, f64)> = rect_shapes(&doc.pages[0])
        .iter()
        .map(|r| (r.y, r.h))
        .collect();
    assert_eq!(r, vec![(0.0, 47.0), (47.0, 20.0)]);
}

#[test]
fn a_text_grower_stops_at_its_max_height_without_a_warning() {
    // The column hands the text a 20pt height (its flexGrow share, clamped by
    // maxHeight 20); the four lines need 40pt, but the text's border box stays
    // 20pt tall and the next sibling starts at y 20. The lines are laid out in
    // full and overflow the border box visually, like an auto height capped by
    // maxHeight, so no text_overflow is reported.
    assert_eq!(
        text_grower_layout(
            "{ x: 0, y: 0, w: 200, h: 100 }",
            "{ flexGrow: 1, maxHeight: 20 }",
            "",
        ),
        TextGrowerLayout {
            rects: vec![(0.0, 0.0, 200.0, 20.0), (0.0, 20.0, 20.0, 20.0)],
            clips: vec![],
            lines: vec![0.0, 10.0, 20.0, 30.0],
            codes: vec![],
        }
    );
}

#[test]
fn a_clipped_text_grower_reserves_its_max_height_without_a_warning() {
    // The text grower of `a_text_grower_stops_at_its_max_height_without_a_warning`
    // (flexGrow 1, maxHeight 20) with `textOverflow: clip`: the text reserves
    // the 20pt the column hands down, the lines sit in a clip box of that
    // height, and no text_overflow is reported.
    assert_eq!(
        text_grower_layout(
            "{ x: 0, y: 0, w: 200, h: 100 }",
            "{ flexGrow: 1, maxHeight: 20 }",
            ", textOverflow: clip",
        ),
        TextGrowerLayout {
            rects: vec![(0.0, 0.0, 200.0, 20.0), (0.0, 20.0, 20.0, 20.0)],
            clips: vec![(0.0, 0.0, 200.0, 20.0)],
            lines: vec![0.0, 10.0, 20.0, 30.0],
            codes: vec![],
        }
    );
}
