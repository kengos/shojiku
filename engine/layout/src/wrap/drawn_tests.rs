//! The paragraph that fits as drawn: text the per-character estimate
//! breaks stays one line when the length it is drawn at (ligatures,
//! kerning, `textSpacingTrim`, the vertical glyph forms) fits the line.

use super::*;
use crate::font::test_support::ja_store;
use crate::font::{RunOptions, run_width, vertical_extent};
use shojiku_core::HangingPunctuation::{AllowEnd, ForceEnd, None as NoHang};
use shojiku_core::TextCombine;
use shojiku_core::TextOrientation::{Mixed, Upright};
use shojiku_core::TextSpacingTrim::{Normal, SpaceAll, TrimStart};

/// The width `office` is drawn at in the default face at 10 pt: less than
/// its six advances, because `ffi` is one glyph.
const OFFICE: f64 = 32.3828125;

/// The default face, BIZ UDPGothic.
fn proportional() -> &'static FontFace {
    ja_store().face(None)
}

fn fixed() -> &'static FontFace {
    ja_store().get("biz-ud-gothic").expect("biz-ud-gothic face")
}

/// A horizontal 10 pt span in `faces`.
fn span<'a>(faces: &'a [&'a FontFace], text: &'a str) -> RichSpan<'a> {
    RichSpan {
        text,
        faces,
        size: 10.0,
        letter_spacing: 0.0,
        orient: None,
        combine: None,
        trim: SpaceAll,
    }
}

fn wrapped(spans: &[RichSpan], width: f64, hanging: HangingPunctuation) -> Vec<String> {
    wrap_spans_hung(spans, width, LineBreak::Normal, hanging)
        .iter()
        .map(WrappedLine::text)
        .collect()
}

/// The length the block builders measure the one line `spans` at.
fn drawn(spans: &[RichSpan]) -> f64 {
    let length = |(i, s): (usize, &RichSpan)| {
        let opts = RunOptions {
            letter_spacing: s.letter_spacing,
            trim: s.trim,
            line_start: i == 0,
            combine: s.combine,
        };
        match s.orient {
            None => run_width(s.faces, s.text, s.size, opts),
            Some(o) => vertical_extent(s.faces, s.text, s.size, o, opts),
        }
    };
    spans.iter().enumerate().map(length).sum()
}

#[test]
fn a_word_fits_the_width_it_is_drawn_at() {
    let faces = [proportional()];
    let office = [span(&faces, "office")];
    assert_eq!(wrapped(&office, OFFICE, NoHang), ["office"]);
    assert_eq!(wrapped(&office, 32.3, NoHang), ["offic", "e"]);
}

#[test]
fn plain_text_by_the_public_door_fits_the_same_way() {
    let lines = wrap_text(
        proportional(),
        "office",
        10.0,
        OFFICE,
        LineBreak::Normal,
        0.0,
    );
    assert_eq!(lines, ["office"]);
}

#[test]
fn every_kind_of_run_fits_the_length_it_is_drawn_at_and_not_a_shorter_one() {
    let (udp, ud) = ([proportional()], [fixed()]);
    let vertical = |text| RichSpan {
        orient: Some(Mixed),
        ..span(&udp, text)
    };
    let cases: Vec<(&str, Vec<RichSpan>)> = vec![
        ("ligature", vec![span(&udp, "office")]),
        ("rotated ligature", vec![vertical("office")]),
        ("vertical forms", vec![vertical("お名前（漢字）")]),
        (
            "upright",
            vec![RichSpan {
                orient: Some(Upright),
                ..span(&udp, "国国、国国")
            }],
        ),
        (
            "trimmed pair",
            vec![RichSpan {
                trim: Normal,
                ..span(&ud, "「見出し」（税込）")
            }],
        ),
        (
            "trimmed line head",
            vec![RichSpan {
                trim: TrimStart,
                ..span(&ud, "（見出し）")
            }],
        ),
        (
            "vertical trimmed line head",
            vec![RichSpan {
                trim: TrimStart,
                orient: Some(Mixed),
                ..span(&ud, "（見出し）")
            }],
        ),
        (
            "letter spacing",
            vec![RichSpan {
                letter_spacing: 1.0,
                ..vertical("お名前（漢字）")
            }],
        ),
        (
            "combined digits",
            vec![RichSpan {
                combine: Some(TextCombine::Digits(2)),
                ..vertical("（12）、月")
            }],
        ),
        (
            "a combined span between two others",
            vec![
                vertical("（国"),
                RichSpan {
                    combine: Some(TextCombine::All),
                    ..vertical("2026")
                },
                vertical("年）"),
            ],
        ),
        (
            "two sizes",
            vec![
                span(&udp, "office"),
                RichSpan {
                    size: 20.0,
                    ..span(&udp, "office")
                },
            ],
        ),
    ];
    for (name, spans) in cases {
        let text: String = spans.iter().map(|s| s.text).collect();
        let length = drawn(&spans);
        assert_eq!(wrapped(&spans, length, NoHang), [text], "{name}");
        assert!(wrapped(&spans, length - 0.02, NoHang).len() > 1, "{name}");
    }
}

