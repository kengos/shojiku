//! Tests for which strokes paint something and which dash patterns are used.

use super::{Dash, VisibleStroke, visible_stroke};

/// The pattern `visible_stroke` gives a 1pt stroke dashed `on`, `off`.
fn dash_of(on: f64, off: f64) -> Option<[f32; 2]> {
    visible_stroke(1.0, Some(Dash { on, off }))
        .expect("a 1pt stroke is visible")
        .dash
}

#[test]
fn a_positive_width_is_a_visible_solid_stroke() {
    assert_eq!(
        visible_stroke(0.5, None),
        Some(VisibleStroke {
            width: 0.5,
            dash: None,
        })
    );
}

#[test]
fn a_zero_negative_or_non_finite_width_is_not_visible() {
    for width in [0.0, -0.0, -1.0, f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
        assert_eq!(visible_stroke(width, None), None, "{width}");
        let dash = Some(Dash { on: 6.0, off: 3.0 });
        assert_eq!(visible_stroke(width, dash), None, "{width} dashed");
    }
}

#[test]
fn a_width_is_visible_exactly_when_its_f32_is_positive_and_finite() {
    let width = |w| visible_stroke(w, None).map(|stroke| stroke.width);
    // The smallest f32 above zero, `f32::from_bits(1)`, is 2^-149, about
    // 1.4e-45; half of it rounds to zero.
    assert_eq!(width(1.401298464324817e-45), Some(f32::from_bits(1)));
    assert_eq!(width(7.1e-46), Some(f32::from_bits(1)));
    assert_eq!(width(7e-46), None);
    // The largest f32 is about 3.40282347e38; from 3.40282357e38 a value
    // rounds to infinity.
    assert_eq!(width(3.402_823_5e38), Some(3.402_823_5e38));
    assert_eq!(width(3.402_823_6e38), None);
}

#[test]
fn a_valid_pattern_keeps_its_two_lengths() {
    assert_eq!(dash_of(6.0, 3.0), Some([6.0, 3.0]));
}

#[test]
fn a_pattern_with_an_unusable_length_strokes_solid() {
    for (on, off) in [
        (0.0, 3.0),
        (3.0, 0.0),
        (-1.0, 3.0),
        (3.0, -1.0),
        (f64::NAN, 3.0),
        (3.0, f64::INFINITY),
    ] {
        assert_eq!(dash_of(on, off), None, "{on} {off}");
    }
}

#[test]
fn a_pattern_is_used_exactly_when_it_and_its_sum_fit_an_f32() {
    assert_eq!(
        dash_of(1.401298464324817e-45, 3.0),
        Some([f32::from_bits(1), 3.0])
    );
    assert_eq!(dash_of(7e-46, 3.0), None);
    assert_eq!(dash_of(3.0, 7e-46), None);
    assert_eq!(dash_of(3.402_823_6e38, 3.0), None);
    // Each length fits; only the first sum does.
    assert_eq!(dash_of(1.7e38, 1.7e38), Some([1.7e38, 1.7e38]));
    assert_eq!(dash_of(1.8e38, 1.8e38), None);
}
