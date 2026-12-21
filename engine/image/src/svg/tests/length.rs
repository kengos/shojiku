//! The user-unit length helpers: which units count as user units, and the
//! number of a user-unit length that is finite.

use crate::svg::length::{is_user_unit, user_units};
use svgtypes::{Length, LengthUnit};

#[test]
fn only_unitless_and_px_are_user_units() {
    assert!(is_user_unit(LengthUnit::None));
    assert!(is_user_unit(LengthUnit::Px));
    assert!(!is_user_unit(LengthUnit::Mm));
    assert!(!is_user_unit(LengthUnit::Percent));
}

#[test]
fn user_units_is_the_number_of_a_finite_user_unit_length() {
    assert_eq!(user_units(&Length::new(10.0, LengthUnit::Px)), Some(10.0));
    assert_eq!(user_units(&Length::new(-2.5, LengthUnit::None)), Some(-2.5));
    assert_eq!(user_units(&Length::new(10.0, LengthUnit::Mm)), None);
    assert_eq!(
        user_units(&Length::new(f64::INFINITY, LengthUnit::Px)),
        None
    );
    assert_eq!(user_units(&Length::new(f64::NAN, LengthUnit::None)), None);
}