#[test]
fn only_the_first_run_of_the_line_is_a_line_start() {
    // `trim_start` narrows a bracket at the head of the line, and not one
    // at the head of a later run: 5 + 30 + 10 + 10 pt.
    let faces = [fixed()];
    let trimmed = |text| RichSpan {
        trim: TrimStart,
        ..span(&faces, text)
    };
    let spans = [trimmed("（見出し"), trimmed("（国")];
    assert_eq!(wrapped(&spans, 55.0, NoHang), ["（見出し（国"]);
    assert_eq!(wrapped(&spans, 50.0, NoHang), ["（見出し", "（国"]);
}

#[test]
fn only_the_paragraph_that_fits_is_kept_whole() {
    let faces = [proportional()];
    let text = span(&faces, "ab\noffice office\noffice");
    assert_eq!(
        wrapped(&[text], OFFICE, NoHang),
        ["ab", "offic", "e offi", "ce", "office"]
    );
}

#[test]
fn spaces_around_the_paragraph_are_dropped_and_not_measured() {
    let faces = [proportional()];
    let text = span(&faces, " \toffice \u{3000}");
    assert_eq!(wrapped(&[text], OFFICE, NoHang), ["office"]);
}

#[test]
fn a_full_width_space_past_the_box_adds_no_empty_line() {
    let faces = [fixed()];
    let text = span(&faces, "国国\u{3000}");
    assert_eq!(wrapped(&[text], 20.0, NoHang), ["国国"]);
}

#[test]
fn a_space_that_opens_a_combined_cell_is_part_of_the_line() {
    // The cell is one unit, so its leading space is not a space around the
    // paragraph.
    let faces = [proportional()];
    let vertical = |text, combine| RichSpan {
        orient: Some(Mixed),
        combine,
        ..span(&faces, text)
    };
    let spans = [
        vertical(" 1", Some(TextCombine::All)),
        vertical("（国）", None),
    ];
    assert_eq!(wrapped(&spans, drawn(&spans), NoHang), [" 1（国）"]);
}

#[test]
fn a_full_stop_that_force_end_hangs_is_not_measured() {
    // `お名前（漢字）` is drawn 59.8046875 pt long, and the full stop after
    // it hangs past the edge under `force_end` alone.
    let faces = [proportional()];
    let plain = [RichSpan {
        orient: Some(Mixed),
        ..span(&faces, "お名前（漢字）。")
    }];
    let two_runs = ["お名前（漢", "字）。"].map(|text| RichSpan {
        orient: Some(Mixed),
        ..span(&faces, text)
    });
    for spans in [&plain[..], &two_runs[..]] {
        let lines = wrap_spans_hung(spans, 60.0, LineBreak::Normal, ForceEnd);
        assert_eq!(lines.len(), 1);
        assert!(lines[0].hung);
        assert_eq!(wrapped(spans, 59.7, ForceEnd).len(), 2);
        assert_eq!(wrapped(spans, 60.0, AllowEnd), ["お名前（漢", "字）。"]);
        assert_eq!(wrapped(spans, 60.0, NoHang), ["お名前（漢", "字）。"]);
    }
}

#[test]
fn a_closing_bracket_at_the_end_is_measured_under_force_end() {
    let faces = [proportional()];
    let spans = [RichSpan {
        orient: Some(Mixed),
        ..span(&faces, "お名前（漢字）")
    }];
    assert_eq!(wrapped(&spans, 55.0, ForceEnd).len(), 2);
}

#[test]
fn a_combined_cell_that_ends_in_a_full_stop_is_measured_whole() {
    let faces = [proportional()];
    let vertical = |text, combine| RichSpan {
        orient: Some(Mixed),
        combine,
        ..span(&faces, text)
    };
    let spans = [
        vertical("国", None),
        vertical("12。", Some(TextCombine::All)),
    ];
    assert_eq!(wrapped(&spans, 10.0, ForceEnd), ["国", "12。"]);
}

#[test]
fn widths_at_the_ends_of_the_range_wrap_as_the_estimate_does() {
    let faces = [proportional()];
    let office = [span(&faces, "office")];
    for width in [0.0, -5.0, f64::NEG_INFINITY] {
        assert_eq!(wrapped(&office, width, NoHang).len(), 6, "{width}");
    }
    for width in [f64::INFINITY, f64::NAN] {
        assert_eq!(wrapped(&office, width, NoHang), ["office"], "{width}");
    }
}

#[test]
fn the_estimate_alone_counts_the_broken_lines() {
    let faces = [proportional()];
    let count =
        |text, width| estimated_line_count(&[span(&faces, text)], width, LineBreak::Normal, NoHang);
    assert_eq!(count("office", OFFICE), 2);
    assert_eq!(count("office\nab", 40.0), 2);
}
