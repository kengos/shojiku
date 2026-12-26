//! List items end to end (`src/engine/list.rs`): entry templates, the
//! count-aware overflow clamp, per-entry ellipsis, cell scoping, and
//! the hostile-array cap. The vertical (縦書き) list lives in
//! [`vertical`].

mod nested;
mod vertical;
mod vertical_combine;

use crate::common::*;

/// The list's rendered lines — shared with the suites that assert a list
/// carries something (the `enum`-label carriers).
pub(super) fn lines_of(page: &LayoutPage) -> Vec<String> {
    text_blocks(page)
        .first()
        .map(|b| line_texts(b))
        .unwrap_or_default()
}

#[test]
fn entries_that_fit_render_one_line_each() {
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 200, h: 40 }
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": ["ひとつ", "ふたつ", "みっつ"] }),
    );
    assert!(diags.items.is_empty(), "unexpected diagnostics: {diags:?}");
    assert_eq!(lines_of(&doc.pages[0]), vec!["ひとつ", "ふたつ", "みっつ"]);
}

#[test]
fn overflow_clamps_and_reports_the_cut_count() {
    // 40pt box at 10pt lines fits 4; 6 entries → 3 kept + 他3件.
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 200, h: 40 }
        data: { key: lines }
        overflowText: "他{count}件"
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": ["a", "b", "c", "d", "e", "f"] }),
    );
    assert_eq!(lines_of(&doc.pages[0]), vec!["a", "b", "c", "他3件"]);
}

#[test]
fn default_overflow_text_is_plus_count() {
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 200, h: 20 }
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": ["a", "b", "c"] }),
    );
    assert_eq!(lines_of(&doc.pages[0]), vec!["a", "+2"]);
}

#[test]
fn entry_template_interpolates_each_element() {
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 200, h: 40 }
        data: { key: items }
        text: "{name} ×{quantity}"
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "items": [
            { "name": "りんご", "quantity": 3 },
            { "name": "みかん", "quantity": 5 }
        ] }),
    );
    assert_eq!(lines_of(&doc.pages[0]), vec!["りんご ×3", "みかん ×5"]);
}

#[test]
fn auto_height_lists_render_everything_and_grow() {
    // Flow stacking observes the grown reserve: 3 entries at 10pt push
    // the next item to y = 30.
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 200, h: 500 }
    items:
      - type: list
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0 }
      - type: text
        text: next
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": ["a", "b", "c"] }),
    );
    let blocks = text_blocks(&doc.pages[0]);
    assert_eq!(blocks[0].lines.len(), 3);
    assert_eq!(blocks[1].lines[0].y, 30.0);
}

#[test]
fn wide_entries_take_a_per_entry_ellipsis() {
    // A 40pt-wide box fits ~4 CJK chars at 10pt: the entry clamps with …
    // instead of wrapping to a second line.
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 40, h: 20 }
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": ["ああああああああ"] }),
    );
    let lines = lines_of(&doc.pages[0]);
    assert_eq!(lines.len(), 1);
    assert!(lines[0].ends_with('…'), "got: {lines:?}");
}

#[test]
fn repeat_cells_scope_the_list_to_each_element() {
    // The pickup ticket: each cell lists ITS element's items.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 200, h: 100 }
    items:
      - type: repeat
        data: { key: tickets }
        grid: { columns: 2, rows: 1 }
        cell:
          items:
            - type: list
              box: { x: 0, y: 0, w: 90, h: 30 }
              data: { key: items }
              text: "{name}"
              style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "tickets": [
            { "items": [{ "name": "コーヒー" }] },
            { "items": [{ "name": "ケーキ" }, { "name": "クッキー" }] }
        ] }),
    );
    assert!(diags.items.is_empty(), "unexpected diagnostics: {diags:?}");
    let blocks = text_blocks(&doc.pages[0]);
    assert_eq!(line_texts(blocks[0]), vec!["コーヒー"]);
    assert_eq!(line_texts(blocks[1]), vec!["ケーキ", "クッキー"]);
}

