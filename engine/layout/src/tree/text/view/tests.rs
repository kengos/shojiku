//! Tests for the run views built from a text block: `line_runs` (horizontal),
//! `column_runs` (vertical), and the rectangles `run_box` and `band` derive
//! from a run.

use super::*;
use crate::boxes::BoxRect;
use crate::tree::TextRun;
use shojiku_core::{TextCombine, TextOrientation};

fn block(vertical: Option<TextOrientation>) -> TextBlock {
    TextBlock {
        font_id: "f".to_string(),
        fallback_ids: vec!["fb".to_string()],
        font_size: 20.0,
        line_height: 28.0,
        letter_spacing: 0.5,
        color: (0.0, 0.5, 1.0),
        synthetic_bold: true,
        synthetic_italic: false,
        decorations: vec![DecorationSpec {
            offset: 18.0,
            thickness: 1.0,
        }],
        opacity: 1.0,
        baseline: None,
        link: Some("https://example.com/a".to_string()),
        text_spacing_trim: TextSpacingTrim::SpaceAll,
        vertical,
        text_combine: Some(TextCombine::Digits(2)),
        lines: vec![],
    }
}

fn rich_run(text: &str, span: usize, x: f64, width: f64, combine: Option<TextCombine>) -> TextRun {
    TextRun {
        text: text.to_string(),
        span,
        x,
        width,
        font_id: "g".to_string(),
        fallback_ids: vec!["gb".to_string()],
        font_size: 12.0,
        letter_spacing: 0.25,
        color: (1.0, 0.0, 0.0),
        synthetic_bold: false,
        synthetic_italic: true,
        decorations: vec![DecorationSpec {
            offset: 4.0,
            thickness: 2.0,
        }],
        link: Some("https://example.com/b".to_string()),
        combine,
    }
}

fn line(runs: Vec<TextRun>) -> TextLine {
    TextLine {
        text: "plain".to_string(),
        x: 3.0,
        y: 7.0,
        width: 50.0,
        runs,
    }
}

/// Every field of a plain run built from `block()` and `line(vec![])`.
fn assert_plain_run(run: &RunView, y: f64, combine: Option<TextCombine>) {
    assert_eq!(run.text, "plain");
    assert_eq!(run.span, None);
    assert_eq!(run.x, 3.0);
    assert_eq!(run.y, y);
    assert_eq!(run.width, 50.0);
    assert_eq!(run.font_id, "f");
    assert_eq!(run.fallback_ids, ["fb".to_string()]);
    assert_eq!(run.font_size, 20.0);
    assert_eq!(run.letter_spacing, 0.5);
    assert_eq!(run.trim, TextSpacingTrim::SpaceAll);
    assert!(run.line_start);
    assert_eq!(run.color, (0.0, 0.5, 1.0));
    assert!(run.synthetic_bold);
    assert!(!run.synthetic_italic);
    assert_eq!(run.decorations.len(), 1);
    assert_eq!(run.decorations[0].offset, 18.0);
    assert_eq!(run.decorations[0].thickness, 1.0);
    assert_eq!(run.link, Some("https://example.com/a"));
    assert_eq!(run.combine, combine);
}

/// Every field of the rich run `rich_run(text, span, ..)` at `x`, `y`, `width`.
#[allow(clippy::too_many_arguments)]
fn assert_rich_run(
    run: &RunView,
    text: &str,
    span: usize,
    x: f64,
    y: f64,
    width: f64,
    line_start: bool,
    combine: Option<TextCombine>,
) {
    assert_eq!(run.text, text);
    assert_eq!(run.span, Some(span));
    assert_eq!(run.x, x);
    assert_eq!(run.y, y);
    assert_eq!(run.width, width);
    assert_eq!(run.font_id, "g");
    assert_eq!(run.fallback_ids, ["gb".to_string()]);
    assert_eq!(run.font_size, 12.0);
    assert_eq!(run.letter_spacing, 0.25);
    assert_eq!(run.trim, TextSpacingTrim::SpaceAll);
    assert_eq!(run.line_start, line_start);
    assert_eq!(run.color, (1.0, 0.0, 0.0));
    assert!(!run.synthetic_bold);
    assert!(run.synthetic_italic);
    assert_eq!(run.decorations.len(), 1);
    assert_eq!(run.decorations[0].offset, 4.0);
    assert_eq!(run.decorations[0].thickness, 2.0);
    assert_eq!(run.link, Some("https://example.com/b"));
    assert_eq!(run.combine, combine);
}

