//! The limits on the images of one document: how large an image may be and
//! how many a document's cells may load. Which sources are accepted at all
//! is the policy's part (`policy.rs`).

/// The most per-element cell images loaded for one template when a host
/// sets no other number. Table rows × image columns and repeat elements ×
/// image items are params-controlled; this one cap bounds the whole load
/// fan-out across both.
pub const MAX_CELL_IMAGE_ASSETS: usize = 1000;

/// The default cap on the bytes of one image.
const MAX_IMAGE_BYTES: usize = 8 * 1024 * 1024;

/// The default cap on the pixels of one raster image.
const MAX_IMAGE_PIXELS: u64 = 40_000_000;

/// The default cap on the elements of one SVG.
const MAX_SVG_NODES: usize = 10_000;

/// The limits of one preparation of a document's images.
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

    /// The most elements visited in one SVG.
    #[must_use]
    pub fn max_svg_nodes(&self) -> usize {
        self.max_svg_nodes
    }

    /// The most images loaded for the cells of one template, over all its
    /// tables and repeats.
    #[must_use]
    pub fn max_cell_images(&self) -> usize {
        self.max_cell_images
    }

    /// These limits with another cap on the bytes of one image.
    #[must_use]
    pub(crate) fn with_max_bytes(self, max_bytes: usize) -> Self {
        Self { max_bytes, ..self }
    }

    /// These limits with another cap on the pixels of one raster image.
    #[must_use]
    pub(crate) fn with_max_pixels(self, max_pixels: u64) -> Self {
        Self { max_pixels, ..self }
    }
}

#[cfg(test)]
mod tests;
