//! Unit tests for the clamp-unit split of a vertical column's text under
//! tate-chu-yoko (縦中横): which byte ranges the ellipsis clamp keeps or
//! drops as one unit; and the column-stack width and hung-exclusion
//! alignment length arithmetic.

use super::{align_extent, stack_width, trim_units};
use shojiku_core::TextCombine;

#[test]
fn without_combining_every_char_is_its_own_unit() {
    assert_eq!(
        trim_units("あ1い", None),
        vec![(0..3, false), (3..4, false), (4..7, false)]
    );
}

#[test]
fn combine_all_makes_the_whole_text_one_unit() {
    assert_eq!(
        trim_units("12あ", Some(TextCombine::All)),
        vec![(0..5, true)]
    );
}

#[test]
fn combine_all_over_an_empty_text_has_no_unit() {
    assert_eq!(trim_units("", Some(TextCombine::All)), vec![]);
}

#[test]
fn a_digit_run_within_the_limit_is_one_unit() {
    assert_eq!(
        trim_units("あ12い", Some(TextCombine::Digits(2))),
        vec![(0..3, false), (3..5, true), (5..8, false)]
    );
}

#[test]
fn a_digit_run_longer_than_the_limit_stays_per_char() {
    // Three digits under `digits 2` are not combined, matching the
    // arrangement the renderers draw.
    assert_eq!(
        trim_units("あ123", Some(TextCombine::Digits(2))),
        vec![(0..3, false), (3..4, false), (4..5, false), (5..6, false)]
    );
}

#[test]
fn a_single_digit_stays_per_char() {
    assert_eq!(
        trim_units("a1b", Some(TextCombine::Digits(2))),
        vec![(0..1, false), (1..2, false), (2..3, false)]
    );
}

#[test]
fn stack_width_is_the_column_count_times_the_column_width() {
    assert_eq!(stack_width(3, 12.5), 37.5);
    assert_eq!(stack_width(0, 12.5), 0.0);
}

#[test]
fn align_extent_drops_the_hung_advance_and_stays_non_negative() {
    assert_eq!(align_extent(10.0, 3.0), 7.0);
    assert_eq!(align_extent(2.0, 3.0), 0.0);
}
