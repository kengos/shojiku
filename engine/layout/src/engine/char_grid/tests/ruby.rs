//! Unit tests for the base runs: how a reading is divided over the lines
//! its base run wraps to, and the line order that lets a sheet take its
//! part of the cells and the runs as one slice.

use super::super::cells::assign_cells;
use super::super::ruby::{BaseRun, base_runs};
use super::{run, span};
use shojiku_core::{KinsokuMode, RubySegment};

/// A segment with a reading.
fn read(segment: RubySegment, reading: &str) -> RubySegment {
    RubySegment {
        ruby: Some(reading.to_string()),
        ..segment
    }
}

/// The runs of `segments` in a grid of 3 cells by 4 lines.
fn runs(segments: &[RubySegment]) -> Vec<BaseRun> {
    let (cells, _) = assign_cells(segments, 3, 4, KinsokuMode::School, 400, None);
    base_runs(&cells, segments)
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
fn cells_are_assigned_in_line_order_and_segment_order() {
    // Every rule that moves the cursor: wrapping, a hanging mark, an
    // opening bracket, blocks that do not fit on the rest of a sheet, line
    // breaks and sheet breaks.
    let kinds = [
        run("あいうえ、", false),
        run("お「か」\n\nき", false),
        span("会話文", 2),
        run("く", true),
        span("大", 3),
        run("", true),
    ];
    let segments: Vec<RubySegment> = (0..60)
        .map(|i| kinds[(i * i + i / 7) % kinds.len()].clone())
        .collect();
    for kinsoku in [KinsokuMode::School, KinsokuMode::None] {
        let (cells, _) = assign_cells(&segments, 3, 4, kinsoku, 4000, None);
        assert!(cells.is_sorted_by_key(|cell| cell.line));
        assert!(cells.is_sorted_by_key(|cell| cell.seg));
    }
}