#[test]
fn missing_or_non_array_data_degrades_with_diagnostics() {
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 100, h: 20 }
        data: { key: ghost }
      - type: list
        box: { x: 0, y: 0, w: 100, h: 20 }
        data: { key: scalar }
"#,
        json!({ "scalar": 42 }),
    );
    assert!(diags.iter().any(|d| d.code == "missing_data"));
    assert!(diags.iter().any(|d| d.code == "not_an_array"));
    assert!(text_blocks(&doc.pages[0]).is_empty());
}

#[test]
fn hostile_arrays_are_capped_and_counted() {
    // 1,500 entries, auto height: the cap keeps 1,000 and the overflow
    // line reports the other 500 — bounded work, honest output.
    let entries: Vec<String> = (0..1500).map(|i| format!("e{i}")).collect();
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 200, h: 800 }
    items:
      - type: list
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": entries }),
    );
    let lines = lines_of(&doc.pages[0]);
    assert_eq!(lines.len(), 1001);
    assert_eq!(lines.last().map(String::as_str), Some("+500"));
}

#[test]
fn text_align_applies_per_line_and_scalars_format_directly() {
    // Right alignment shifts each line to the content-box right edge;
    // non-string scalar entries print without a template.
    let (doc, _) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: list
        box: { x: 0, y: 0, w: 100, h: 30 }
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0, textAlign: right }
      - type: list
        box: { x: 0, y: 40, w: 100, h: 30 }
        data: { key: lines }
        style: { fontSize: 10, lineHeight: 1.0, textAlign: center }
"#,
        json!({ "lines": [42, 7] }),
    );
    let blocks = text_blocks(&doc.pages[0]);
    assert_eq!(line_texts(blocks[0]), vec!["42", "7"]);
    // Right-aligned: line right edges sit at x + line width == 100.
    for line in &blocks[0].lines {
        assert!(line.x > 50.0, "right-aligned: {line:?}");
    }
    // Center-aligned lines sit between left and right variants.
    for line in &blocks[1].lines {
        assert!(
            line.x > 0.0 && line.x < blocks[0].lines[0].x,
            "centered: {line:?}"
        );
    }
}

#[test]
fn a_list_in_a_container_starts_at_its_authored_box_y() {
    // The container content box starts at y 0 and the list authors
    // `box.y: 30`, so the first line of the list is at y = 0 + 30 = 30
    // and the second line at y = 30 + 10 (line height) = 40.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: absolute
    items:
      - type: container
        box: { x: 0, y: 0, w: 200, h: 100 }
        items:
          - type: list
            box: { x: 0, y: 30, w: 200, h: 40 }
            data: { key: lines }
            style: { fontSize: 10, lineHeight: 1.0 }
"#,
        json!({ "lines": ["a", "b"] }),
    );
    assert!(diags.items.is_empty(), "unexpected diagnostics: {diags:?}");
    let ys: Vec<f64> = text_blocks(&doc.pages[0])[0]
        .lines
        .iter()
        .map(|l| l.y)
        .collect();
    assert_eq!(ys, vec![30.0, 40.0]);
}

/// A column container (auto height) holding a 5-entry list of 10pt lines
/// (50pt of content) with `list_box` as its box body, then a 10pt rect.
/// Returns the y of the list's last line, the y of the rect, and the
/// `(y, h)` of the list's box in the box index.
fn last_line_rect_and_box(list_box: &str) -> (f64, f64, (f64, f64)) {
    let yaml = format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: {{ x: 0, y: 0, w: 200 }}\n        items:\n          - id: l\n            type: list\n            data: {{ key: lines }}\n            style: {{ fontSize: 10, lineHeight: 1.0 }}\n            box: {{ {list_box} }}\n          - type: rect\n            style: {{ borderWidth: 1 }}\n            box: {{ w: 20, h: 10 }}\n"
    );
    let out = run_full(&yaml, json!({ "lines": ["a", "b", "c", "d", "e"] }));
    assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    let page = &out.document.pages[0];
    let last = text_blocks(page)[0].lines.last().expect("last line").y;
    let placed = crate::boxes::find(&out.boxes.pages[0], "l");
    (
        last,
        rect_shapes(page)[0].y,
        (placed.border.y, placed.border.h),
    )
}

