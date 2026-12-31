//! The limits of the PNG backend that a host can set: the field, its
//! default and its table row, in one file.

use shojiku_core::LimitSpec;
use shojiku_core::limit::{self, Set, Table};

/// The default of `maxPreviewPixels`.
const MAX_CANVAS_PIXELS: u64 = 64_000_000;

/// The most `maxPreviewPixels` can be: `i32::MAX / 4`, the largest pixel
/// count whose canvas (4 bytes per pixel) is at most `i32::MAX` bytes.
///
/// It is a range, not a promise of safety: the host that raises the limit
/// answers for the memory. Up to it, no step from the pixel count to the
/// buffer can overflow, on a 32-bit target (WASM) as on a 64-bit one. The
/// width and the height are each at most the pixel count, so both fit the
/// `u32` a pixmap takes; the byte length fits the `isize` a buffer may have
/// on either target; and no row is longer than `i32::MAX` bytes, past which
/// tiny-skia refuses it. The range bounds the buffer, not the drawing:
/// tiny-skia draws exactly only up to 2^24 device pixels on a side, where
/// its `f32` coordinates stop holding every integer (`paint/image.rs`,
/// `MAX_DEVICE_PX`).
///
/// When the allocator refuses the canvas, or a mask or layer of its size, the
/// render is an error (`canvas.rs`).
const MOST_CANVAS_PIXELS: u64 = 536_870_911;

/// The limits of one PNG render. A field changes only through
/// [`PngLimits::set`], which checks the value against the field's row of
/// [`PngLimits::SPECS`].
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
    /// One row for each field: its key, the most it can be and what it
    /// bounds.
    pub const SPECS: &'static [LimitSpec<Self>] = &[LimitSpec::new(
        "maxPreviewPixels",
        MOST_CANVAS_PIXELS,
        "The most pixels one page of a preview may have: its width times its height, \
         each the page size in points times the scale, rounded up.",
        |limits| limits.max_pixels,
        |limits, value| {
            limits.max_pixels = value;
            Ok(())
        },
    )];

    /// Sets the limit `key` to `value`, which must be from 1 to the most of
    /// its row. A key of another crate is [`Set::NotMine`].
    pub fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(Self::SPECS, self, key, value)
    }

    /// The most pixels a single rendered page may occupy, guarding against a
    /// huge page times a huge scale exhausting memory.
    #[must_use]
    pub fn max_pixels(&self) -> u64 {
        self.max_pixels
    }
}

/// How the refusal of a page over a limit of `max_pixels` ends: the setting
/// that raises it, if one can.
pub(crate) fn raised_by(max_pixels: u64) -> String {
    limit::setting_suffix(limit::setting(
        PngLimits::SPECS,
        "maxPreviewPixels",
        max_pixels,
    ))
}

impl Table for PngLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        Self::set(self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(Self::SPECS, key)
    }
}

#[cfg(test)]
mod tests;
