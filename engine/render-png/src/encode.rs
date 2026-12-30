//! The PNG file of one rasterized page.

use crate::RenderPngError;
use tiny_skia::Pixmap;

/// The PNG file of a page.
pub(crate) fn encode_page(pixmap: Pixmap) -> Result<Vec<u8>, RenderPngError> {
    pixmap.encode_png().map_err(encode_error)
}

/// Maps a PNG-encoding failure. Named so the error path is unit-testable.
pub(crate) fn encode_error<E: std::fmt::Debug>(error: E) -> RenderPngError {
    RenderPngError::Encode(format!("{error:?}"))
}
