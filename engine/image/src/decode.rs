//! Raster pixel decoding: to straight-alpha RGBA8 for a pixel backend, and as
//! the PDF backend does it, to see that it will.
//!
//! The PDF backend hands encoded bytes straight to krilla, which decodes
//! them itself, so `decode_raster` exists only for pixel backends like
//! `shojiku-render-png` that must rasterize onto a canvas. The `try_`
//! functions make krilla's calls when an image is loaded, and keep nothing:
//! the decoder then answers whether it reads the image, not a copy of its
//! rules. Keeping both here means the image domain owns every codec. The
//! codec crates are already in the workspace tree via krilla's
//! raster-images, so decoding lives here unconditionally rather than behind
//! a feature.
//!
//! The size of an image was already capped by `ImageLimits` before it is
//! decoded, so a buffer made here has at most `max_pixels * 4` bytes, and so
//! has a decoded GIF: loading admits only a first frame that is exactly the
//! capped logical screen (`check_gif_first_frame`), and decoding refuses a
//! frame reaching outside it. A WebP with a lossy frame larger than its capped
//! canvas is refused before a frame is decoded. Each buffer of pixels made
//! here is reserved first, so a refusal by the allocator is an error; what a
//! codec allocates inside is not under this module's control.

use crate::error::ImageError;
use crate::raster::RasterFormat;
use std::io::Cursor;

mod webp_sizes;
use webp_sizes::{check_alpha_frame, check_lossy_frames};

/// A decoded image: straight-alpha RGBA8, row-major, 4 bytes per pixel.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RgbaImage {
    /// Pixel width (> 0).
    pub width: u32,
    /// Pixel height (> 0).
    pub height: u32,
    /// `width * height * 4` bytes, R,G,B,A per pixel.
    pub rgba: Vec<u8>,
}

/// Decodes encoded raster bytes of a known format to RGBA8. The limits of
/// [`ImageLimits`](crate::ImageLimits) are applied when an image is loaded,
/// not here.
pub fn decode_raster(format: RasterFormat, bytes: &[u8]) -> Result<RgbaImage, ImageError> {
    match format {
        RasterFormat::Png => decode_png(bytes),
        RasterFormat::Jpeg => decode_jpeg(bytes),
        RasterFormat::Gif => decode_gif(bytes),
        RasterFormat::Webp => decode_webp(bytes),
    }
}

/// A buffer of `len` zero bytes, or [`ImageError::Allocation`] when the
/// allocator refuses it.
fn zeroed(len: usize) -> Result<Vec<u8>, ImageError> {
    let mut buf = Vec::new();
    buf.try_reserve_exact(len)
        .map_err(|_| ImageError::Allocation { bytes: len })?;
    // Fills what was reserved, without allocating again.
    buf.resize(len, 0);
    Ok(buf)
}

/// Expands `channels`-per-pixel sample data into straight RGBA8.
///
/// `channels` is 1 (gray), 2 (gray+alpha), 3 (rgb) or 4 (rgba, returned as
/// it is); any other value means the caller mis-measured and yields an error
/// rather than a silently corrupt image.
fn expand_to_rgba(samples: Vec<u8>, channels: usize) -> Result<Vec<u8>, ImageError> {
    if channels == 0 || channels > 4 {
        return Err(ImageError::Bad(format!(
            "unsupported channel count {channels}"
        )));
    }
    if channels == 4 {
        return Ok(samples);
    }
    let mut rgba = zeroed(samples.len() / channels * 4)?;
    let pixels = rgba.as_chunks_mut::<4>().0.iter_mut();
    for (out, px) in pixels.zip(samples.chunks_exact(channels)) {
        *out = match channels {
            1 => [px[0], px[0], px[0], 255],
            2 => [px[0], px[0], px[0], px[1]],
            // channels is 1..=3 (checked above); 3 is the only remainder.
            _ => [px[0], px[1], px[2], 255],
        };
    }
    Ok(rgba)
}

