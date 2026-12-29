//! The wrapping harness: inputs that run each checked branch pass its
//! assertions, and each assertion helper panics on lines that break the
//! property it checks.

use super::super::input::test_chain;
use super::width::{drawn_length, slack, unit_starts};
use super::*;
use crate::wrap::RichPiece;
use shojiku_core::TextSpacingTrim;

fn line(span: usize, text: &str) -> WrappedLine {
    WrappedLine {
        pieces: vec![RichPiece {
            span,
            text: text.to_string(),
        }],
        hung: false,
    }
}

fn span<'a>(faces: &'a [&'a FontFace], text: &'a str) -> RichSpan<'a> {
    RichSpan {
        text,
        faces,
        size: 10.0,
        letter_spacing: 0.0,
        orient: None,
        combine: None,
        trim: TextSpacingTrim::SpaceAll,
    }
}

#[test]
fn a_word_wider_than_the_box_overflows_only_in_its_last_unit() {
    let paths = wrap(test_chain(), "w=3 lb=anywhere\nsupercalifragilistic word");
    assert!(paths.width_checked && paths.over_wide, "{paths:?}");
    let paths = wrap(test_chain(), "w=1000 lb=anywhere\nhello world");
    assert!(paths.width_checked && !paths.over_wide, "{paths:?}");
    // A zero-width box puts every unit on its own line.
    let paths = wrap(test_chain(), "w=0 lb=anywhere\nกำลังไปเที่ยว");
    assert!(paths.over_wide, "{paths:?}");
}

#[test]
fn kinsoku_and_hanging_move_a_character_at_some_width() {
    let text = "あいうえおかきくけこ、さしすせそ。たちつてと";
    let moved = |settings: &str| {
        (10..200).any(|w| wrap(test_chain(), &format!("w={w} {settings}\n{text}")).rule_moved)
    };
    assert!(moved("lb=strict"), "kinsoku never moved a character");
    assert!(
        moved("lb=anywhere hang=allow-end"),
        "hanging never moved a character"
    );
}

#[test]
fn a_line_ending_in_a_full_stop_is_hung_under_force_end_without_moving_a_character() {
    let paths = wrap(
        test_chain(),
        "w=60 size=10 lb=anywhere hang=force-end\nあいうえお。かきくけこ",
    );
    assert!(paths.hung && !paths.rule_moved, "{paths:?}");
}

#[test]
fn combined_cells_and_negative_letter_spacing_skip_the_width_rule_but_vertical_text_does_not() {
    let checked = |input: &str| wrap(test_chain(), input).width_checked;
    assert!(!checked(
        "w=40 lb=anywhere orient=mixed combine=digits2\n令和12年\n一月"
    ));
    assert!(!checked(
        "w=40 lb=anywhere size=10,20 ls=-1\nab cd\u{1e}ef gh"
    ));
    assert!(!checked("w=40 lb=normal\nab cd"));
    assert!(checked("w=40 lb=anywhere orient=mixed\n令和12年\n一月"));
    assert!(checked("w=40 lb=anywhere size=10,20\nab cd\u{1e}ef gh"));
    assert!(checked("w=40 lb=anywhere hang=allow-end\n国国国国、国"));
}

#[test]
fn a_paragraph_kept_whole_passes_by_its_drawn_length() {
    let paths = wrap(
        test_chain(),
        "w=45 size=10 lb=anywhere trim=trim-start\n（見出し）",
    );
    assert!(paths.kept_whole && !paths.kept_whole_hung && !paths.over_wide);
    // The trimmed brackets and the three characters are 40pt long, and the
    // full stop hangs past the box.
    for orient in ["", "orient=mixed"] {
        let paths = wrap(
            test_chain(),
            &format!(
                "w=40 size=10 lb=anywhere trim=trim-start hang=force-end {orient}\n（見出し）。"
            ),
        );
        assert!(paths.kept_whole_hung && !paths.over_wide, "{orient}");
    }
}

#[test]
fn the_drawn_length_of_a_line_leaves_out_its_hung_character_alone() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    let first = RichSpan {
        trim: TextSpacingTrim::TrimStart,
        ..span(&faces, "（国")
    };
    let spans = [
        first,
        RichSpan {
            trim: TextSpacingTrim::TrimStart,
            ..span(&faces, "（国）。")
        },
    ];
    let mut line = WrappedLine {
        pieces: vec![
            RichPiece {
                span: 0,
                text: "（国".to_string(),
            },
            RichPiece {
                span: 1,
                text: "（国）。".to_string(),
            },
        ],
        hung: false,
    };
    assert_eq!(drawn_length(&spans, &line), 50.0);
    line.hung = true;
    assert_eq!(drawn_length(&spans, &line), 40.0);
}

#[test]
#[should_panic(expected = "overflows before its last unbreakable unit")]
fn a_hung_line_whose_text_is_longer_than_the_box_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    let mut hung = line(0, "国国国。");
    hung.hung = true;
    assert_width(
        &[span(&faces, "国国国。")],
        &[hung],
        19.0,
        &mut WrapPaths::default(),
    );
}

#[test]
fn a_thai_mark_or_the_character_after_a_leading_vowel_starts_no_unit() {
    assert!(unit_starts('a', 'b'));
    assert!(!unit_starts('ก', '\u{0E31}'));
    assert!(!unit_starts('\u{0E40}', 'ก'));
    assert!(unit_starts('\u{0E40}', '\u{0E40}'));
}

#[test]
fn a_space_or_tab_starts_no_unit() {
    assert!(!unit_starts('a', ' '));
    assert!(!unit_starts('a', '\t'));
    assert!(unit_starts(' ', 'a'));
}

