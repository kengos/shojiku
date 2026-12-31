//! Raster format sniffing, header-only dimension checks, and the question
//! whether an image can be drawn.
//!
//! The PDF backend embeds encoded bytes as-is and decodes pixels itself.
//! This module trusts magic bytes for the format and reads dimensions from
//! the header, so an image over the pixel limit is refused before any
//! expensive work happens. Of an image within it, it asks the decoder of its
//! format whether it reads it: a PNG and a JPEG up to their pixels, a GIF and
//! a WebP with them.

use crate::decode::{codec_err, try_gif, try_png, try_webp};
use crate::error::ImageError;
use crate::limits::ImageLimits;
use shojiku_diagnostics::Echo;
use zune_jpeg::zune_core::bytestream::ZCursor;
use zune_jpeg::zune_core::colorspace::ColorSpace;
use zune_jpeg::zune_core::options::DecoderOptions;

/// The bytes a GIF's first frame may decode to, at 4 a pixel. It is the gif
/// crate's default, which it has no function to read; the tests compare the
/// two.
const MAX_GIF_BYTES: u64 = 50_000_000;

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

/// Refuses an image that the decoder of its format does not read. `size` is
/// what [`checked_dimensions`] read, so this comes after the pixel limit.
///
/// The PDF backend (krilla) makes the same calls when it embeds the image, and
/// an image that fails there fails the whole document. It opens each image
/// with the default limits of the decoder and has no way to change them, so
/// no host limit raises them here either. The pixels of a PNG are left to
/// krilla, and those of a JPEG go into the PDF as they are.
pub(crate) fn check_decodes(
    format: RasterFormat,
    bytes: &[u8],
    size: (u64, u64),
) -> Result<(), ImageError> {
    match format {
        RasterFormat::Png => try_png(bytes),
        RasterFormat::Jpeg => check_jpeg(bytes, size),
        RasterFormat::Gif => check_gif(bytes, size),
        RasterFormat::Webp => try_webp(bytes),
    }
}

/// Decodes a GIF of a size its decoder reads.
fn check_gif(bytes: &[u8], size: (u64, u64)) -> Result<(), ImageError> {
    if size.0.saturating_mul(size.1).saturating_mul(4) > MAX_GIF_BYTES {
        return Err(too_large("GIF", size));
    }
    try_gif(bytes)
}

/// Reads a JPEG up to its first scan with the settings krilla uses, and
/// refuses what krilla refuses after that: a color space other than these.
fn check_jpeg(bytes: &[u8], size: (u64, u64)) -> Result<(), ImageError> {
    use ColorSpace::{CMYK, Luma, RGB, YCCK, YCbCr};
    let options = DecoderOptions::default();
    if size.0 > options.max_width() as u64 || size.1 > options.max_height() as u64 {
        return Err(too_large("JPEG", size));
    }
    let mut decoder = zune_jpeg::JpegDecoder::new_with_options(ZCursor::new(bytes), options);
    decoder.decode_headers().map_err(codec_err)?;
    if !matches!(
        decoder.input_colorspace(),
        Some(Luma | YCbCr | RGB | CMYK | YCCK)
    ) {
        return Err(ImageError::Bad(
            "the JPEG has a number of color components that is not read".to_string(),
        ));
    }
    // `size` was read by imagesize, and the pixels are read by this decoder.
    let (width, height) = decoder.dimensions().unwrap_or_default();
    if (width as u64, height as u64) != size {
        return Err(ImageError::Bad(format!(
            "the image is {}x{}px, but the JPEG decoder reads {width}x{height}px",
            size.0, size.1
        )));
    }
    Ok(())
}

/// The decoders' own texts tell the reader to call a function of theirs.
fn too_large(decoder: &str, (width, height): (u64, u64)) -> ImageError {
    ImageError::Bad(format!(
        "the image is {width}x{height}px, more than the {decoder} decoder reads"
    ))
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
