//! The matrices for drawing text, as [`Affine`] values in f64: the
//! synthetic-italic skew, the clockwise quarter turn of a rotated vertical
//! glyph, and the uniform scale of a combined vertical glyph.

use super::TextBlock;
use shojiku_image::Affine;

/// The skew for synthetic italic: leans glyph tops rightward by
/// [`TextBlock::SYNTHETIC_ITALIC_SKEW`] (`k`) while the line at
/// `baseline_y` stays fixed. The page is y-down, so points above the
/// baseline have a smaller y and the shear coefficient is `-k`; the
/// translation `k * baseline_y` cancels the shear on the baseline.
pub fn italic_skew(baseline_y: f64) -> Affine {
    let k = TextBlock::SYNTHETIC_ITALIC_SKEW;
    [1.0, 0.0, -k, 1.0, k * baseline_y, 0.0]
}

/// A 90-degree clockwise rotation about `(cx, cy)` in the y-down page
/// space. The linear part maps a rightward step to a downward step; the
/// translation `(cx + cy, cy - cx)` keeps `(cx, cy)` fixed.
pub fn rotate_cw90_about(cx: f64, cy: f64) -> Affine {
    [0.0, 1.0, -1.0, 0.0, cx + cy, cy - cx]
}

/// A uniform scale by `s` about `(px, py)`: the translation
/// `(px * (1 - s), py * (1 - s))` keeps `(px, py)` fixed.
pub fn scale_about(s: f64, px: f64, py: f64) -> Affine {
    [s, 0.0, 0.0, s, px * (1.0 - s), py * (1.0 - s)]
}

#[cfg(test)]
mod tests;
