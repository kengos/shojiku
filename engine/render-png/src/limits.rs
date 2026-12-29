//! The limits of the PNG backend that a host can set: the field, its
//! default and its table row, in one file.

/// The default of [`PngLimits::max_pixels`].
const MAX_CANVAS_PIXELS: u64 = 64_000_000;

/// The limits of one PNG render.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PngLimits {
    max_pixels: u64,
}

impl Default for PngLimits {
    fn default() -> Self {
        Self {
            max_pixels: MAX_CANVAS_PIXELS,
        }
    }
}

impl PngLimits {
    /// The most pixels a single rendered page may occupy, guarding against a
    /// huge page times a huge scale exhausting memory.
    #[must_use]
    pub fn max_pixels(&self) -> u64 {
        self.max_pixels
    }
}
