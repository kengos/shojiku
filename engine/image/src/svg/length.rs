//! Length units the SVG subset accepts: which unit counts as a user unit,
//! and the number of a user-unit length.

use svgtypes::{Length, LengthUnit};

/// Whether `unit` is a user unit: no unit, or `px`.
pub(in crate::svg) fn is_user_unit(unit: LengthUnit) -> bool {
    matches!(unit, LengthUnit::None | LengthUnit::Px)
}

/// The number of `len` when it is in user units and finite, else `None`.
pub(in crate::svg) fn user_units(len: &Length) -> Option<f64> {
    (is_user_unit(len.unit) && len.number.is_finite()).then_some(len.number)
}