#[test]
fn line_runs_carry_the_line_top_as_y_and_no_combine() {
    let b = block(None);
    let plain = line(vec![]);
    let runs = b.line_runs(&plain);
    assert_eq!(runs.len(), 1);
    assert_plain_run(&runs[0], 7.0, None);
    assert_eq!(runs[0].options().combine, None);

    let rich = line(vec![
        rich_run("a", 1, 10.0, 40.0, Some(TextCombine::All)),
        rich_run("b", 2, 60.0, 30.0, None),
    ]);
    let runs = b.line_runs(&rich);
    assert_eq!(runs.len(), 2);
    assert_rich_run(&runs[0], "a", 1, 10.0, 7.0, 40.0, true, None);
    assert_rich_run(&runs[1], "b", 2, 60.0, 7.0, 30.0, false, None);
}

#[test]
fn column_runs_of_a_plain_line_is_one_run_from_the_block_fields() {
    let b = block(Some(TextOrientation::Upright));
    let plain = line(vec![]);
    let runs = b.column_runs(&plain);
    assert_eq!(runs.len(), 1);
    assert_plain_run(&runs[0], 7.0, Some(TextCombine::Digits(2)));
    assert_eq!(runs[0].options().combine, Some(TextCombine::Digits(2)));
}

#[test]
fn column_runs_of_a_rich_line_offset_each_run_down_the_column() {
    let b = block(Some(TextOrientation::Upright));
    let rich = line(vec![
        rich_run("a", 1, 10.0, 40.0, Some(TextCombine::All)),
        rich_run("b", 2, 60.0, 30.0, None),
    ]);
    let runs = b.column_runs(&rich);
    assert_eq!(runs.len(), 2);
    assert_rich_run(
        &runs[0],
        "a",
        1,
        3.0,
        17.0,
        40.0,
        true,
        Some(TextCombine::All),
    );
    assert_rich_run(&runs[1], "b", 2, 3.0, 67.0, 30.0, false, None);
}

#[test]
fn run_box_of_a_horizontal_run_is_as_wide_as_the_run_and_one_line_tall() {
    let b = block(None);
    let rich = line(vec![rich_run("a", 1, 10.0, 40.0, None)]);
    let runs = b.line_runs(&rich);
    assert_eq!(
        b.run_box(&runs[0]),
        BoxRect {
            x: 10.0,
            y: 7.0,
            w: 40.0,
            h: 28.0
        }
    );
}

#[test]
fn run_box_of_a_vertical_run_is_one_line_wide_and_as_tall_as_the_run() {
    let b = block(Some(TextOrientation::Upright));
    let rich = line(vec![rich_run("a", 1, 10.0, 40.0, None)]);
    let runs = b.column_runs(&rich);
    assert_eq!(
        b.run_box(&runs[0]),
        BoxRect {
            x: 3.0,
            y: 17.0,
            w: 28.0,
            h: 40.0
        }
    );
}

#[test]
fn band_of_a_horizontal_run_is_offset_down_from_the_run_top() {
    let b = block(None);
    let rich = line(vec![rich_run("a", 1, 10.0, 40.0, None)]);
    let runs = b.line_runs(&rich);
    let d = DecorationSpec {
        offset: 18.0,
        thickness: 1.5,
    };
    assert_eq!(
        b.band(&runs[0], &d),
        BoxRect {
            x: 10.0,
            y: 25.0,
            w: 40.0,
            h: 1.5
        }
    );
}

#[test]
fn band_of_a_vertical_run_is_offset_right_from_the_column_left() {
    let b = block(Some(TextOrientation::Upright));
    let rich = line(vec![rich_run("a", 1, 10.0, 40.0, None)]);
    let runs = b.column_runs(&rich);
    let d = DecorationSpec {
        offset: 18.0,
        thickness: 1.5,
    };
    assert_eq!(
        b.band(&runs[0], &d),
        BoxRect {
            x: 21.0,
            y: 17.0,
            w: 1.5,
            h: 40.0
        }
    );
}
