//! Unit tests for the cut of a content into sheets: every cell is on its
//! sheet, a sheet takes no more than its own cells, and what is left is
//! counted.

use super::super::tests::{all_cells, every_rule, plain, run, span};
use super::*;
use shojiku_core::KinsokuMode;

fn sheets(segments: &[RubySegment], cpl: usize, lines: usize, kinsoku: KinsokuMode) -> Sheets<'_> {
    let fill = Fill {
        cpl,
        lines,
        kinsoku,
        combine: None,
    };
    Sheets::new(segments, fill, TextAlign::Left)
}

fn text(sheet: &Sheet) -> String {
    sheet.cells.iter().map(CellChar::text).collect()
}

#[test]
fn the_sheets_joined_are_the_cells_of_the_content() {
    let segments = every_rule();
    for kinsoku in [KinsokuMode::School, KinsokuMode::None] {
        for lines in 1..=5 {
            let mut all = sheets(&segments, 3, lines, kinsoku);
            let mut joined = Vec::new();
            // More sheets than the content takes, even of one line.
            for index in 0..1_000 {
                let sheet = all.next_sheet();
                assert_eq!(sheet.index, index);
                assert!(sheet.cells.iter().all(|cell| cell.line / lines == index));
                joined.extend(sheet.cells);
                if !all.has_more() {
                    break;
                }
            }
            assert_eq!(joined, all_cells(&segments, 3, lines, kinsoku, None));
            assert!(!all.has_more());
        }
    }
}

#[test]
fn combined_digits_keep_together_across_the_end_of_a_sheet() {
    for content in ["あ12い", "あい12", "あ12345い"] {
        let segments = plain(content);
        for cpl in 1..=3 {
            let fill = Fill {
                cpl,
                lines: 1,
                kinsoku: KinsokuMode::None,
                combine: Some(2),
            };
            let mut all = Sheets::new(&segments, fill, TextAlign::Left);
            let mut joined = all.next_sheet().cells;
            for _ in 0..content.len() {
                if all.has_more() {
                    joined.extend(all.next_sheet().cells);
                }
            }
            let whole = all_cells(&segments, cpl, 1, KinsokuMode::None, Some(2));
            assert_eq!(joined, whole, "{content} in {cpl}");
        }
    }
}

#[test]
fn cells_past_a_sheet_are_left_over() {
    // One line of two cells.
    let segments = plain("あいうえお");
    let mut all = sheets(&segments, 2, 1, KinsokuMode::None);
    assert_eq!(text(&all.next_sheet()), "あい");
    assert!(all.has_more());
    assert_eq!(all.left_over(), 3);
}

#[test]
fn a_hanging_mark_is_on_the_sheet_of_the_line_it_hangs_on() {
    let segments = plain("あい。うえ。お");
    let mut all = sheets(&segments, 2, 2, KinsokuMode::School);
    assert_eq!(text(&all.next_sheet()), "あい。うえ。");
    assert_eq!(all.left_over(), 1);
}

#[test]
fn a_block_past_a_sheet_is_left_over_as_one_cell() {
    let segments = [span("会話", 2)];
    let mut all = sheets(&segments, 3, 2, KinsokuMode::None);
    assert_eq!(text(&all.next_sheet()), "会");
    assert_eq!(all.left_over(), 1);
}

#[test]
fn an_empty_content_has_one_blank_sheet() {
    let mut all = sheets(&[], 2, 2, KinsokuMode::None);
    assert_eq!(text(&all.next_sheet()), "");
    assert!(!all.has_more());
}

#[test]
fn a_content_of_sheet_breaks_gives_a_sheet_at_a_time() {
    let segments: Vec<_> = (0..10_000).map(|_| run("あ", true)).collect();
    let mut all = sheets(&segments, 2, 2, KinsokuMode::None);
    for index in 0..64 {
        let sheet = all.next_sheet();
        assert_eq!(text(&sheet), "あ");
        assert_eq!(sheet.cells[0].line, index * 2);
    }
    assert_eq!(all.left_over(), 10_000 - 64);
}
