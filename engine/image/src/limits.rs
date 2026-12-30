//! The limits on the images of one document that a host can set: how large
//! an image may be and how many a document's cells may load. The fields,
//! their defaults and their table rows are in this one file. Which sources
//! are accepted at all is the policy's part (`policy.rs`).

use crate::error::ImageError;
use shojiku_core::LimitSpec;
use shojiku_core::limit::{self, Set, Table};

/// The default of `maxCellImages`: the most per-element cell images counted
/// for one template (see `ImageLimits::max_cell_images`) when a host sets no
/// other number. Table rows × image
/// columns and repeat elements × image items are params-controlled; this one
/// cap bounds the whole load fan-out across both.
pub const MAX_CELL_IMAGE_ASSETS: usize = 1000;

/// The default of `maxImageBytes`.
const MAX_IMAGE_BYTES: usize = 8 * 1024 * 1024;

/// The default of `maxImagePixels`.
const MAX_IMAGE_PIXELS: u64 = 40_000_000;

/// The default of `maxSvgNodes`.
const MAX_SVG_NODES: usize = 10_000;

/// The most `maxImageBytes` can be: `i32::MAX`.
///
/// Like every number here it is a range, not a promise of safety: the host
/// that raises a limit answers for the memory. The bytes of a JPEG go into
/// the PDF as they are, as one stream, and the PDF writer holds the length
/// of a stream in an `i32` and panics past it. No buffer of a 32-bit target
/// is larger either, and the SVG parser takes a text of up to `u32::MAX`
/// bytes.
const MOST_IMAGE_BYTES: u64 = 2_147_483_647;

/// The most `maxImagePixels` can be: `u32::MAX / 24`.
///
/// The PDF backend's codec holds a PNG of 16 bits per channel at 8 bytes per
/// pixel and computes three times that length in a `usize`, so on a 32-bit
/// target a pixel must take at most 24 bytes of `u32::MAX`. The other sizes
/// are smaller: a decoded image is 4 bytes per pixel (the WebP decoder
/// computes it in a `u32`), and what is written to the PDF at most 6, within
/// the `i32` of a stream's length. No buffer is sized by the limit: each is
/// sized by the image, whose header is compared with the limit first.
///
/// The decoder of a format can have a fixed limit of its own, on the decoded
/// bytes or on the length of a side, which this one does not raise: an image
/// past it is refused when it is prepared.
const MOST_IMAGE_PIXELS: u64 = 178_956_970;

/// The most `maxSvgNodes` can be: `u32::MAX`, what a `usize` of 32 bits
/// holds. The limit is only compared with a count of the elements of a
/// parsed document, and the parser refuses a document of more nodes than
/// `u32::MAX`, so the count cannot pass it. Nothing is allocated by the
/// limit.
const MOST_SVG_NODES: u64 = 4_294_967_295;

/// The most `maxCellImages` can be: the array elements looked at for an
/// image (`prepare/cells.rs`, `MAX_CHECKED_ELEMENTS`). A higher value would
/// change nothing, because the walk stops there first.
const MOST_CELL_IMAGES: u64 = 1_000_000;

/// The limits of one preparation of a document's images. A field changes
/// only through [`ImageLimits::set`], which checks the value against the
/// field's row of [`ImageLimits::SPECS`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ImageLimits {
    max_bytes: usize,
    max_pixels: u64,
    max_svg_nodes: usize,
    max_cell_images: usize,
}

impl Default for ImageLimits {
    fn default() -> Self {
        Self {
            max_bytes: MAX_IMAGE_BYTES,
            max_pixels: MAX_IMAGE_PIXELS,
            max_svg_nodes: MAX_SVG_NODES,
            max_cell_images: MAX_CELL_IMAGE_ASSETS,
        }
    }
}

