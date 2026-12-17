//! Vertical (縦書き) text end to end: `writingMode: vertical_rl` turns a
//! plain text item into a column block laid right-to-left. Fixed-pitch
//! `biz-ud-gothic` (10pt, lineHeight 1.0) makes every column 10pt wide and
//! every upright cell a constant height, so column geometry is exact.

use crate::common::*;
use shojiku_core::TextOrientation;

/// A single vertical flow text item with a definite box.
fn tmpl(text: &str, style_extra: &str, box_extra: &str) -> String {
    format!(
        r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 300, h: 300 }}
    items:
      - type: text
        text: "{text}"
        box: {{ w: 200, h: 100{box_extra} }}
        style: {{ fontSize: 10, lineHeight: 1.0, fontFamily: biz-ud-gothic, writingMode: vertical_rl{style_extra} }}
"#
    )
}

#[test]
fn a_vertical_block_marks_its_orientation() {
    let (doc, diags) = run(&tmpl("あいうえお", "", ""), json!({}));
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.vertical, Some(TextOrientation::Mixed));
}

#[test]
fn columns_lay_out_right_to_left() {
    // 15 upright cells, ~10pt each, in a 100pt-tall box → ~10 per column,
    // so two columns. The first column sits at the box's right edge, the
    // second one column-width (10pt) to its left.
    let (doc, diags) = run(&tmpl("あいうえおかきくけこさしすせそ", "", ""), json!({}));
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.lines.len(), 2);
    // Content right edge = x(0) + w(200) = 200; first column left = 190.
    assert!(
        (block.lines[0].x - 190.0).abs() < 0.01,
        "{:?}",
        block.lines[0].x
    );
    // The second column steps left by exactly one column width (10pt).
    assert!((block.lines[0].x - block.lines[1].x - 10.0).abs() < 0.01);
}

#[test]
fn columns_start_at_the_box_top() {
    let (doc, _d) = run(&tmpl("あい", "", ""), json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    // textAlign defaults to left → top of the column (y = 0, no padding).
    assert!((block.lines[0].y - 0.0).abs() < 0.01);
}

#[test]
fn text_align_center_offsets_the_column_down() {
    // One short column (2 cells ≈ 20pt) in a 100pt-tall content box:
    // centered → (100 - 20) / 2 = 40pt from the top.
    let (doc, _d) = run(&tmpl("あい", ", textAlign: center", ""), json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    assert!(
        block.lines[0].y > 30.0 && block.lines[0].y < 45.0,
        "{:?}",
        block.lines[0].y
    );
}

#[test]
fn writing_mode_inherits_from_a_container() {
    // The container sets vertical writing; the plain text child inherits it.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 300, h: 300 }
    items:
      - type: container
        box: { w: 200, h: 100 }
        style: { writingMode: vertical_rl, fontFamily: biz-ud-gothic, fontSize: 10 }
        items:
          - type: text
            text: "あいう"
            box: { x: 0, y: 0, w: 100, h: 100 }
"#,
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.vertical, Some(TextOrientation::Mixed));
}

#[test]
fn upright_orientation_reaches_the_tree() {
    let (doc, _d) = run(&tmpl("Ab", ", textOrientation: upright", ""), json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.vertical, Some(TextOrientation::Upright));
}

#[test]
fn a_link_on_vertical_text_reaches_the_tree() {
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 300, h: 300 }
    items:
      - type: text
        text: "あいう"
        box: { w: 200, h: 100 }
        link: { url: "https://example.com" }
        style: { fontSize: 10, fontFamily: biz-ud-gothic, writingMode: vertical_rl }
"#,
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.link.as_deref(), Some("https://example.com"));
}

