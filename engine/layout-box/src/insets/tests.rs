//! Unit tests for [`Insets`]: each method against padding
//! `[top 1, right 2, bottom 3, left 4]`, including the clamp at 0 when the
//! padding is wider or taller than the box, and the order in which
//! `outer_h` adds and `content_w`/`content_h` subtract the two sides,
//! checked with values whose floating-point result depends on that order.

use super::*;

const PADDING: Insets = Insets([1.0, 2.0, 3.0, 4.0]);

#[test]
fn top_is_the_first_side() {
    assert_eq!(PADDING.top(), 1.0);
    assert_eq!(Insets([5.0, 0.0, 0.0, 0.0]).top(), 5.0);
}

#[test]
fn content_x_adds_the_left_padding() {
    assert_eq!(PADDING.content_x(10.0), 14.0);
}

#[test]
fn content_w_removes_left_and_right_and_clamps_at_zero() {
    assert_eq!(PADDING.content_w(20.0), 14.0);
    assert_eq!(PADDING.content_w(5.0), 0.0);
}

#[test]
fn content_h_removes_top_and_bottom_and_clamps_at_zero() {
    assert_eq!(PADDING.content_h(10.0), 6.0);
    assert_eq!(PADDING.content_h(3.0), 0.0);
}

#[test]
fn outer_h_adds_top_and_bottom_to_the_content_height() {
    assert_eq!(PADDING.outer_h(6.0), 10.0);
}

#[test]
fn vertical_is_top_plus_bottom() {
    assert_eq!(PADDING.vertical(), 4.0);
}

#[test]
fn outer_h_adds_the_top_padding_before_the_bottom_padding() {
    // (0.1 + 0.1) + 1.1 = 1.3, while (0.1 + 1.1) + 0.1 and 0.1 + (0.1 + 1.1)
    // are both 1.3000000000000003.
    assert_eq!(Insets([0.1, 0.0, 1.1, 0.0]).outer_h(0.1), 1.3);
}

#[test]
fn content_w_subtracts_the_left_padding_before_the_right_padding() {
    // (0.7 - 0.1) - 0.2 = 0.39999999999999997, while (0.7 - 0.2) - 0.1 and
    // 0.7 - (0.1 + 0.2) are both 0.3999999999999999.
    assert_eq!(
        Insets([0.0, 0.2, 0.0, 0.1]).content_w(0.7),
        0.39999999999999997
    );
}

#[test]
fn content_h_subtracts_the_top_padding_before_the_bottom_padding() {
    // (0.7 - 0.1) - 0.2 = 0.39999999999999997, while (0.7 - 0.2) - 0.1 and
    // 0.7 - (0.1 + 0.2) are both 0.3999999999999999.
    assert_eq!(
        Insets([0.1, 0.0, 0.2, 0.0]).content_h(0.7),
        0.39999999999999997
    );
}