impl ImageLimits {
    /// One row for each field: its key, the most it can be and what it
    /// bounds.
    pub const SPECS: &'static [LimitSpec<Self>] = &[
        LimitSpec::new(
            "maxImageBytes",
            MOST_IMAGE_BYTES,
            "The most bytes one image may have: a file, the decoded payload \
             of a data URI, or SVG markup in the source string.",
            |limits| limits.max_bytes as u64,
            |limits, value| {
                limits.max_bytes = value as usize;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxImagePixels",
            MOST_IMAGE_PIXELS,
            "The most pixels, width times height, one raster image may have. \
             The decoder of a format can have a lower limit of its own, which \
             this one does not raise.",
            |limits| limits.max_pixels,
            |limits, value| {
                limits.max_pixels = value;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxSvgNodes",
            MOST_SVG_NODES,
            "The most elements read from one SVG image, counting groups and \
             the elements that are skipped.",
            |limits| limits.max_svg_nodes as u64,
            |limits, value| {
                limits.max_svg_nodes = value as usize;
                Ok(())
            },
        ),
        LimitSpec::new(
            "maxCellImages",
            MOST_CELL_IMAGES,
            "The most images loaded for the cells of one template, over all \
             its tables and repeats. An image that several rows name counts \
             once for each. One that the decoder of its format refuses counts \
             at most once, however many rows name it.",
            |limits| limits.max_cell_images as u64,
            |limits, value| {
                limits.max_cell_images = value as usize;
                Ok(())
            },
        ),
    ];

    /// Sets the limit `key` to `value`, which must be from 1 to the most of
    /// its row. A key of another crate is [`Set::NotMine`].
    pub fn set(&mut self, key: &str, value: u64) -> Set {
        limit::set(Self::SPECS, self, key, value)
    }

    /// The most bytes one image may have: a file, the decoded payload of a
    /// data URI, or SVG markup in the source string.
    #[must_use]
    pub fn max_bytes(&self) -> usize {
        self.max_bytes
    }

    /// The most pixels, width times height, one raster image may have.
    #[must_use]
    pub fn max_pixels(&self) -> u64 {
        self.max_pixels
    }

    /// The most elements read from one SVG, counting groups and the elements
    /// that are skipped.
    #[must_use]
    pub fn max_svg_nodes(&self) -> usize {
        self.max_svg_nodes
    }

    /// The most images loaded for the cells of one template, over all its
    /// tables and repeats. An image that several rows name counts once for
    /// each. One that the decoder of its format refuses counts at most once,
    /// however many rows name it.
    #[must_use]
    pub fn max_cell_images(&self) -> usize {
        self.max_cell_images
    }
}

/// The limit an image was refused over.
pub(crate) struct Over {
    /// Its value in effect.
    pub(crate) max: u64,
    /// The setting that raises it, if one can.
    pub(crate) setting: Option<&'static str>,
}

/// The limit `err` is about, or `None` when an image was refused for another
/// reason.
pub(crate) fn over(err: &ImageError) -> Option<Over> {
    let (key, max) = match err {
        ImageError::TooLarge { cap, .. } => ("maxImageBytes", *cap as u64),
        ImageError::TooManyPixels { cap, .. } => ("maxImagePixels", *cap),
        ImageError::TooManySvgNodes { cap } => ("maxSvgNodes", *cap as u64),
        ImageError::Traversal(_)
        | ImageError::Io { .. }
        | ImageError::Missing(_)
        | ImageError::Bad(_)
        | ImageError::Svg(_)
        | ImageError::Allocation { .. } => return None,
    };
    let setting = limit::setting(ImageLimits::SPECS, key, max);
    Some(Over { max, setting })
}

/// The setting that raises a limit of `max_cell_images`, if one can.
pub(crate) fn cell_images_setting(max_cell_images: usize) -> Option<&'static str> {
    limit::setting(ImageLimits::SPECS, "maxCellImages", max_cell_images as u64)
}

impl Table for ImageLimits {
    fn set(&mut self, key: &str, value: u64) -> Set {
        Self::set(self, key, value)
    }

    fn has(key: &str) -> bool {
        limit::has(Self::SPECS, key)
    }
}

/// The defaults with one limit at another value, for this crate's tests.
#[cfg(test)]
pub(crate) fn with(key: &str, value: u64) -> ImageLimits {
    let mut limits = ImageLimits::default();
    assert_eq!(limits.set(key, value), Set::Done, "{key}={value}");
    limits
}

#[cfg(test)]
mod tests;