/// Maps any codec error into [`ImageError::Bad`]. A named generic fn item
/// (not a per-site closure) so each codec's error type instantiates one
/// coverable function, exercised by the junk-input tests and unit-tested
/// directly below.
///
/// This is the ONE place a third-party codec's text enters an engine error,
/// and that text is derived from bytes the document chose — so it is bounded
/// here rather than at each of the four codecs. The cap is the inline one:
/// the message ends up composed into a single diagnostic arg
/// (`"inline image: {err}"`), so leaving the codec the whole arg budget would
/// push the surrounding explanation out of the message.
pub(crate) fn codec_err<E: std::fmt::Display>(error: E) -> ImageError {
    ImageError::Bad(shojiku_diagnostics::sanitize_marked(
        &error.to_string(),
        shojiku_diagnostics::MAX_INLINE_ECHO,
    ))
}

/// Reads a PNG up to its pixels, and checks what the decoder needs for them.
fn open_png(
    bytes: &[u8],
    transformations: png::Transformations,
) -> Result<png::Reader<Cursor<&[u8]>>, ImageError> {
    // png's reader needs Read + Seek; a slice is only Read.
    let mut decoder = png::Decoder::new(Cursor::new(bytes));
    decoder.set_transformations(transformations);
    let reader = decoder.read_info().map_err(png_err)?;
    let info = reader.info();
    // A palette is of whole colors, 3 bytes each.
    let colors = |palette: &[u8]| palette.len().is_multiple_of(3);
    if info.color_type == png::ColorType::Indexed && !info.palette.as_deref().is_some_and(colors) {
        return Err(ImageError::Bad(
            "the palette of the PNG is missing or damaged".to_string(),
        ));
    }
    Ok(reader)
}

/// The decoder's own text for its memory limit tells the reader to call a
/// function of its. The limit counts a row of pixels, the color profile and
/// the text together, so a size would mislead.
fn png_err(error: png::DecodingError) -> ImageError {
    match error {
        png::DecodingError::LimitsExceeded => {
            ImageError::Bad("the image needs more memory than the PNG decoder allows".to_string())
        }
        other => codec_err(other),
    }
}

/// Reads a PNG up to its pixels with the settings krilla uses. 16-bit pixels
/// stay so, and need more of the memory the decoder allows than in
/// [`decode_raster`].
pub(crate) fn try_png(bytes: &[u8]) -> Result<(), ImageError> {
    open_png(bytes, png::Transformations::EXPAND).map(drop)
}

fn decode_png(bytes: &[u8]) -> Result<RgbaImage, ImageError> {
    // EXPAND turns palettes and sub-8-bit depths into full samples;
    // STRIP_16 collapses 16-bit channels to 8-bit. After both, the frame
    // is 8-bit Gray/GrayA/Rgb/Rgba — never indexed or 16-bit.
    let to_8_bits = png::Transformations::normalize_to_color8();
    let mut reader = open_png(bytes, to_8_bits)?;
    // Eager `ok_or`: the error value is built on every call so the line
    // stays covered; the overflow itself needs a >4 GiB image to trigger.
    let size = reader
        .output_buffer_size()
        .ok_or(ImageError::Bad("png buffer size overflow".to_string()))?;
    let mut buf = zeroed(size)?;
    let info = reader.next_frame(&mut buf).map_err(codec_err)?;
    buf.truncate(info.buffer_size());
    let rgba = expand_to_rgba(buf, info.color_type.samples())?;
    Ok(RgbaImage {
        width: info.width,
        height: info.height,
        rgba,
    })
}

