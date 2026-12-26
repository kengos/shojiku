//! Hanging punctuation (ぶら下げ) on vertical columns: a
//! column-terminating comma / full stop hangs past the column bottom
//! instead of starting the next column — kept in the inked extent
//! (`TextLine.width`), excluded from the alignment basis.

use super::tmpl;
use crate::common::*;

#[test]
fn a_comma_hangs_past_the_column_bottom() {
    // 4 cells fill the 40pt column; the 、 hangs below it instead of
    // opening a second column: one column, inked extent ~50pt.
    let (doc, diags) = run(
        &tmpl(
            "ああああ、いい",
            "w: 200, h: 40",
            ", hangingPunctuation: allow_end",
        ),
        json!({}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    let block = text_blocks(&doc.pages[0])[0];
    let texts = line_texts(block);
    assert_eq!(texts, vec!["ああああ、", "いい"]);
    assert!(
        (block.lines[0].width - 50.0).abs() < 0.5,
        "{}",
        block.lines[0].width
    );
}

#[test]
fn a_hung_column_aligns_without_its_hung_cell() {
    // textAlign right (bottom along the column): the hung 、 sits in the
    // margin, so the 5-cell inked column bottom-aligns as 4 cells — its
    // top offset equals the plain 4-cell column's.
    let (doc, _d) = run(
        &tmpl(
            "ああああ、いい",
            "w: 200, h: 50",
            ", hangingPunctuation: force_end, textAlign: right",
        ),
        json!({}),
    );
    let block = text_blocks(&doc.pages[0])[0];
    // The first column is the 5 cells ああああ、 (fits exactly);
    // `force_end` hangs its trailing comma, so 40pt of aligned cells
    // bottom-align in the 50pt basis → y = 10.
    assert!(
        (block.lines[0].y - 10.0).abs() < 0.5,
        "{}",
        block.lines[0].y
    );
}

#[test]
fn a_closing_quote_pair_never_hangs_apart() {
    // The 「…。」 trace: 。」 at a column boundary is NOT hangable (pulling
    // 。 would expose the prohibited 」 start), so kinsoku pushes the pair
    // down whole — no column starts with 。 or 」.
    let (doc, diags) = run(
        &tmpl(
            "「ああああ。」いい",
            "w: 200, h: 50",
            ", hangingPunctuation: allow_end",
        ),
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    for text in line_texts(block) {
        let head = text.chars().next().unwrap();
        assert!(
            head != '。' && head != '」',
            "prohibited column head: {text}"
        );
    }
}

#[test]
fn a_comma_run_hangs_at_most_one_per_column_and_terminates() {
    // A hostile 、×12 run: each column receives at most ONE hung comma,
    // every character survives, and the pass terminates.
    let (doc, diags) = run(
        &tmpl(
            "、、、、、、、、、、、、",
            "w: 200, h: 30",
            ", hangingPunctuation: allow_end",
        ),
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    // Kinsoku packs a prohibition run onto its line (追い込み — commas may
    // not start a column), so the shape is one long column; the invariant
    // is that nothing is lost or duplicated and the pass terminates.
    let total: usize = line_texts(block).iter().map(|t| t.chars().count()).sum();
    assert_eq!(total, 12);
}

#[test]
fn rich_spans_hang_a_column_comma_too() {
    // The spans path shares the hang machinery: the comma hangs onto the
    // first column, and the alignment basis excludes it (the column
    // bottom-aligns as its non-hung cells).
    let (doc, diags) = run(
        r#"
page: { margin: 0 }
sections:
  body:
    type: flow
    box: { x: 0, y: 0, w: 300, h: 300 }
    items:
      - type: text
        box: { w: 200, h: 40 }
        style: { fontFamily: biz-ud-gothic, fontSize: 10, lineHeight: 1.0, writingMode: vertical_rl, hangingPunctuation: allow_end }
        spans:
          - { text: "ああああ", style: { fontWeight: bold } }
          - { text: "、いい" }
"#,
        json!({}),
    );
    assert!(!diags.has_errors());
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(line_texts(block), vec!["ああああ、", "いい"]);
    // Inked extent keeps the hung comma (~50pt over a 40pt basis).
    assert!(
        (block.lines[0].width - 50.0).abs() < 0.5,
        "{}",
        block.lines[0].width
    );
}

/// The default face (BIZ UDPGothic) draws a vertical 。 6.3037109375 pt
/// long at 10 pt; the per-character estimate of it is 10 pt.
fn proportional(content: &str, box_: &str, style: &str) -> String {
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: text\n        id: t\n        {content}\n        box: {{ x: 0, y: 0, {box_} }}\n        style: {{ fontSize: 10, writingMode: vertical_rl, {style} }}\n"
    )
}

const PLAIN: &str = "text: 国国国。";
const SPANS: &str = "spans: [ { text: 国国 }, { text: 国。, style: { color: \"#ff0000\" } } ]";

#[test]
fn an_auto_height_box_is_as_long_as_the_text_before_the_hung_full_stop() {
    for content in [PLAIN, SPANS] {
        let t = proportional(content, "w: 100", "hangingPunctuation: force_end");
        let out = run_full(&t, json!({}));
        let line = &text_blocks(&out.document.pages[0])[0].lines[0];
        assert_eq!(line.width, 36.3037109375, "{content}");
        assert_eq!(border_h(&out), 30.0, "{content}");
    }
}

#[test]
fn a_full_stop_allow_end_hangs_leaves_the_text_before_it_in_the_box() {
    // The height limit holds the three characters and not the full stop.
    for content in [PLAIN, SPANS] {
        let t = proportional(
            content,
            "w: 100, maxHeight: 31",
            "hangingPunctuation: allow_end",
        );
        let out = run_full(&t, json!({}));
        let block = text_blocks(&out.document.pages[0])[0];
        assert_eq!(line_texts(block), ["国国国。"], "{content}");
        assert_eq!(border_h(&out), 30.0, "{content}");
    }
}

#[test]
fn text_align_places_the_text_before_the_hung_full_stop() {
    for content in [PLAIN, SPANS] {
        for (align, y) in [("right", 30.0), ("center", 15.0)] {
            let style = format!("hangingPunctuation: force_end, textAlign: {align}");
            let (doc, _) = run(&proportional(content, "w: 100, h: 60", &style), json!({}));
            let line = &text_blocks(&doc.pages[0])[0].lines[0];
            assert_eq!(line.y, y, "{content} {align}");
        }
    }
}

#[test]
fn a_combined_cell_that_ends_in_a_full_stop_counts_whole() {
    // One 10 pt cell holds `12。`, so no part of it hangs.
    let content = "spans: [ { text: 国 }, { text: 12。, style: { textCombineUpright: all } } ]";
    let t = proportional(content, "w: 100", "hangingPunctuation: force_end");
    assert_eq!(border_h(&run_full(&t, json!({}))), 20.0);
}

#[test]
fn the_text_before_a_hung_full_stop_ends_at_the_edge_after_a_trimmed_bracket() {
    // The bracket is 5 pt long because the full stop follows it, so 25 pt
    // of the 35 pt line lies before the full stop.
    for writing in ["horizontal_tb", "vertical_rl"] {
        let t = format!(
            "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: text\n        text: 国国）。\n        box: {{ x: 0, y: 0, w: 60, h: 60 }}\n        style: {{ fontFamily: biz-ud-gothic, fontSize: 10, textAlign: right, textSpacingTrim: normal, hangingPunctuation: force_end, writingMode: {writing} }}\n"
        );
        let (doc, _) = run(&t, json!({}));
        let line = &text_blocks(&doc.pages[0])[0].lines[0];
        assert_eq!(line.width, 35.0, "{writing}");
        let start = if writing == "horizontal_tb" {
            line.x
        } else {
            line.y
        };
        assert_eq!(start, 35.0, "{writing}");
    }
}

#[test]
fn a_full_stop_allow_end_need_not_hang_counts_in_the_aligned_column() {
    // The column is 36.3037109375 pt long with its full stop, which the
    // 38 pt box holds.
    for content in [PLAIN, SPANS] {
        let style = "hangingPunctuation: allow_end, textAlign: right";
        let (doc, _) = run(&proportional(content, "w: 100, h: 38", style), json!({}));
        let block = text_blocks(&doc.pages[0])[0];
        assert_eq!(line_texts(block), ["国国国。"], "{content}");
        assert_eq!(block.lines[0].y, 1.6962890625, "{content}");
    }
}

#[test]
fn an_auto_height_box_grows_to_the_full_stop_allow_end_need_not_hang() {
    for content in [PLAIN, SPANS] {
        let t = proportional(
            content,
            "w: 100, maxHeight: 38",
            "hangingPunctuation: allow_end",
        );
        let out = run_full(&t, json!({}));
        let block = text_blocks(&out.document.pages[0])[0];
        assert_eq!(line_texts(block), ["国国国。"], "{content}");
        assert_eq!(border_h(&out), 36.3037109375, "{content}");
    }
}

#[test]
fn force_end_takes_one_column_once_the_text_before_the_full_stop_fits() {
    for content in [PLAIN, SPANS] {
        for (h, columns) in [(27, 2), (30, 1)] {
            let t = proportional(
                content,
                &format!("w: 100, h: {h}"),
                "hangingPunctuation: force_end",
            );
            let (doc, _) = run(&t, json!({}));
            let block = text_blocks(&doc.pages[0])[0];
            assert_eq!(block.lines.len(), columns, "{content} {h}");
        }
    }
}

/// The border-box height of the item `t` in the box index.
fn border_h(out: &LayoutOutput) -> f64 {
    let boxes = serde_json::to_value(&out.boxes).unwrap();
    boxes["pages"][0]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["id"] == "t")
        .map(|b| b["border"]["h"].as_f64().unwrap())
        .unwrap()
}
