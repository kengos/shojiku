//! Text that exactly fills its line: the last character or word stays on
//! the line, also within the engine's 0.01pt overflow slack, in every kind
//! of box that wraps text. At `biz-ud-gothic` 14.4pt a full-width character
//! is 14.4pt and a Latin letter 7.2pt, so nine and eighteen of them fill
//! 129.6pt, and the sum of nine 14.4 is a little over 129.6 in `f64`.

use crate::common::*;

/// The size of the box side the lines run along.
const EXACT: f64 = 129.6;
/// Sides a line of `EXACT` pt fits: the exact one and one 0.005pt short.
const FITS: [f64; 2] = [EXACT, EXACT - 0.005];
/// A side 0.02pt short: past the slack, so the line does not fit.
const SHORT: f64 = EXACT - 0.02;

fn page(h: f64, item: &str) -> String {
    format!(
        r#"
page: {{ margin: 0 }}
sections:
  body:
    type: flow
    box: {{ x: 0, y: 0, w: 500, h: {h} }}
    items:
      - {item}
"#
    )
}

/// The style every fixture but the `auto` ones shares.
const FACE: &str = "fontFamily: biz-ud-gothic, fontSize: 14.4, lineHeight: 1.0";

/// A horizontal text item `w` pt wide. `body` is its `text:` or `spans:`.
fn horizontal(body: &str, w: f64, extra: &str) -> String {
    let item = format!("{{ type: text, {body}, box: {{ w: {w} }}, style: {{ {FACE}{extra} }} }}");
    page(500.0, &item)
}

/// A vertical text item `h` pt high.
fn vertical(body: &str, h: f64, extra: &str) -> String {
    let item = format!(
        "{{ type: text, {body}, box: {{ w: 200, h: {h} }}, \
         style: {{ {FACE}, writingMode: vertical_rl{extra} }} }}"
    );
    page(500.0, &item)
}

fn kuni(n: usize) -> String {
    "国".repeat(n)
}

fn text(s: &str) -> String {
    format!("text: \"{s}\"")
}

/// The lines of every text block, page by page, after checking that
/// nothing was reported.
fn pages(yaml: &str, params: Value) -> Vec<Vec<String>> {
    let (doc, diags) = run(yaml, params);
    assert!(diags.is_empty(), "{diags:?}\n{yaml}");
    doc.pages
        .iter()
        .map(|p| text_blocks(p).iter().flat_map(|b| line_texts(b)).collect())
        .collect()
}

fn lines(yaml: &str) -> Vec<String> {
    pages(yaml, json!({})).concat()
}

#[test]
fn full_width_characters_that_fill_the_width_stay_on_one_line() {
    for w in FITS {
        assert_eq!(lines(&horizontal(&text(&kuni(9)), w, "")), [kuni(9)], "{w}");
    }
    assert_eq!(
        lines(&horizontal(&text(&kuni(9)), SHORT, "")),
        [kuni(8), kuni(1)]
    );
}

#[test]
fn full_width_characters_that_fill_the_height_stay_in_one_column() {
    for h in FITS {
        assert_eq!(lines(&vertical(&text(&kuni(9)), h, "")), [kuni(9)], "{h}");
    }
    assert_eq!(
        lines(&vertical(&text(&kuni(9)), SHORT, "")),
        [kuni(8), kuni(1)]
    );
}

#[test]
fn words_that_fill_the_width_stay_on_one_line() {
    let words = text("aaaaa bbbbb cccccc");
    for w in FITS {
        assert_eq!(
            lines(&horizontal(&words, w, "")),
            ["aaaaa bbbbb cccccc"],
            "{w}"
        );
    }
    assert_eq!(
        lines(&horizontal(&words, SHORT, "")),
        ["aaaaa bbbbb", "cccccc"]
    );
}

#[test]
fn a_word_as_wide_as_the_line_moves_down_whole() {
    let body = text(&format!("a {} c", "b".repeat(18)));
    for w in FITS {
        assert_eq!(
            lines(&horizontal(&body, w, "")),
            ["a".to_string(), "b".repeat(18), "c".to_string()],
            "{w}"
        );
    }
    // Past the slack the word is wider than a line, so it is cut to fill
    // the space after `a `.
    assert_eq!(
        lines(&horizontal(&body, SHORT, "")),
        [format!("a {}", "b".repeat(15)), "bbb c".to_string()]
    );
}

#[test]
fn a_word_wider_than_the_line_is_cut_where_the_line_is_full() {
    let body = text(&"a".repeat(40));
    for w in FITS {
        assert_eq!(
            lines(&horizontal(&body, w, "")),
            [18, 18, 4].map(|n| "a".repeat(n)),
            "{w}"
        );
    }
    assert_eq!(
        lines(&horizontal(&body, SHORT, "")),
        [17, 17, 6].map(|n| "a".repeat(n))
    );
}

#[test]
fn a_word_across_two_spans_that_fills_the_width_stays_on_one_line() {
    let body = "spans: [ { text: \"aaaa bbbb\" }, { text: \"bbbbbbbbb\" } ]";
    for w in FITS {
        assert_eq!(
            lines(&horizontal(body, w, "")),
            [format!("aaaa {}", "b".repeat(13))],
            "{w}"
        );
    }
    assert_eq!(
        lines(&horizontal(body, SHORT, "")),
        ["aaaa".to_string(), "b".repeat(13)]
    );
}

