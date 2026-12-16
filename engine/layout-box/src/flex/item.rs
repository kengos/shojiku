//! [`FlexItem`]: one unsized (flex-share) child as the flexible-length
//! resolution sees it — its basis, grow weight and clamp bounds, all on
//! the OUTER main size.

use super::lengths::sane;

/// One unsized (flex-share) child of a row or a column, as the resolution
/// sees it: the main size it starts from, its grow weight, and its clamp
/// bounds.
#[derive(Debug, Clone, Copy)]
pub struct FlexItem {
    /// Outer main size before any growth or shrinkage (`flexBasis` plus
    /// main-axis margins).
    pub basis: f64,
    /// `flexGrow` weight, already sanitized by the caller.
    pub weight: f64,
    /// Resolved main-axis min / max bound on the OUTER size, if authored.
    pub min: Option<f64>,
    pub max: Option<f64>,
}

impl FlexItem {
    /// An item from its OUTER main size: `outer_basis` is the basis
    /// already including the main-axis margins, and `border_bounds` (the
    /// resolved border-box `(min, max)` pair) get `main_margin` added so
    /// they bound the same outer size.
    pub fn outer(
        outer_basis: f64,
        weight: f64,
        border_bounds: (Option<f64>, Option<f64>),
        main_margin: f64,
    ) -> Self {
        FlexItem {
            basis: outer_basis,
            weight,
            min: border_bounds.0.map(|v| v + main_margin),
            max: border_bounds.1.map(|v| v + main_margin),
        }
    }

    /// An item that never grows and has no bounds: a child drawn at the
    /// outer main size it measured (`outer_size`, margins included).
    pub fn fixed(outer_size: f64) -> Self {
        FlexItem {
            basis: outer_size,
            weight: 0.0,
            min: None,
            max: None,
        }
    }

    /// The item's base size: `basis` floored at zero (a non-finite or
    /// negative `basis` counts as 0), the size CSS §9.7 starts every round
    /// from.
    pub(super) fn base(&self) -> f64 {
        sane(self.basis)
    }
}
