//! Text whose drawn length fits its box is not broken, though the sum of
//! its per-character advances is longer: first the boxes the engine sizes
//! from the text (an `auto` grid column, a row child with no width, a
//! vertical block that a row or a table cell lays out again at its own
//! height), then boxes with an authored size or limit.

use crate::common::*;

/// The length `お名前（漢字）` is drawn at as a 10 pt column in the default
/// face; its seven advances add up to more.
const NAME_H: f64 = 59.8046875;

fn lines(doc: &LayoutDocument) -> Vec<Vec<String>> {
    text_blocks(&doc.pages[0])
        .iter()
        .map(|b| line_texts(b))
        .collect()
}

/// A text item in a container 300 pt wide; `content` is its `text:` or
/// `spans:`.
fn in_container(container: &str, content: &str, style: &str) -> String {
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: container\n        box: {{ x: 0, y: 0, w: 300, {container} }}\n        items:\n          - type: text\n            id: t\n            {content}\n            style: {{ fontSize: 10, {style} }}\n"
    )
}

/// A 10 pt text item in the box `box_`; `extra` holds more keys of it.
fn text(content: &str, box_: &str, style: &str, extra: &str) -> String {
    format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: absolute\n    items:\n      - type: text\n        id: t\n        text: \"{content}\"\n        box: {{ x: 0, y: 0, {box_} }}\n        style: {{ fontSize: 10, {style} }}\n{extra}"
    )
}

/// The border box of the item `t` in the box index, as `(w, h)`.
fn border(out: &LayoutOutput) -> (f64, f64) {
    let boxes = serde_json::to_value(&out.boxes).unwrap();
    let item = boxes["pages"][0]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["id"] == "t")
        .unwrap();
    let side = |key: &str| item["border"][key].as_f64().unwrap();
    (side("w"), side("h"))
}

const GRID: &str = "type: grid, columns: [auto, 1fr]";
const ROW: &str = "direction: row";
const VERTICAL: &str = "writingMode: vertical_rl";

#[test]
fn a_box_sized_from_its_text_holds_it_in_one_line() {
    for container in [GRID, ROW] {
        let t = in_container(container, "text: office", "lineHeight: 1.4");
        let out = run_full(&t, json!({}));
        assert_eq!(lines(&out.document), [["office"]], "{container}");
        assert_eq!(border(&out), (32.3828125, 14.0), "{container}");
    }
}

#[test]
fn spans_take_one_line_in_a_box_as_wide_as_they_are_drawn() {
    let spans = |w: f64| {
        let t = text("office", &format!("w: {w}"), "lineHeight: 1.4", "").replace(
            "text: \"office\"",
            "spans: [ { text: off }, { text: ice office, style: { fontSize: 12 } } ]",
        );
        run(&t, json!({})).0
    };
    let width = text_blocks(&spans(200.0).pages[0])[0].lines[0].width;
    assert_eq!(lines(&spans(width)), [["office office"]]);
    assert_eq!(lines(&spans(width - 0.02)), [["office", "office"]]);
}

#[test]
fn an_auto_column_holds_a_line_with_trimmed_brackets() {
    let style = "fontFamily: biz-ud-gothic, textSpacingTrim: normal";
    let out = run_full(
        &in_container(GRID, "text: 「見出し」（税込）", style),
        json!({}),
    );
    assert_eq!(lines(&out.document), [["「見出し」（税込）"]]);
    assert_eq!(border(&out).0, 80.0);
}

#[test]
fn a_vertical_block_a_row_lays_out_again_keeps_its_column_and_its_height() {
    for (content, joined, h) in [
        ("text: お名前（漢字）", "お名前（漢字）", NAME_H),
        ("text: 国国、国国", "国国、国国", 46.3037109375),
        ("text: office", "office", 32.3828125),
        (
            "spans: [ { text: お名前 }, { text: （漢字） } ]",
            "お名前（漢字）",
            NAME_H,
        ),
    ] {
        let out = run_full(&in_container(ROW, content, VERTICAL), json!({}));
        assert_eq!(lines(&out.document), [[joined]], "{content}");
        assert_eq!(border(&out).1, h, "{content}");
    }
}

#[test]
fn a_row_keeps_the_column_whose_full_stop_force_end_hangs() {
    let style = "writingMode: vertical_rl, hangingPunctuation: force_end";
    for content in [
        "text: お名前（漢字）。",
        "spans: [ { text: お名前 }, { text: （漢字）。 } ]",
    ] {
        let out = run_full(&in_container(ROW, content, style), json!({}));
        assert_eq!(lines(&out.document), [["お名前（漢字）。"]], "{content}");
        assert_eq!(border(&out).1, NAME_H, "{content}");
    }
}

#[test]
fn an_auto_table_row_holds_its_vertical_cells_in_one_column() {
    let t = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    items:\n      - type: table\n        cellPadding: 0\n        row: { minHeight: 0 }\n        header: { visuallyHidden: true }\n        data: { key: rows }\n        columns:\n          - label: A\n            width: 100\n            cell:\n              items:\n                - type: text\n                  data: { key: n }\n                  style: { fontSize: 10, writingMode: vertical_rl }\n          - { label: B, width: 100, data: { key: n }, style: { fontSize: 10, writingMode: vertical_rl } }\n";
    for name in ["office", "お名前（漢字）"] {
        let (doc, _) = run(t, json!({"rows": [{"n": name}]}));
        let cells: Vec<Vec<String>> = lines(&doc)
            .into_iter()
            .filter(|l| l[0] != "A" && l[0] != "B")
            .collect();
        assert_eq!(cells, [[name], [name]], "{name}");
    }
}