#[test]
fn a_combined_cell_that_fills_the_column_stays_in_it() {
    let body = format!(
        "spans: [ {{ text: \"{}\" }}, {{ text: \"31\", style: {{ textCombineUpright: all }} }} ]",
        kuni(8)
    );
    for h in FITS {
        assert_eq!(
            lines(&vertical(&body, h, "")),
            [format!("{}31", kuni(8))],
            "{h}"
        );
    }
    assert_eq!(
        lines(&vertical(&body, SHORT, "")),
        [kuni(8), "31".to_string()]
    );
}

#[test]
fn a_full_stop_after_a_full_line_hangs_on_that_line() {
    let body = text(&format!("{}。国", kuni(9)));
    for w in FITS {
        assert_eq!(
            lines(&horizontal(&body, w, ", hangingPunctuation: allow_end")),
            [format!("{}。", kuni(9)), kuni(1)],
            "{w}"
        );
    }
    assert_eq!(
        lines(&horizontal(&body, SHORT, ", hangingPunctuation: allow_end")),
        [kuni(8), "国。国".to_string()]
    );
}

#[test]
fn full_lines_that_fill_the_page_take_one_page() {
    let item = |w: f64| {
        let body = text(&kuni(18));
        format!("{{ type: text, {body}, box: {{ w: {w} }}, style: {{ {FACE} }} }}")
    };
    // Two lines of 14.4pt fill the 28.8pt region; a third needs a page.
    for w in FITS {
        assert_eq!(
            pages(&page(28.8, &item(w)), json!({})),
            [[kuni(9), kuni(9)]],
            "{w}"
        );
    }
    assert_eq!(
        pages(&page(28.8, &item(SHORT)), json!({})),
        [vec![kuni(8), kuni(8)], vec![kuni(2)]]
    );
}

/// A one-line-high box of `w` pt with an overflow policy.
fn one_line_box(policy: &str, w: f64) -> String {
    let item = format!(
        "{{ type: text, {}, box: {{ w: {w}, h: 14.4 }}, \
         style: {{ {FACE}, textOverflow: {policy} }} }}",
        text(&kuni(9))
    );
    page(500.0, &item)
}

#[test]
fn ellipsis_and_shrink_leave_a_full_line_as_it_is() {
    for policy in ["ellipsis", "shrink"] {
        for w in FITS {
            let (doc, diags) = run(&one_line_box(policy, w), json!({}));
            assert!(diags.is_empty(), "{policy} {w}: {diags:?}");
            let block = text_blocks(&doc.pages[0])[0];
            assert_eq!(line_texts(block), [kuni(9)], "{policy} {w}");
            assert_eq!(block.font_size, 14.4, "{policy} {w}");
        }
    }
    let (doc, _) = run(&one_line_box("ellipsis", SHORT), json!({}));
    assert_eq!(
        line_texts(text_blocks(&doc.pages[0])[0]),
        [format!("{}…", kuni(7))]
    );
    let (doc, _) = run(&one_line_box("shrink", SHORT), json!({}));
    let block = text_blocks(&doc.pages[0])[0];
    assert_eq!(line_texts(block), [kuni(9)]);
    assert!(block.font_size < 14.4, "{}", block.font_size);
}

/// A one-column table; its header row holds `H`.
fn table(padding: f64, width: f64, extra: &str) -> String {
    page(
        500.0,
        &format!(
            "{{ type: table, data: {{ key: rows }}, cellPadding: {padding}, \
             columns: [ {{ label: H, data: {{ key: v }}, width: {width}, \
             style: {{ {FACE}{extra} }} }} ] }}"
        ),
    )
}

fn one_row(n: usize) -> Value {
    json!({ "rows": [{ "v": kuni(n) }] })
}

#[test]
fn a_table_cell_that_its_text_fills_keeps_one_line() {
    for w in [100.8, 100.8 - 0.005] {
        assert_eq!(
            pages(&table(0.0, w, ""), one_row(7)),
            [["H", &kuni(7)]],
            "{w}"
        );
    }
    assert_eq!(
        pages(&table(0.0, 100.8 - 0.02, ""), one_row(7)),
        [["H", &kuni(6), &kuni(1)]]
    );
}

#[test]
fn a_row_as_high_as_its_vertical_text_keeps_one_column() {
    // The row takes its height from the text and the padding; the padding
    // subtracted again leaves a little less than the text needs.
    assert_eq!(
        pages(&table(5.3, 60.0, ", writingMode: vertical_rl"), one_row(9)),
        [["H", &kuni(9)]]
    );
}

/// The lines of `ab` in a box with 3mm of padding on each side, in a 260pt
/// container laid out by `parent`. The box takes its width from the text and
/// the padding; the padding subtracted again leaves a little less than `ab`
/// needs.
fn padded_box_lines(parent: &str) -> Vec<String> {
    let item = format!(
        "{{ type: container, box: {{ w: 260, {parent} }}, items: [ \
         {{ type: text, text: ab, box: {{ padding: {{ left: 3mm, right: 3mm }} }}, \
         style: {{ fontSize: 10 }} }} ] }}"
    );
    lines(&page(500.0, &item))
}

#[test]
fn padded_text_in_an_auto_grid_column_keeps_one_line() {
    assert_eq!(
        padded_box_lines("type: grid, columns: [auto, auto]"),
        ["ab"]
    );
}

#[test]
fn padded_text_in_a_row_keeps_one_line() {
    assert_eq!(padded_box_lines("direction: row"), ["ab"]);
}