#[test]
fn a_thai_mark_after_a_space_passes_the_width_rule() {
    // The wrapper appends the space to the line that ends in ง, and the
    // marks ูุ้ cannot start a line, so the line is `ง ูุ้` and is wider
    // than the zero-width box. The harness allows no unit start before the
    // space or before a mark, so the only unit starts at ง and the check
    // compares an empty prefix with the box.
    let paths = wrap(test_chain(), "w=0 lb=anywhere\nวข้อง ูุ้ว");
    assert!(paths.over_wide && !paths.over_wide_after_prefix);
}

#[test]
fn spaces_and_a_thai_mark_push_a_line_past_the_box_after_a_fitting_prefix() {
    // At 10pt, ก is 6pt wide, a space 2.6pt and ู 0pt: `กก` (12pt) fits the
    // 13pt box and `กก ` (14.6pt) does not. The Thai segmenter finds no
    // break inside `ูกกกกกกกก`, so the word is one token wider than the box,
    // and the wrapper breaks it character by character. The wrapper never
    // breaks before ู, so it appends ู to `กก `, and the line becomes `กก ู`.
    // Its last unit starts at the second ก, and the first ก fits the box.
    let paths = wrap(test_chain(), "w=13 lb=anywhere\nกก ูกกกกกกกก");
    assert!(paths.over_wide_after_prefix);
}

#[test]
fn a_line_past_the_box_by_less_than_the_overflow_slack_fits_it() {
    // `国国` is 20pt wide at 10pt, 0.005pt past the box, and the mark or
    // the zero-width space after it is a unit of its own. The four letters
    // of the last input are about 0.002pt wide together.
    for input in [
        "w=19.995 size=10 lb=anywhere\n国国\u{0301}",
        "w=19.995 size=10 lb=anywhere\n国国\u{200B}",
        "w=0 size=0.001 lb=anywhere\naaaa",
    ] {
        let paths = wrap(test_chain(), input);
        assert!(paths.width_checked && !paths.over_wide, "{input}");
        assert!(!paths.kept_whole, "{input}: fits by the estimate");
    }
}

#[test]
#[should_panic(expected = "overflows before its last unbreakable unit")]
fn a_line_past_the_box_by_more_than_the_overflow_slack_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    let text = "国国\u{0301}";
    assert_width(
        &[span(&faces, text)],
        &[line(0, text)],
        19.98,
        &mut WrapPaths::default(),
    );
}

#[test]
fn the_rounding_part_of_the_slack_grows_with_the_width() {
    assert!((slack(0.0) - 0.010_000_001).abs() < 1e-12);
    assert!((slack(1e6) - 0.011).abs() < 1e-12);
}

#[test]
#[should_panic(expected = "lost, gained or reordered")]
fn a_dropped_character_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    assert_conserved(&[span(&faces, "abc")], &[line(0, "ab")]);
}

#[test]
#[should_panic(expected = "lower span index")]
fn a_piece_from_an_earlier_span_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    assert_conserved(
        &[span(&faces, "a"), span(&faces, "b")],
        &[line(1, "b"), line(0, "a")],
    );
}

#[test]
#[should_panic(expected = "more lines than characters")]
fn more_lines_than_characters_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    assert_conserved(
        &[span(&faces, "a")],
        &[line(0, "a"), line(0, ""), line(0, "")],
    );
}

#[test]
#[should_panic(expected = "hung with hanging off")]
fn a_hung_line_with_hanging_off_panics() {
    let mut hung = line(0, "あ。");
    hung.hung = true;
    assert_hung(&[hung], HangingPunctuation::None);
}

#[test]
#[should_panic(expected = "does not end in a comma")]
fn a_hung_line_without_its_punctuation_panics() {
    let mut hung = line(0, "あい");
    hung.hung = true;
    assert_hung(&[hung], HangingPunctuation::AllowEnd);
}

#[test]
#[should_panic(expected = "overflows before its last unbreakable unit")]
fn a_line_overflowing_before_its_last_unit_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    assert_width(
        &[span(&faces, "aaaa")],
        &[line(0, "aaaa")],
        5.0,
        &mut WrapPaths::default(),
    );
}

#[test]
fn a_line_made_of_two_adjacent_lines_passes_with_its_hung_character() {
    let free = [line(0, "あい"), line(0, "うえ"), line(0, "。お")];
    assert_moved_one_line(&free, &[line(0, "あ"), line(0, "いうえ"), line(0, "。お")]);
    let mut hung = line(0, "いうえ。");
    hung.hung = true;
    assert_moved_one_line(&free, &[line(0, "あ"), hung, line(0, "お")]);
}

#[test]
#[should_panic(expected = "from more than two lines")]
fn a_line_made_of_three_lines_panics() {
    let free = [line(0, "あい"), line(0, "うえ"), line(0, "。お")];
    assert_moved_one_line(&free, &[line(0, "あ"), line(0, "いうえ。"), line(0, "お")]);
}

#[test]
#[should_panic(expected = "broke at the max-content length")]
fn a_paragraph_broken_at_its_max_content_length_panics() {
    let faces: Vec<&FontFace> = test_chain().iter().collect();
    assert_unbroken(&[span(&faces, "ab")], &[line(0, "a"), line(0, "b")]);
}

#[test]
fn only_negative_letter_spacing_skips_the_max_content_check() {
    let checked = |settings: &str| wrap(test_chain(), &format!("{settings}\nab cd ")).fit_checked;
    assert!(checked("w=40"));
    assert!(checked("w=40 ls=1"));
    assert!(!checked("w=40 ls=-1"));
}
