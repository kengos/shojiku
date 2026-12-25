//! Stroke vocabulary for the tree's stroked primitives, and the one rule
//! both renderers read for what a stroke paints.
//!
//! Dash intervals are resolved to pt by layout so neither backend
//! re-derives a pattern from the style.

use serde::Serialize;

/// One repeat of a dash pattern in pt: `on` painted, `off` skipped.
/// Layout derives both from the stroke width; renderers read the pattern
/// through [`visible_stroke`].
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Dash {
    pub on: f64,
    pub off: f64,
}

/// A stroke that paints something, in the f32 the drawing libraries take.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct VisibleStroke {
    /// Finite and above zero.
    pub width: f32,
    /// The painted and the skipped length, both above zero with a finite
    /// sum. The pattern starts painted at the path's first point. `None`
    /// strokes solid.
    pub dash: Option<[f32; 2]>,
}

/// What a stroke of `width` with the pattern `dash` paints. `None` when it
/// paints nothing: `width` is zero, negative or not finite, as given or
/// once it is an f32. (A width of 0 is not "no stroke" to the drawing
/// libraries: in PDF it is the thinnest line the device can draw.)
///
/// A pattern with a length that is zero, negative or not finite, or with a
/// sum that is not finite, strokes solid.
pub fn visible_stroke(width: f64, dash: Option<Dash>) -> Option<VisibleStroke> {
    Some(VisibleStroke {
        width: positive_f32(width)?,
        dash: dash.and_then(usable_dash),
    })
}

fn usable_dash(Dash { on, off }: Dash) -> Option<[f32; 2]> {
    let (on, off) = (positive_f32(on)?, positive_f32(off)?);
    (on + off).is_finite().then_some([on, off])
}

fn positive_f32(value: f64) -> Option<f32> {
    let value = value as f32;
    (value.is_finite() && value > 0.0).then_some(value)
}

#[cfg(test)]
mod tests;
