//! Error type for asset classification, resolution, and decoding.

use thiserror::Error;

/// Failures while resolving or decoding an image asset.
///
/// `prepare_assets` converts these into diagnostics (errors for template
/// assets and policy/security violations, warnings for params-supplied
/// content) so a render degrades instead of panicking on hostile input.
#[derive(Debug, Error)]
#[non_exhaustive]
pub enum ImageError {
    /// Asset path points outside the assets root (`..`, absolute path, or
    /// a symlink escaping the root).
    #[error("asset path `{0}` escapes the assets directory")]
    Traversal(String),
    /// Filesystem failure while reading a bundled asset.
    #[error("failed to read asset `{path}`: {source}")]
    Io {
        /// Path that failed to load.
        path: String,
        /// Underlying I/O error.
        source: std::io::Error,
    },
    /// A bundled asset the template references was not among the
    /// host-injected bytes (the injected-root mirror of an I/O not-found).
    #[error("bundled asset `{0}` was not injected")]
    Missing(String),
    /// Encoded or decoded data exceeds the byte cap.
    #[error("image data is {len} bytes which exceeds the {cap} byte cap")]
    TooLarge {
        /// Observed (or worst-case decoded) size in bytes.
        len: usize,
        /// The byte cap in effect.
        cap: usize,
    },
    /// Raster dimensions exceed the pixel cap.
    #[error("image is {width}x{height}px which exceeds the {cap} pixel cap")]
    TooManyPixels {
        /// Header width in px.
        width: u64,
        /// Header height in px.
        height: u64,
        /// The cap on `width * height` in effect.
        cap: u64,
    },
    /// The data is not a supported image format.
    #[error("unsupported or malformed image data: {0}")]
    Bad(String),
    /// The decoded pixels could not be allocated. No limit is exceeded, so
    /// raising one does not help.
    #[error("the decoded image ({bytes} bytes) could not be allocated")]
    Allocation {
        /// The size of the buffer the allocator refused.
        bytes: usize,
    },
    /// SVG markup has more elements than the limit.
    #[error("invalid svg: more than {cap} elements")]
    TooManySvgNodes {
        /// The element cap in effect.
        cap: usize,
    },
    /// SVG markup was rejected by the subset parser.
    #[error("invalid svg: {0}")]
    Svg(String),
}

#[cfg(test)]
mod tests;
