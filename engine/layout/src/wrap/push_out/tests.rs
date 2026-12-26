//! Which place a prohibited break moves back to, and what a line with no
//! allowed break inside it does, over whole wrapped texts.

use crate::font::FontFace;
use crate::font::test_support::ja_store;
use crate::wrap::wrap_text;
use shojiku_core::LineBreak::{self, Anywhere, Loose, Normal, Strict};

/// The fixed-pitch face: every full-width glyph is 1em and a space is half
/// of it, so at 10pt a `n × 10pt` box holds `n` full-width characters.
fn face() -> &'static FontFace {
    ja_store().get("biz-ud-gothic").expect("biz-ud-gothic face")
}

fn wrap(text: &str, width: f64, mode: LineBreak) -> Vec<String> {
    wrap_text(face(), text, 10.0, width, mode, 0.0)
}

#[test]
fn a_leader_run_moves_the_first_break_and_keeps_the_rest_at_the_box_width() {
    assert_eq!(
        wrap("目次・・・・・・・・・・・・１", 50.0, Normal),
        vec!["目", "次・・・・・・・・", "・・・・１"]
    );
    // The first break is allowed as it is; no line after it has another.
    assert_eq!(
        wrap("ええええええ……………………", 50.0, Normal),
        vec!["えええええ", "え…………", "…………"]
    );
}

#[test]
fn a_run_with_no_allowed_break_keeps_the_box_width_in_every_mode() {
    for mode in [Normal, Strict, Loose] {
        for c in ["「", "」", "、", "・", "…"] {
            let lines = wrap(&c.repeat(12), 50.0, mode);
            assert_eq!(
                lines,
                vec![c.repeat(5), c.repeat(5), c.repeat(2)],
                "{mode:?}"
            );
        }
    }
}

#[test]
fn a_run_moves_to_the_character_it_belongs_to() {
    // The openers leave the character before them behind; the commas take
    // it with them.
    assert_eq!(
        wrap("あい「「「「「「う", 30.0, Normal),
        vec!["あい", "「「「「", "「「う"]
    );
    assert_eq!(
        wrap("あい、、、、、、う", 30.0, Normal),
        vec!["あ", "い、、、、", "、、う"]
    );
}

#[test]
fn a_one_character_box_keeps_every_break() {
    assert_eq!(
        wrap("あ「「、い", 10.0, Normal),
        vec!["あ", "「", "「", "、", "い"]
    );
}

#[test]
fn a_space_inside_the_moved_part_is_kept() {
    assert_eq!(wrap("ああ「 「い", 45.0, Normal), vec!["ああ", "「 「い"]);
}

#[test]
fn a_break_never_moves_to_just_before_a_space() {
    assert_eq!(wrap("ああ　、、、", 40.0, Normal), vec!["あ", "あ　、、、"]);
}

#[test]
fn a_line_that_starts_with_spaces_keeps_one_of_them() {
    assert_eq!(wrap("　　「あ", 30.0, Normal), vec!["　", "「あ"]);
}

#[test]
fn an_opener_moves_down_to_an_empty_next_line() {
    // The space alone on the last line is dropped by the wrap itself.
    assert_eq!(wrap("いうあ「　", 20.0, Anywhere), vec!["いう", "あ「", ""]);
    assert_eq!(wrap("いうあ「　", 20.0, Normal), vec!["いう", "あ", "「"]);
}

#[test]
fn a_line_holds_no_more_than_its_own_and_the_previous_line() {
    let text = ["目次", &"・".repeat(200), "あ", &"「".repeat(200), "い、う"].concat();
    let free = wrap(&text, 50.0, Anywhere);
    let lines = wrap(&text, 50.0, Normal);
    assert_eq!(lines.concat(), text);
    assert_eq!(lines.len(), free.len());
    let count = |s: &String| s.chars().count();
    for i in 1..lines.len() {
        assert!(
            count(&lines[i]) <= count(&free[i - 1]) + count(&free[i]),
            "line {i} is {:?}",
            lines[i]
        );
    }
}
