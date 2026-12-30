//! The PNG file of one rasterized page: the bytes `Pixmap::encode_png` of
//! tiny-skia gives, without its copy of the canvas, and into a buffer whose
//! growth the allocator can refuse without ending the process.

use crate::RenderPngError;
use std::io::{ErrorKind, Write};
use tiny_skia::Pixmap;

/// The PNG file of a page. The pixels are un-premultiplied in the canvas's
/// own buffer. What the png crate allocates inside, the compressed page among
/// it, cannot be refused.
pub(crate) fn encode_page(pixmap: Pixmap) -> Result<Vec<u8>, RenderPngError> {
    let (width, height) = (pixmap.width(), pixmap.height());
    let mut file = Growing(Vec::new());
    write_png(&mut file, width, height, &pixmap.take_demultiplied()).map_err(encode_error)?;
    Ok(file.0)
}

/// Writes RGBA8 pixels with the settings tiny-skia uses: every one but the
/// color type and the depth is png's default. A preview is compared by its
/// bytes, so changing one changes every preview.
fn write_png(
    file: &mut Growing,
    width: u32,
    height: u32,
    rgba: &[u8],
) -> Result<(), png::EncodingError> {
    let mut encoder = png::Encoder::new(file, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header()?;
    writer.write_image_data(rgba)?;
    writer.finish()
}

/// Maps a PNG-encoding failure. Named so the error path is unit-testable.
pub(crate) fn encode_error(error: png::EncodingError) -> RenderPngError {
    RenderPngError::Encode(match error {
        png::EncodingError::IoError(io) if io.kind() == ErrorKind::OutOfMemory => {
            "the encoded page could not be allocated".to_string()
        }
        other => format!("{other:?}"),
    })
}

/// A file in memory. Growing it can fail, as `ErrorKind::OutOfMemory`.
struct Growing(Vec<u8>);

impl Write for Growing {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.try_reserve(bytes.len())?;
        self.0.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}
