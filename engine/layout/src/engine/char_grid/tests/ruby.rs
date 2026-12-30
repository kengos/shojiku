//! Unit tests for the base runs: how a reading is divided over the lines
//! and the sheets its base run wraps to, and the order of the cells that
//! lets a sheet take them from the front.

use super::super::cells::Fill;
use super::super::ruby::BaseRun;
use super::super::sheets::Sheets;
use super::{all_cells, every_rule, run, span};
use shojiku_core::{KinsokuMode, RubySegment, TextAlign};

/// A segment with a reading.
fn read(segment: RubySegment, reading: &str) -> RubySegment {
    RubySegment {
        ruby: Some(reading.to_string()),
        ..segment
    }
}

/// The runs of `segments` in a grid of 3 cells by 4 lines, over its first
/// `sheets` sheets.
fn runs_on(sheets: usize, segments: &[RubySegment]) -> Vec<BaseRun> {
    let fill = Fill {
        cpl: 3,
        lines: 4,
        kinsoku: KinsokuMode::School,
        combine: None,
    };
    let mut all = Sheets::new(segments, fill, TextAlign::Left);
    (0..sheets).flat_map(|_| all.next_sheet().ruby).collect()
}

/// The runs of `segments`, which take at most two sheets.
fn runs(segments: &[RubySegment]) -> Vec<BaseRun> {
    runs_on(2, segments)
}

fn base(line: usize, first_pos: usize, cells: usize, scale: usize, reading: &str) -> BaseRun {
    BaseRun {
        line,
        first_pos,
        cells,
        scale,
        reading: reading.to_string(),
    }
}

#[test]
fn a_reading_is_divided_by_the_cells_on_each_line() {
    // 1 + 3 + 1 cells share ten characters as 2 + 6 + 2.
    let segments = [
        run("ああ", false),
        read(run("一二三四五", false), "0123456789"),
    ];
    assert_eq!(
        runs(&segments),
        [
            base(0, 2, 1, 1, "01"),
            base(1, 0, 3, 1, "234567"),
            base(2, 0, 1, 1, "89"),
        ]
    );
}

#[test]
fn a_line_that_gets_no_character_has_no_run() {
    // Two characters over four lines of three cells each.
    let segments = [read(run("一二三四五六七八九十百千", false), "ab")];
    assert_eq!(
        runs(&segments),
        [base(0, 0, 3, 1, "a"), base(2, 0, 3, 1, "b")]
    );
}

#[test]
fn only_segments_with_a_reading_and_a_cell_have_runs() {
    let segments = [
        read(run("一", false), "a"),
        run("二", false),
        read(run("\r", false), "none"),
        read(run("三", false), ""),
        read(span("四", 2), "b"),
        read(run("五", true), "c"),
    ];
    assert_eq!(
        runs(&segments),
        [
            base(0, 0, 1, 1, "a"),
            // The block starts a line of its own.
            base(1, 0, 1, 2, "b"),
            base(4, 0, 1, 1, "c"),
        ]
    );
}

#[test]
fn a_base_run_that_goes_on_leaves_the_rest_of_its_reading() {
    // The first sheet holds あ and eleven of the thirteen characters of the
    // first base; the second reading starts after them.
    let segments = [
        run("あ", false),
        read(run("一二三四五六七八九十百千万", false), "0123456789abc"),
        read(run("五", false), "Z"),
    ];
    let first = [
        base(0, 1, 2, 1, "01"),
        base(1, 0, 3, 1, "234"),
        base(2, 0, 3, 1, "567"),
        base(3, 0, 3, 1, "89a"),
    ];
    assert_eq!(runs_on(1, &segments), first);
    assert_eq!(
        runs_on(2, &segments)[4..],
        [base(4, 0, 2, 1, "bc"), base(4, 2, 1, 1, "Z")]
    );
}

#[test]
fn a_blank_sheet_inside_a_base_run_takes_no_part_of_its_reading() {
    let segments = [read(run("一\n\n\n\n\n\n\n\n二", false), "0123")];
    assert!(runs_on(2, &segments)[1..].is_empty());
    assert_eq!(
        runs_on(3, &segments),
        [base(0, 0, 1, 1, "01"), base(8, 0, 1, 1, "23")]
    );
}

#[test]
fn cells_are_assigned_in_line_order_and_segment_order() {
    let segments = every_rule();
    for kinsoku in [KinsokuMode::School, KinsokuMode::None] {
        let cells = all_cells(&segments, 3, 4, kinsoku, None);
        assert!(cells.is_sorted_by_key(|cell| cell.line));
        assert!(cells.is_sorted_by_key(|cell| cell.seg));
    }
}
