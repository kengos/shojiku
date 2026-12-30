//! Every character is drawn or its loss is reported: long text in a flow
//! body (small sheets that stack on a page, hanging marks, the page
//! limit), and the one sheet a grid has everywhere else.

use super::{grid_rects, grid_template};
use crate::common::*;

/// The page count, the text drawn, and each diagnostic as
/// `(code, message)`.
type Outcome = (usize, String, Vec<(&'static str, String)>);

fn outcome(yaml: &str) -> Outcome {
    outcome_of(&run_full(yaml, json!({})))
}

fn outcome_of(out: &LayoutOutput) -> Outcome {
    let pages = &out.document.pages;
    let text: String = pages.iter().map(all_text).collect();
    let diags = out
        .diagnostics
        .iter()
        .map(|d| (d.code.as_str(), d.message.clone()))
        .collect();
    (pages.len(), text.replace('\n', ""), diags)
}

/// `outcome` of a flow grid of 20pt cells on a page 200pt high.
fn flow(grid: &str, extra: &str, text: &str) -> Outcome {
    outcome(&grid_template(
        100.0,
        200.0,
        &format!("        text: \"{text}\"\n        grid: {{ {grid}, cellSize: 20 }}\n{extra}"),
    ))
}

fn page_overflow() -> Vec<(&'static str, String)> {
    let message = "layout exceeded 500 pages; output truncated";
    vec![("page_overflow", message.to_string())]
}

#[test]
fn sheets_that_stack_go_on_to_the_end_of_the_text() {
    // Ten sheets of two characters to a page: 1,003 sheets.
    let text = "あ".repeat(2_006);
    let drawn = (101, text.clone(), vec![]);
    assert_eq!(flow("charsPerLine: 2, lines: 1", "", &text), drawn);
    let vertical = "        writingMode: vertical_rl\n";
    assert_eq!(flow("charsPerLine: 1, lines: 2", vertical, &text), drawn);
}

#[test]
fn sheets_that_stack_past_the_page_limit_are_reported() {
    let full = "あ".repeat(10_000);
    let grid = "charsPerLine: 2, lines: 1";
    assert_eq!(flow(grid, "", &full), (500, full.clone(), vec![]));
    assert_eq!(
        flow(grid, "", &format!("{full}い")),
        (500, full, page_overflow())
    );
}

#[test]
fn the_sheets_of_a_page_are_counted_by_the_height_they_take() {
    // One character to a sheet of 10pt, of which a page holds twenty.
    let grid = "charsPerLine: 1, lines: 1";
    let full = "あ".repeat(10_000);
    for shorter in [
        "        box: { h: 10 }\n",
        "        box: { maxHeight: 10 }\n",
        "        box: { margin: { bottom: -10 } }\n",
    ] {
        assert_eq!(
            flow(grid, shorter, &full),
            (500, full.clone(), vec![]),
            "{shorter}"
        );
        assert_eq!(
            flow(grid, shorter, &format!("{full}い")),
            (500, full.clone(), page_overflow()),
            "{shorter}"
        );
    }
    // With a margin a sheet takes 30pt: six to a page.
    let text = "あ".repeat(3_000);
    let margin = "        box: { margin: { bottom: 10 } }\n";
    assert_eq!(flow(grid, margin, &text), (500, text, vec![]));
    // Sheets that take no height are all on one page.
    let text = "あ".repeat(600);
    for none in [
        "        box: { margin: { bottom: -20 } }\n",
        "        box: { margin: { bottom: -30 } }\n",
    ] {
        assert_eq!(flow(grid, none, &text), (1, text.clone(), vec![]), "{none}");
    }
}

/// The characters every sheet of [`one_cell`] draws one of, all different.
fn letters() -> impl Iterator<Item = char> + Clone {
    ('ア'..).take(40).cycle()
}

/// A flow grid of one cell of `cell` pt to a sheet, on a page `page_h` high.
fn one_cell_template(page_h: f64, cell: &str, text: &str) -> String {
    grid_template(
        100.0,
        page_h,
        &format!(
            "        text: \"{text}\"\n        grid: {{ charsPerLine: 1, lines: 1, cellSize: {cell} }}\n"
        ),
    )
}

/// `outcome` of [`one_cell_template`].
fn one_cell(page_h: f64, cell: &str, text: &str) -> Outcome {
    outcome(&one_cell_template(page_h, cell, text))
}

/// How many sheets of [`one_cell_template`] the first page holds, read from
/// a layout.
fn sheets_on_a_page(page_h: f64, cell: &str) -> usize {
    let (doc, _) = run(
        &one_cell_template(page_h, cell, &"あ".repeat(40)),
        json!({}),
    );
    assert!(doc.pages.len() > 1, "{cell} on {page_h}");
    grid_rects(&doc.pages[0]).len()
}

#[test]
fn sheets_that_end_on_the_edge_of_the_page_are_all_filled() {
    // The sheets of a page end at its height, give or take a rounding.
    for (page_h, cell, full) in [
        (32.18, "10.73", 1_500),
        (128.01, "25.604", 2_500),
        (60.29, "12.06", 2_000),
        (60.29, "10.05", 3_000),
        (71.46, "10.21", 3_500),
        (128.01, "12.802", 5_000),
    ] {
        let text = "あ".repeat(full);
        let case = format!("{cell} on {page_h}");
        assert_eq!(
            one_cell(page_h, cell, &text),
            (500, text.clone(), vec![]),
            "{case}"
        );
        assert_eq!(
            one_cell(page_h, cell, &format!("{text}い")),
            (500, text, page_overflow()),
            "{case}"
        );
    }
}

#[test]
fn every_size_draws_the_text_whole() {
    // Sizes over the whole range, and those whose sheets end on the edge of
    // the page.
    let mut sizes: Vec<f64> = (0..=143).map(|i| 7.0 + 0.37 * f64::from(i)).collect();
    for n in 2..=8 {
        let edge = 100.01 / f64::from(n);
        sizes.extend([edge - 0.001, edge, edge + 0.001]);
    }
    sizes.extend([99.99, 100.0, 100.01, 100.02, 130.0]);
    for size in sizes {
        let cell = format!("{size:.3}");
        let sheets = 3 * sheets_on_a_page(100.0, &cell) + 1;
        for mark in ["", "。"] {
            let text: String = letters()
                .take(sheets)
                .map(|letter| format!("{letter}{mark}"))
                .collect();
            let (pages, drawn, mut diags) = one_cell(100.0, &cell, &text);
            diags.retain(|d| d.0 != "section_overflow");
            assert_eq!((pages, drawn, diags), (4, text, vec![]), "{cell}{mark}");
        }
    }
}

#[test]
fn every_size_draws_whole_pages_up_to_the_page_limit() {
    // The limit is above the number of sheets a page holds.
    for page_h in [32.18, 60.29, 128.01] {
        for n in 2..=6 {
            let cell = format!("{:.3}", (page_h + 0.01) / f64::from(n));
            let full: String = letters()
                .take(9 * sheets_on_a_page(page_h, &cell))
                .collect();
            let yaml = one_cell_template(page_h, &cell, &format!("{full}い"));
            let message = "layout exceeded 9 pages; output truncated";
            assert_eq!(
                outcome_of(&run_limited(&yaml, json!({}), "maxPages", 9)),
                (9, full, vec![("page_overflow", message.to_string())]),
                "{cell} on {page_h}"
            );
        }
    }
}

#[test]
fn a_grid_that_starts_low_on_a_page_goes_on_to_the_page_limit() {
    // 100pt of the first page are taken: 5 sheets there, 10 on each of the
    // other 499 pages.
    let yaml = grid_template(
        100.0,
        200.0,
        &format!(
            "        text: {}\n        grid: {{ charsPerLine: 2, lines: 1, cellSize: 20 }}\n",
            "あ".repeat(9_995)
        ),
    )
    .replace(
        "items:\n",
        "items:\n      - { type: rect, box: { w: 10, h: 100 } }\n",
    );
    assert_eq!(outcome(&yaml), (500, "あ".repeat(9_990), page_overflow()));
}

#[test]
fn sheets_of_no_height_are_all_drawn_in_a_region_of_no_height() {
    // The region ends above its start by the tolerance of a fit.
    let text = "あ".repeat(600);
    let yaml = grid_template(
        100.0,
        200.0,
        &format!(
            "        text: {text}\n        grid: {{ charsPerLine: 1, lines: 1, cellSize: 20 }}\n        box: {{ h: 0 }}\n"
        ),
    )
    .replace(
        "type: flow\n",
        "type: flow\n    box: { x: 0, y: 0, w: 100, h: -0.01 }\n",
    );
    assert_eq!(outcome(&yaml), (1, text, vec![]));
}

fn missing_glyph(chars: &str) -> (&'static str, String) {
    let message = format!(
        "font `biz-ud-gothic` has no glyph for these characters, which render as blank \
         boxes: {chars}"
    );
    ("missing_glyph", message)
}

#[test]
fn a_missing_glyph_is_reported_once_for_all_sheets() {
    // U+13000 and the characters after it are in no font of the tests.
    let grid = "charsPerLine: 1, lines: 1";
    let text = "\u{13000}あ\u{13000}";
    assert_eq!(
        flow(grid, "", text),
        (1, text.to_string(), vec![missing_glyph("\u{13000}")])
    );
    // The report names 32 characters.
    let named: String = ('\u{13000}'..).take(32).collect();
    let text = format!("{named}\u{13020}\u{13021}あ");
    assert_eq!(
        flow(grid, "", &text),
        (4, text, vec![missing_glyph(&format!("{named} …"))])
    );
}

#[test]
fn a_character_that_is_not_drawn_has_no_missing_glyph() {
    assert_eq!(
        one_sheet("あ\\n\\n\u{13000}"),
        (1, "あ".to_string(), dropped(1))
    );
    // The first sheet past page 500.
    let full = "あ".repeat(5_000);
    assert_eq!(
        flow("charsPerLine: 1, lines: 1", "", &format!("{full}\u{13000}")),
        (500, full, page_overflow())
    );
}

#[test]
fn a_reading_that_the_page_limit_cuts_keeps_its_own_share() {
    // Two cells to a page; the last page holds two of the five characters
    // of the base.
    let before = "あい".repeat(499);
    let yaml = grid_template(
        100.0,
        30.0,
        &format!(
            "        text: {before}一二三四五《0123456789》\n        markup: aozora\n        grid: {{ charsPerLine: 2, lines: 1, cellSize: 20 }}\n"
        ),
    );
    assert_eq!(
        outcome(&yaml),
        (500, format!("{before}一二0123"), page_overflow())
    );
}

#[test]
fn a_sheet_taller_than_the_page_is_one_page() {
    let text = "あ".repeat(500 * 11);
    let (pages, drawn, diags) = flow("charsPerLine: 1, lines: 11", "", &text);
    let message = "item is taller than the flow region and will overflow the page";
    let taller = vec![("section_overflow", message.to_string())];
    assert_eq!((pages, drawn, diags), (500, text, taller));
}

#[test]
fn hanging_marks_take_no_place_from_the_text() {
    // One cell to a sheet, ten sheets to a page.
    let grid = "charsPerLine: 1, lines: 1";
    let text = "あ。".repeat(1_010);
    assert_eq!(flow(grid, "", &text), (101, text, vec![]));
    let full = "あ。".repeat(5_000);
    assert_eq!(flow(grid, "", &full), (500, full.clone(), vec![]));
    assert_eq!(
        flow(grid, "", &format!("{full}い。")),
        (500, full, page_overflow())
    );
}

#[test]
fn a_character_far_below_the_page_limit_is_reported() {
    // The text is short; the blank lines pass the limit.
    let text = format!("あ{}い", "\\n".repeat(6_000));
    assert_eq!(
        flow("charsPerLine: 1, lines: 1", "", &text),
        (500, "あ".to_string(), page_overflow())
    );
}

/// `outcome` of a 2x2 grid with `text` in each place that holds one sheet.
fn one_sheet(text: &str) -> Outcome {
    let grid = |indent: usize| {
        let pad = " ".repeat(indent);
        format!(
            "{pad}- type: char_grid\n{pad}  text: \"{text}\"\n{pad}  \
             grid: {{ charsPerLine: 2, lines: 2, cellSize: 20 }}\n{pad}  \
             markup: aozora\n{pad}  \
             style: {{ fontFamily: biz-ud-gothic, fontSize: 10 }}\n"
        )
    };
    let page = "page: { size: { w: 200, h: 200 }, margin: 0 }\nsections:\n";
    let empty_body = "  body:\n    type: flow\n    items: []\n";
    let container =
        "  body:\n    type: flow\n    items:\n      - type: container\n        items:\n";
    let places = [
        format!("{page}  header:\n    items:\n{}{empty_body}", grid(6)),
        format!("{page}  body:\n    type: absolute\n    items:\n{}", grid(6)),
        format!("{page}{container}{}", grid(10)),
    ];
    let outcomes = places.map(|yaml| outcome(&yaml));
    assert_eq!(outcomes[0], outcomes[1]);
    assert_eq!(outcomes[1], outcomes[2]);
    let [first, ..] = outcomes;
    first
}

fn dropped(count: usize) -> Vec<(&'static str, String)> {
    let message = format!(
        "char_grid content exceeds the single sheet (4 cells) available outside a flow \
         body; {count} characters dropped"
    );
    vec![("char_grid_overflow", message)]
}

#[test]
fn a_mark_that_hangs_on_the_only_sheet_is_not_dropped() {
    let drawn = |text: &str| (1, text.to_string(), vec![]);
    assert_eq!(one_sheet("あいうえ。"), drawn("あいうえ。"));
    assert_eq!(one_sheet("あい。うえ"), drawn("あい。うえ"));
    assert_eq!(one_sheet("あい。うえ。"), drawn("あい。うえ。"));
}

#[test]
fn what_the_only_sheet_cannot_hold_is_counted() {
    let cut = |text: &str, count| (1, text.to_string(), dropped(count));
    assert_eq!(one_sheet("あい。うえ。お"), cut("あい。うえ。", 1));
    assert_eq!(one_sheet("あ\\n\\nい。"), cut("あ", 2));
    assert_eq!(one_sheet("あいうえおかきくけこ"), cut("あいうえ", 6));
}

#[test]
fn the_report_names_the_cells_of_the_sheet() {
    // Three lines of five cells.
    let yaml = grid_template(
        200.0,
        200.0,
        &format!(
            "        text: {}\n        grid: {{ charsPerLine: 5, lines: 3, cellSize: 20 }}\n",
            "あ".repeat(17)
        ),
    )
    .replace("type: flow", "type: absolute");
    let message = "char_grid content exceeds the single sheet (15 cells) available outside \
                   a flow body; 2 characters dropped";
    assert_eq!(
        outcome(&yaml),
        (
            1,
            "あ".repeat(15),
            vec![("char_grid_overflow", message.to_string())]
        )
    );
}

#[test]
fn a_reading_goes_with_the_part_of_its_base_that_is_drawn() {
    // One of the two base characters is on the sheet, whether the grid is
    // full or a line ends early.
    assert_eq!(one_sheet("あいう春夏《はるなつ》").1, "あいう春はる");
    assert_eq!(one_sheet("あ\\nう春夏《はるなつ》").1, "あう春はる");
}

#[test]
fn a_repeat_cell_holds_the_mark_that_hangs() {
    let yaml = "page: { size: { w: 200, h: 200 }, margin: 0 }\nsections:\n  body:\n    \
                type: flow\n    items:\n      - type: repeat\n        data: { key: rows }\n        \
                grid: { columns: 2, rows: 1 }\n        cell:\n          items:\n            \
                - type: char_grid\n              data: { key: text }\n              \
                grid: { charsPerLine: 2, lines: 1, cellSize: 20 }\n";
    let (doc, diags) = run(
        yaml,
        json!({"rows": [{"text": "あい。"}, {"text": "うえ。"}]}),
    );
    assert!(diags.is_empty(), "{diags:?}");
    assert_eq!(all_text(&doc.pages[0]).replace('\n', ""), "あい。うえ。");
    assert_eq!(grid_rects(&doc.pages[0]).len(), 4);
}
