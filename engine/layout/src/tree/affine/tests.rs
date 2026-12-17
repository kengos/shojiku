//! Tests for the matrices both renderers apply to text: the synthetic
//! italic skew, the clockwise quarter turn, and the uniform scale about a
//! point.

use super::*;

#[test]
fn italic_skew_leans_glyph_tops_right_and_keeps_the_baseline_fixed() {
    // Doubling is exact in binary, so the translation is exactly `2k`.
    let m = italic_skew(2.0);
    assert_eq!(m, [1.0, 0.0, -0.212_56, 1.0, 0.425_12, 0.0]);
    // A point on the baseline does not move; a point above it moves right.
    let apply = |x: f64, y: f64| (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    let (bx, by) = apply(7.0, 2.0);
    assert!((bx - 7.0).abs() < 1e-12 && by == 2.0, "({bx}, {by})");
    assert!(apply(7.0, 1.0).0 > 7.0);
}

#[test]
fn rotate_cw90_about_maps_a_rightward_step_to_a_downward_step_around_the_center() {
    let m = rotate_cw90_about(30.0, 80.0);
    assert_eq!(m, [0.0, 1.0, -1.0, 0.0, 110.0, 50.0]);
    let apply = |x: f64, y: f64| (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    assert_eq!(apply(30.0, 80.0), (30.0, 80.0));
    assert_eq!(apply(31.0, 80.0), (30.0, 81.0));
}

#[test]
fn scale_about_scales_by_s_and_keeps_the_given_point_fixed() {
    // `s` is not 0.5, so `p * (1 - s)` differs from `p * s`.
    let m = scale_about(0.25, 12.0, 20.0);
    assert_eq!(m, [0.25, 0.0, 0.0, 0.25, 9.0, 15.0]);
    let apply = |x: f64, y: f64| (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    assert_eq!(apply(12.0, 20.0), (12.0, 20.0));
}