#[test]
fn an_auto_height_list_is_clamped_to_max_height_and_its_last_line_is_drawn_below_the_box() {
    // 5 lines of 10pt are 50pt of content; maxHeight 25 makes the box 25pt
    // tall, and the last line (y 40) is drawn below it without a warning.
    assert_eq!(
        last_line_rect_and_box("maxHeight: 25"),
        (40.0, 25.0, (0.0, 25.0))
    );
}

#[test]
fn an_auto_height_list_shorter_than_min_height_is_drawn_at_min_height() {
    assert_eq!(
        last_line_rect_and_box("minHeight: 80"),
        (40.0, 80.0, (0.0, 80.0))
    );
}

#[test]
fn a_flex_grow_list_is_drawn_at_the_flex_grow_share_of_the_column() {
    // The 100pt column gives the list the 80pt left by the 20pt rect.
    let yaml = "page: { margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: { x: 0, y: 0, w: 200, h: 100 }\n        items:\n          - id: l\n            type: list\n            data: { key: lines }\n            style: { fontSize: 10, lineHeight: 1.0 }\n            box: { flexGrow: 1 }\n          - type: rect\n            style: { borderWidth: 1 }\n            box: { w: 20, h: 20 }\n";
    let out = run_full(yaml, json!({ "lines": ["a", "b"] }));
    assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    let placed = crate::boxes::find(&out.boxes.pages[0], "l");
    assert_eq!(
        (
            rect_shapes(&out.document.pages[0])[0].y,
            (placed.border.y, placed.border.h)
        ),
        (80.0, (0.0, 80.0))
    );
}

#[test]
fn a_list_in_a_stretch_row_takes_the_row_height() {
    // `alignItems` defaults to `stretch`, so a list without an authored
    // `h` is drawn as tall as the 60pt row: its border rect is 60pt tall.
    let yaml = "page: { margin: 0 }\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: { x: 0, y: 0, w: 200, h: 60, direction: row }\n        items:\n          - id: l\n            type: list\n            data: { key: lines }\n            style: { fontSize: 10, lineHeight: 1.0, borderWidth: 1 }\n";
    let out = run_full(yaml, json!({ "lines": ["a", "b"] }));
    assert!(out.diagnostics.is_empty(), "{:?}", out.diagnostics);
    let placed = crate::boxes::find(&out.boxes.pages[0], "l");
    let rects: Vec<(f64, f64, f64, f64)> = rect_shapes(&out.document.pages[0])
        .iter()
        .map(|r| (r.x, r.y, r.w, r.h))
        .collect();
    assert_eq!(rects, vec![(0.0, 0.0, 200.0, 60.0)]);
    assert_eq!((placed.border.y, placed.border.h), (0.0, 60.0));
}

#[test]
fn entries_that_exactly_fill_the_box_are_all_kept() {
    // Three 19.2pt lines (12pt at 1.6) in a 57.6pt box, then 0.005pt and
    // 0.02pt short of them.
    for (h, expected) in [
        (57.6, vec!["あ", "い", "う"]),
        (57.595, vec!["あ", "い", "う"]),
        (57.58, vec!["あ", "+2"]),
    ] {
        let (doc, diags) = run(
            &format!(
                r#"
page: {{ margin: 0 }}
sections:
  body:
    type: absolute
    items:
      - type: list
        box: {{ x: 0, y: 0, w: 200, h: {h} }}
        data: {{ key: lines }}
        style: {{ fontSize: 12, lineHeight: 1.6 }}
"#
            ),
            json!({ "lines": ["あ", "い", "う"] }),
        );
        assert!(diags.items.is_empty(), "{h}: {diags:?}");
        assert_eq!(lines_of(&doc.pages[0]), expected, "{h}");
    }
}
