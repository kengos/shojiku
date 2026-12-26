//! Unit tests for the widths at the ends of the range: zero, negative,
//! infinite and NaN. Layout itself passes zero (padding that fills the box)
//! and infinity (vertical text with no height limit), never a negative
//! width or NaN. Plain text at a readable size wraps as it did without the
//! overflow slack.

use super::*;
use crate::font::test_support::ja_store;

fn wrapped(text: &str, max_width: f64) -> Vec<String> {
    let face = ja_store().get("biz-ud-gothic").unwrap();
    wrap_text(face, text, 10.0, max_width, LineBreak::Normal, 0.0)
}

#[test]
fn a_width_that_holds_nothing_puts_each_character_on_its_own_line() {
    for w in [0.0, -0.005, -10.0, f64::NEG_INFINITY] {
        assert_eq!(wrapped("国国国", w), ["国", "国", "国"], "{w}");
        assert_eq!(wrapped("abc", w), ["a", "b", "c"], "{w}");
    }
}

#[test]
fn a_width_without_a_limit_keeps_one_line() {
    for w in [f64::INFINITY, f64::NAN] {
        assert_eq!(wrapped("国国国", w), ["国国国"], "{w}");
        assert_eq!(wrapped("abc def", w), ["abc def"], "{w}");
    }
}
