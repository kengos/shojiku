//! Ruby over several sheets: every sheet draws the readings of its own
//! cells, and a reading whose base run goes on to the next sheet is
//! divided between them.

use super::grid_template;
use crate::common::*;

/// Every 4pt reading of each page as `(text, x, y)`, in drawing order.
fn readings(yaml: &str) -> Vec<Vec<(String, f64, f64)>> {
    let (doc, diags) = run(yaml, json!({}));
    assert!(!diags.has_errors(), "{diags:?}");
    doc.pages
        .iter()
        .map(|page| {
            text_blocks(page)
                .into_iter()
                .filter(|b| b.font_size == 4.0)
                .flat_map(|b| &b.lines)
                .map(|l| (l.text.clone(), l.x, l.y))
                .collect()
        })
        .collect()
}

/// A grid of 20pt cells with 4pt readings and a top padding of 10, on a
/// page that holds one sheet of `lines` lines.
fn sheets(text: &str, vertical: bool, lines: usize) -> String {
    let (mode, page_h) = match vertical {
        true => ("        writingMode: vertical_rl\n", 55.0),
        false => ("", 20.0 * lines as f64 + 10.0 * lines as f64 + 5.0),
    };
    grid_template(
        100.0,
        page_h,
        &format!(
            "        text: \"{text}\"\n        grid: {{ charsPerLine: 2, lines: {lines}, cellSize: 20, lineGap: 10 }}\n{mode}        markup: aozora\n        rubySize: 4\n        box: {{ padding: {{ top: 10 }} }}\n"
        ),
    )
}

fn reading(text: &str, x: f64, y: f64) -> (String, f64, f64) {
    (text.to_string(), x, y)
}

#[test]
fn a_reading_is_divided_over_the_sheets_of_its_base_run() {
    // Two cells to a sheet: あ春 / 夏秋 / 冬.
    let text = "あ春夏秋《はるなつあき》冬《ふゆ》";
    assert_eq!(
        readings(&sheets(text, false, 1)),
        [
            [reading("はる", 26.0, 6.0)],
            [reading("なつあき", 12.0, 6.0)],
            [reading("ふゆ", 6.0, 6.0)],
        ]
    );
    assert_eq!(
        readings(&sheets(text, true, 1)),
        [
            [reading("はる", 23.0, 36.0)],
            [reading("なつあき", 23.0, 22.0)],
            [reading("ふゆ", 23.0, 16.0)],
        ]
    );
}

#[test]
fn a_reading_over_three_sheets_is_divided_by_the_whole_base_run() {
    // 2 + 2 + 1 cells share ten characters as 4 + 4 + 2.
    let texts: Vec<Vec<String>> = readings(&sheets("一二三四五《いろはにほへとちりぬ》", false, 1))
        .into_iter()
        .map(|page| page.into_iter().map(|(text, ..)| text).collect())
        .collect();
    assert_eq!(texts, [["いろはに"], ["ほへとち"], ["りぬ"]]);
}

#[test]
fn a_reading_over_large_characters_is_divided_over_their_sheets() {
    // Each large character fills a sheet of 2 x 2 cells; は is on a third.
    let text = "会話《かいわ》［＃「会話」は大書き］葉《は》";
    assert_eq!(
        readings(&sheets(text, false, 2)),
        [
            [reading("かい", 16.0, 6.0)],
            [reading("わ", 18.0, 6.0)],
            [reading("は", 8.0, 6.0)],
        ]
    );
    assert_eq!(
        readings(&sheets(text, true, 2)),
        [
            [reading("かい", 53.0, 26.0)],
            [reading("わ", 53.0, 28.0)],
            [reading("は", 53.0, 18.0)],
        ]
    );
}

#[test]
fn a_blank_sheet_between_two_readings_has_none() {
    assert_eq!(
        readings(&sheets("春《はる》\\n\\n夏《なつ》", false, 1)),
        [
            vec![reading("はる", 6.0, 6.0)],
            vec![],
            vec![reading("なつ", 6.0, 6.0)],
        ]
    );
}

#[test]
fn a_grid_of_one_sheet_drops_the_readings_past_it() {
    let yaml =
        sheets("春夏《はるなつ》秋《あき》", false, 1).replace("type: flow", "type: absolute");
    assert_eq!(readings(&yaml), [[reading("はるなつ", 12.0, 6.0)]]);
}