#[test]
fn too_many_columns_warn_overflow_outside_a_flow_region() {
    // A 25pt-wide box holds two 10pt columns before overflowing left; a
    // long text needs more. As a CONTAINER child (not a direct flow item,
    // so column pagination cannot take over) it warns like any horizontal
    // overflow — the direct-flow case paginates instead (vertical_paginate).
    let (_doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 300, h: 300 }
    items:
      - type: container
        box: { w: 300, h: 100 }
        items:
          - type: text
            text: "あいうえおかきくけこさしすせそたちつてと"
            box: { x: 100, y: 0, w: 25, h: 30 }
            style: { fontSize: 10, lineHeight: 1.0, fontFamily: biz-ud-gothic, writingMode: vertical_rl }
"#,
        json!({}),
    );
    assert!(diags.iter().any(|d| d.code == "vertical_text_overflow"));
}

#[test]
fn auto_height_wraps_against_the_region() {
    // No box height: the column wraps against the flow region height and
    // the block still marks itself vertical (the auto-height branch).
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 300, h: 40 }
    items:
      - type: text
        text: "あいうえおかきく"
        box: { w: 200 }
        style: { fontSize: 10, lineHeight: 1.0, fontFamily: biz-ud-gothic, writingMode: vertical_rl }
"#,
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.vertical, Some(TextOrientation::Mixed));
    // The 40pt region fits ~4 cells per column → the 8 chars need 2 columns.
    assert!(block.lines.len() >= 2, "got {} columns", block.lines.len());
}

#[test]
fn text_align_right_pushes_the_column_to_the_bottom() {
    // A short column right-aligned sits at the box bottom: (100 - ~20).
    let (doc, _d) = run(&tmpl("あい", ", textAlign: right", ""), json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    assert!(block.lines[0].y > 70.0, "got {:?}", block.lines[0].y);
}

#[test]
fn lines_carry_the_column_down_extent() {
    // Three fixed-pitch cells: the line's `width` is the measured extent
    // DOWN the column (the link-annotation rect side), not the cross-axis
    // column width (which rides `line_height`).
    let (doc, _d) = run(&tmpl("あいう", "", ""), json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    assert!(
        block.lines[0].width > 2.5 * block.line_height,
        "expected a 3-cell down-extent, got width {} vs column width {}",
        block.lines[0].width,
        block.line_height
    );
}

#[test]
fn an_over_tall_vertical_block_stays_atom_unit() {
    // A giant font makes every cell taller than the flow region, so the
    // auto-height block exceeds it — the horizontal splitter must NOT
    // restack the columns as rows (`y = k × line_height`); the block
    // places whole, columns side by side at the top.
    let (doc, _d) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 500, h: 60 }
    items:
      - type: text
        text: "ああああ"
        box: { w: 500 }
        style: { fontSize: 80, lineHeight: 1.0, fontFamily: biz-ud-gothic, writingMode: vertical_rl }
"#,
        json!({}),
    );
    assert_eq!(doc.pages.len(), 1, "atom-unit: no per-column page split");
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.lines.len(), 4, "one over-tall char per column");
    for line in &block.lines {
        assert!(line.y.abs() < 0.01, "columns stay at the top: {:?}", line.y);
    }
}

#[test]
fn an_auto_basis_yields_a_single_column() {
    // Inside an auto-height container there is no inline basis to wrap
    // against: the column length is unconstrained (CSS auto) — one column,
    // never a one-char-per-column cascade.
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 300, h: 300 }
    items:
      - type: container
        box: { w: 250 }
        items:
          - type: text
            text: "あいうえおかきく"
            box: { x: 0, y: 0, w: 200 }
            style: { fontSize: 10, fontFamily: biz-ud-gothic, writingMode: vertical_rl }
"#,
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(block.lines.len(), 1, "unconstrained basis → one column");
    assert!(block.lines[0].y.is_finite() && block.lines[0].y.abs() < 0.01);
}

/// What a vertical text looks like once placed: every column's `(x, y)`,
/// the `(y, h)` of the text's box in the box index, and the y of the 10pt
/// rect that follows it in the same container.
#[derive(Debug, PartialEq)]
struct Placed {
    columns: Vec<(f64, f64)>,
    text_box: (f64, f64),
    next_rect_y: f64,
    diagnostic_codes: Vec<String>,
}