#[test]
fn an_auto_table_row_counts_the_lines_its_cell_is_drawn_in() {
    // The trimmed text is drawn 80 pt wide in the 80 pt cell.
    let t = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    items:\n      - type: table\n        cellPadding: 0\n        row: { minHeight: 0 }\n        header: { visuallyHidden: true }\n        data: { key: rows }\n        columns:\n          - { label: A, width: 80, data: { key: n }, style: { fontSize: 10, lineHeight: 1.4, fontFamily: biz-ud-gothic, textSpacingTrim: normal } }\n      - { type: text, text: after }\n";
    let (doc, _) = run(t, json!({"rows": [{"n": "「見出し」（税込）"}]}));
    let blocks = text_blocks(&doc.pages[0]);
    let after = blocks.last().unwrap();
    assert_eq!(line_texts(after), ["after"]);
    let cell = blocks
        .iter()
        .find(|b| b.lines[0].text.starts_with('「'))
        .unwrap();
    assert_eq!(line_texts(cell), ["「見出し」（税込）"]);
    let first = after.lines[0].y;
    let empty = run(t, json!({"rows": [{"n": "国"}]})).0;
    assert_eq!(
        text_blocks(&empty.pages[0]).last().unwrap().lines[0].y,
        first
    );
}

#[test]
fn a_block_under_a_height_limit_grows_to_the_column_it_fits_in() {
    let limit = "w: 100, maxHeight: 60";
    let out = run_full(&text("お名前（漢字）", limit, VERTICAL, ""), json!({}));
    assert_eq!(lines(&out.document), [["お名前（漢字）"]]);
    assert_eq!(border(&out).1, NAME_H);
    for (hanging, columns) in [("force_end", 1), ("allow_end", 2)] {
        let style = format!("{VERTICAL}, hangingPunctuation: {hanging}");
        let out = run_full(&text("お名前（漢字）。", limit, &style, ""), json!({}));
        assert_eq!(lines(&out.document)[0].len(), columns, "{hanging}");
    }
}

#[test]
fn text_align_places_the_line_that_fits() {
    for (align, x) in [("right", 0.6171875), ("center", 0.30859375)] {
        let style = format!("textAlign: {align}");
        let (doc, _) = run(&text("office", "w: 33", &style, ""), json!({}));
        let block = text_blocks(&doc.pages[0])[0];
        assert_eq!(line_texts(block), ["office"], "{align}");
        assert_eq!(block.lines[0].x, x, "{align}");
    }
}

#[test]
fn an_overflow_policy_leaves_the_line_that_fits_alone() {
    for policy in ["visible", "shrink", "ellipsis"] {
        for (content, box_, writing) in [
            ("office", "w: 32.4, h: 14", "horizontal_tb"),
            ("お名前（漢字）", "w: 14, h: 60", "vertical_rl"),
        ] {
            let style = format!("lineHeight: 1.4, writingMode: {writing}, textOverflow: {policy}");
            let (doc, diags) = run(&text(content, box_, &style, ""), json!({}));
            let block = text_blocks(&doc.pages[0])[0];
            assert_eq!(line_texts(block), [content], "{policy} {writing}");
            assert_eq!(block.font_size, 10.0, "{policy} {writing}");
            assert!(diags.is_empty(), "{policy} {writing}: {diags:?}");
        }
    }
}

#[test]
fn shrink_still_searches_the_size_by_the_estimate() {
    // The second paragraph breaks at 10 pt, so the search runs. The size it
    // settles on puts six advances of each word in the box, below the
    // 10 pt at which both words are drawn 32.4 pt wide.
    let style = "lineHeight: 1.0, textOverflow: shrink";
    let t = text("office\\noffice a", "w: 32.4, h: 20", style, "");
    let (doc, _) = run(&t, json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(line_texts(block), ["office", "office a"]);
    let advances: f64 = {
        let face = ja_store().face(None);
        "office a"
            .chars()
            .map(|c| face.advance(c, block.font_size))
            .sum()
    };
    assert!((advances - 32.4).abs() < 0.02, "{advances}");
}

#[test]
fn a_ruby_reading_stays_over_a_base_that_is_no_longer_split() {
    let ruby = "        ruby: [ { base: 漢字, text: かんじ } ]\n";
    let (doc, _) = run(
        &text("お名前（漢字）", "w: 100, maxHeight: 60", VERTICAL, ruby),
        json!({}),
    );
    assert_eq!(lines(&doc), [vec!["お名前（漢字）"], vec!["かんじ"]]);
}

#[test]
fn horizontal_spans_do_not_hang_so_their_full_stop_is_measured() {
    let hang = "hangingPunctuation: force_end, fontFamily: biz-ud-gothic";
    let (plain, _) = run(&text("国国国。", "w: 30", hang, ""), json!({}));
    assert_eq!(lines(&plain), [["国国国。"]]);
    let spans = text("国国国。", "w: 30", hang, "")
        .replace("text: \"国国国。\"", "spans: [ { text: 国国国。 } ]");
    let (spans, _) = run(&spans, json!({}));
    assert_eq!(lines(&spans), [["国国", "国。"]]);
}

#[test]
fn a_full_stop_allow_end_need_not_hang_counts_in_the_aligned_line() {
    for (align, x) in [("right", 5.0), ("center", 2.5)] {
        let style = format!(
            "textAlign: {align}, hangingPunctuation: allow_end, fontFamily: biz-ud-gothic, textSpacingTrim: normal"
        );
        let (doc, _) = run(&text("「国」「国」。", "w: 60", &style, ""), json!({}));
        let block = text_blocks(&doc.pages[0])[0];
        assert_eq!(line_texts(block), ["「国」「国」。"], "{align}");
        assert_eq!(block.lines[0].x, x, "{align}");
    }
}
