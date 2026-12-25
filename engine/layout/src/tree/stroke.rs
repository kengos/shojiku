//! Stroke vocabulary for the tree's stroked primitives.
//!
//! Dash intervals are resolved to pt by layout so neither backend
//! re-derives a pattern from the style.

use serde::Serialize;

/// One repeat of a dash pattern in pt: `on` painted, `off` skipped.
/// Layout derives both from the stroke width, so the renderers only pass
/// them to their dashing API.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Dash {
    pub on: f64,
    pub off: f64,
}