/// A container with `parent_box` appended to `{ x: 0, y: 0, w: 200 }`,
/// holding a vertical `text` (or `spans`, when `rich`) of `cells` upright
/// 10pt cells with `text_box` as its box body and `style_extra` appended to
/// its style, then a 10pt rect.
fn placed_vertical_text(
    parent_box: &str,
    cells: &str,
    text_box: &str,
    style_extra: &str,
    rich: bool,
) -> Placed {
    let content = if rich {
        format!("spans:\n              - text: \"{cells}\"")
    } else {
        format!("text: \"{cells}\"")
    };
    let yaml = format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: {{ x: 0, y: 0, w: 200{parent_box} }}\n        items:\n          - id: t\n            type: text\n            {content}\n            box: {{ {text_box} }}\n            style: {{ fontFamily: biz-ud-gothic, fontSize: 10, lineHeight: 1.0, writingMode: vertical_rl{style_extra} }}\n          - type: rect\n            style: {{ borderWidth: 1 }}\n            box: {{ w: 20, h: 10 }}\n"
    );
    let out = run_full(&yaml, json!({}));
    let placed = crate::boxes::find(&out.boxes.pages[0], "t");
    Placed {
        diagnostic_codes: out
            .diagnostics
            .iter()
            .map(|d| d.code.as_str().to_string())
            .collect(),
        columns: text_blocks(&out.document.pages[0])[0]
            .lines
            .iter()
            .map(|l| (l.x, l.y))
            .collect(),
        text_box: (placed.border.y, placed.border.h),
        next_rect_y: rect_shapes(&out.document.pages[0])[0].y,
    }
}

/// `placed_vertical_text` for both the plain and the rich spelling, which
/// must place identically.
fn placed_both_ways(parent_box: &str, cells: &str, text_box: &str, style_extra: &str) -> Placed {
    let plain = placed_vertical_text(parent_box, cells, text_box, style_extra, false);
    let rich = placed_vertical_text(parent_box, cells, text_box, style_extra, true);
    assert_eq!(plain, rich);
    plain
}

#[test]
fn an_auto_height_vertical_text_is_drawn_at_min_height() {
    // The one 50pt column in an auto-height container: minHeight 80 makes
    // the box 80pt tall.
    assert_eq!(
        placed_both_ways("", "あいうえお", "minHeight: 80", ""),
        Placed {
            columns: vec![(190.0, 0.0)],
            text_box: (0.0, 80.0),
            next_rect_y: 80.0,
            diagnostic_codes: vec![]
        }
    );
}

#[test]
fn a_vertical_text_in_a_definite_height_parent_aligns_its_column_within_min_height() {
    // The one 20pt column is centred in the 80pt box that minHeight makes:
    // (80 - 20) / 2, not within the 200pt parent.
    assert_eq!(
        placed_both_ways(", h: 200", "あい", "minHeight: 80", ", textAlign: center"),
        Placed {
            columns: vec![(190.0, 30.0)],
            text_box: (0.0, 80.0),
            next_rect_y: 80.0,
            diagnostic_codes: vec![]
        }
    );
}

#[test]
fn a_vertical_text_without_a_height_aligns_within_its_own_box_in_a_definite_height_parent() {
    // The box is as tall as its one 20pt column, so there is no slack to
    // centre or right-align the column in.
    for align in [", textAlign: center", ", textAlign: right"] {
        assert_eq!(
            placed_both_ways(", h: 200", "あい", "", align),
            Placed {
                columns: vec![(190.0, 0.0)],
                text_box: (0.0, 20.0),
                next_rect_y: 20.0,
                diagnostic_codes: vec![]
            }
        );
    }
}

#[test]
fn a_vertical_text_wraps_at_max_height_in_an_auto_height_parent() {
    // maxHeight 25 fits two 10pt cells per column: 3 columns, the tallest
    // 20pt, so the box is 20pt tall and the rect follows at y 20.
    assert_eq!(
        placed_both_ways("", "あいうえお", "maxHeight: 25", ""),
        Placed {
            columns: vec![(190.0, 0.0), (180.0, 0.0), (170.0, 0.0)],
            text_box: (0.0, 20.0),
            next_rect_y: 20.0,
            diagnostic_codes: vec![]
        }
    );
}

