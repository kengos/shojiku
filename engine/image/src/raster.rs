//! Raster format sniffing and header-only dimension checks.
//!
//! The PDF backend embeds encoded bytes as-is and decodes pixels itself,
//! so this module never runs a full codec: it trusts magic bytes for the
//! format and reads dimensions from the header, which is what lets a
//! decompression bomb be rejected before any expensive work happens.

use crate::decode::codec_err;
use crate::error::ImageError;
use crate::limits::ImageLimits;
use shojiku_diagnostics::Echo;

/// Raster formats the PDF backend can embed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RasterFormat {
    /// PNG (`\x89PNG`).
    Png,
    /// JPEG (`FF D8 FF`).
    Jpeg,
    /// GIF (87a/89a).
    Gif,
    /// WebP (`RIFF....WEBP`).
    Webp,
}

/// Detects the container format from magic bytes.
pub fn sniff(bytes: &[u8]) -> Option<RasterFormat> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(RasterFormat::Png)
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some(RasterFormat::Jpeg)
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some(RasterFormat::Gif)
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some(RasterFormat::Webp)
    } else {
        None
    }
}

/// Reads dimensions from the image header (no pixel decode) and enforces
/// the pixel cap.
pub fn checked_dimensions(bytes: &[u8], limits: &ImageLimits) -> Result<(u64, u64), ImageError> {
    let (width, height) = header_size(bytes).map_err(|e| {
        ImageError::Bad(format!(
            "cannot read image dimensions: {}",
            Echo::inline(&e)
        ))
    })?;
    if width == 0 || height == 0 {
        return Err(ImageError::Bad("image has a zero dimension".to_string()));
    }
    if width.saturating_mul(height) > limits.max_pixels() {
        return Err(ImageError::TooManyPixels {
            width,
            height,
            cap: limits.max_pixels(),
        });
    }
    Ok((width, height))
}

/// The width and height an image header declares, as the decoders read
/// them. A WebP is read by image-webp, the decoder `decode_raster` and the
/// PDF backend (krilla) both use: imagesize reads a lossy (`VP8 `) frame's
/// 16-bit size fields whole, while their top two bits are a scaling code
/// and only the low 14 bits are the size, so the size imagesize returns
/// can differ from the size of the decoded image. In this function
/// image-webp reads the chunk headers only; no pixel data is decoded or
/// allocated.
fn header_size(bytes: &[u8]) -> Result<(u64, u64), String> {
    if sniff(bytes) == Some(RasterFormat::Webp) {
        let decoder =
            image_webp::WebPDecoder::new(std::io::Cursor::new(bytes)).map_err(|e| e.to_string())?;
        let (width, height) = decoder.dimensions();
        return Ok((u64::from(width), u64::from(height)));
    }
    let size = imagesize::blob_size(bytes).map_err(|e| e.to_string())?;
    Ok((size.width as u64, size.height as u64))
}

/// Refuses a GIF whose first frame does not cover exactly its logical screen:
/// placed at `(0, 0)` with the screen's width and height.
///
/// The dimensions [`checked_dimensions`] reads (and the PDF backend sizes
/// the embedded image by) are the logical screen's, while both backends
/// take the pixels from the first frame alone, so a frame of any other
/// size or position would be stretched by the PNG backend and embedded
/// with the wrong number of pixels by the PDF one. Reads the screen and
/// frame descriptors only; no image data is decompressed.
pub(crate) fn check_gif_first_frame(bytes: &[u8]) -> Result<(), ImageError> {
    let mut options = gif::DecodeOptions::new();
    options.skip_frame_decoding(true);
    let mut decoder = options.read_info(bytes).map_err(codec_err)?;
    let screen = (decoder.width(), decoder.height());
    let frame = decoder
        .next_frame_info()
        .map_err(codec_err)?
        .ok_or(ImageError::Bad("gif has no frames".to_string()))?;
    if (frame.left, frame.top, frame.width, frame.height) != (0, 0, screen.0, screen.1) {
        return Err(ImageError::Bad(format!(
            "gif first frame ({}x{} at {},{}) differs from the {}x{} logical screen",
            frame.width, frame.height, frame.left, frame.top, screen.0, screen.1
        )));
    }
    Ok(())
}

#[cfg(test)]
pub(crate) mod test_support;

#[cfg(test)]
mod tests;