fn decode_jpeg(bytes: &[u8]) -> Result<RgbaImage, ImageError> {
    use zune_jpeg::zune_core::bytestream::ZCursor;
    use zune_jpeg::zune_core::colorspace::ColorSpace;
    use zune_jpeg::zune_core::options::DecoderOptions;
    let options = DecoderOptions::default().jpeg_set_out_colorspace(ColorSpace::RGB);
    let mut decoder = zune_jpeg::JpegDecoder::new_with_options(ZCursor::new(bytes), options);
    decoder.decode_headers().map_err(codec_err)?;
    let size = decoder
        .output_buffer_size()
        .ok_or(ImageError::Bad("jpeg buffer size overflow".to_string()))?;
    let mut pixels = zeroed(size)?;
    decoder.decode_into(&mut pixels).map_err(codec_err)?;
    // Forced RGB output above, so info + 3 channels are consistent.
    let info = decoder
        .info()
        .ok_or(ImageError::Bad("jpeg has no image info".to_string()))?;
    // A header may leave the height to a marker after the pixels. The buffer
    // is then as high as the decoder allows, and `info` has the height read.
    pixels.truncate(usize::from(info.width) * usize::from(info.height) * 3);
    let rgba = expand_to_rgba(pixels, 3)?;
    Ok(RgbaImage {
        width: u32::from(info.width),
        height: u32::from(info.height),
        rgba,
    })
}

fn decode_gif(bytes: &[u8]) -> Result<RgbaImage, ImageError> {
    let mut options = gif::DecodeOptions::new();
    options.set_color_output(gif::ColorOutput::RGBA);
    // With frame consistency checking on, a frame that extends beyond the
    // logical screen is a decode error, so the decoded buffer is never
    // larger than the screen size that `checked_dimensions` limited.
    options.check_frame_consistency(true);
    let decoder = options.read_info(bytes).map_err(codec_err)?;
    // The iterator hands over the frame, so its pixels are not copied.
    let frame = decoder
        .into_iter()
        .next()
        .ok_or(ImageError::Bad("gif has no frames".to_string()))?
        .map_err(codec_err)?;
    Ok(RgbaImage {
        width: u32::from(frame.width),
        height: u32::from(frame.height),
        // ColorOutput::RGBA above guarantees a 4-byte-per-pixel buffer.
        rgba: frame.buffer.into_owned(),
    })
}

/// Decodes a GIF as krilla does, and drops the pixels.
pub(crate) fn try_gif(bytes: &[u8]) -> Result<(), ImageError> {
    decode_gif(bytes).map(drop)
}

type WebpDecoder<'a> = image_webp::WebPDecoder<Cursor<&'a [u8]>>;

/// Reads the chunk headers of a WebP, and compares the sizes it states before
/// a frame is decoded.
fn open_webp(bytes: &[u8]) -> Result<WebpDecoder<'_>, ImageError> {
    let decoder = image_webp::WebPDecoder::new(Cursor::new(bytes)).map_err(codec_err)?;
    check_lossy_frames(bytes, decoder.dimensions())?;
    if decoder.is_animated() {
        check_alpha_frame(bytes)?;
    }
    Ok(decoder)
}

/// The pixels of a WebP, or of its first frame: RGB or RGBA.
fn webp_samples(decoder: &mut WebpDecoder<'_>) -> Result<Vec<u8>, ImageError> {
    let size = decoder
        .output_buffer_size()
        .ok_or(ImageError::Bad("webp dimensions overflow".to_string()))?;
    let mut buf = zeroed(size)?;
    decoder.read_image(&mut buf).map_err(codec_err)?;
    Ok(buf)
}

/// Decodes a WebP as krilla does, its color profile included, and drops the
/// pixels.
pub(crate) fn try_webp(bytes: &[u8]) -> Result<(), ImageError> {
    let mut decoder = open_webp(bytes)?;
    // A profile is a part of the file.
    decoder.set_memory_limit(bytes.len());
    decoder.icc_profile().map_err(|_| {
        ImageError::Bad("the color profile of the WebP does not end within the file".to_string())
    })?;
    webp_samples(&mut decoder).map(drop)
}

fn decode_webp(bytes: &[u8]) -> Result<RgbaImage, ImageError> {
    let mut decoder = open_webp(bytes)?;
    let samples = webp_samples(&mut decoder)?;
    let channels = if decoder.has_alpha() { 4 } else { 3 };
    let rgba = expand_to_rgba(samples, channels)?;
    let (width, height) = decoder.dimensions();
    Ok(RgbaImage {
        width,
        height,
        rgba,
    })
}

#[cfg(test)]
mod tests;