#[test]
fn a_vertical_text_wraps_at_max_height_in_a_parent_whose_inner_height_is_zero() {
    // The parent is 10pt tall with 5pt of padding above and below, so its
    // inner height is 0: that is not a definite height to wrap at, and
    // maxHeight 25 alone decides (3 columns, the tallest 20pt) below the
    // 5pt top padding.
    assert_eq!(
        placed_both_ways(
            ", h: 10, padding: { top: 5, bottom: 5 }",
            "あいうえお",
            "maxHeight: 25",
            ""
        ),
        Placed {
            columns: vec![(190.0, 5.0), (180.0, 5.0), (170.0, 5.0)],
            text_box: (5.0, 20.0),
            next_rect_y: 25.0,
            diagnostic_codes: vec!["container_overflow".to_string()]
        }
    );
}

#[test]
fn a_vertical_text_with_a_height_wraps_at_that_height() {
    assert_eq!(
        placed_both_ways("", "あいうえお", "h: 25", ""),
        Placed {
            columns: vec![(190.0, 0.0), (180.0, 0.0), (170.0, 0.0)],
            text_box: (0.0, 25.0),
            next_rect_y: 25.0,
            diagnostic_codes: vec![]
        }
    );
}

#[test]
fn a_vertical_text_wraps_at_max_height_in_a_taller_definite_height_parent() {
    assert_eq!(
        placed_both_ways(", h: 200", "あいうえお", "maxHeight: 25", ""),
        Placed {
            columns: vec![(190.0, 0.0), (180.0, 0.0), (170.0, 0.0)],
            text_box: (0.0, 20.0),
            next_rect_y: 20.0,
            diagnostic_codes: vec![]
        }
    );
}

#[test]
fn a_vertical_text_wraps_at_min_height_in_a_shorter_definite_height_parent() {
    // The 40pt parent would wrap 8 cells into 2 columns; minHeight 80 makes
    // the wrap length 80pt, so they stay in one column.
    assert_eq!(
        placed_both_ways(", h: 40", "あいうえおかきく", "minHeight: 80", ""),
        Placed {
            columns: vec![(190.0, 0.0)],
            text_box: (0.0, 80.0),
            next_rect_y: 80.0,
            diagnostic_codes: vec!["container_overflow".to_string()]
        }
    );
}

/// A column container (auto height) holding a vertical text of two upright
/// cells (one 20pt column), written as `text` or as one `spans` entry, with
/// `minHeight: 80` and `textAlign: center`. Returns the column's `(x, y)`.
fn centred_column_in_a_vertical_text_at_min_height(rich: bool) -> (f64, f64) {
    let content = if rich {
        "spans:\n              - text: \"あい\""
    } else {
        "text: \"あい\""
    };
    let yaml = format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: {{ x: 0, y: 0, w: 200 }}\n        items:\n          - type: text\n            {content}\n            box: {{ minHeight: 80 }}\n            style: {{ fontFamily: biz-ud-gothic, fontSize: 10, lineHeight: 1.0, writingMode: vertical_rl, textAlign: center }}\n"
    );
    let (doc, diags) = run(&yaml, json!({}));
    assert!(diags.is_empty(), "{diags:?}");
    let line = &text_blocks(&doc.pages[0])[0].lines[0];
    (line.x, line.y)
}

#[test]
fn a_vertical_text_drawn_at_min_height_aligns_its_column_within_the_box() {
    // The one 20pt column is centred in the 80pt box that minHeight makes:
    // (80 - 20) / 2.
    assert_eq!(
        centred_column_in_a_vertical_text_at_min_height(false),
        (190.0, 30.0)
    );
}

#[test]
fn a_vertical_rich_text_drawn_at_min_height_aligns_its_column_within_the_box() {
    assert_eq!(
        centred_column_in_a_vertical_text_at_min_height(true),
        (190.0, 30.0)
    );
}
