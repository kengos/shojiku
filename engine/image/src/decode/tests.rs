//! Unit tests for raster decoding across all four codecs.

use super::*;
use crate::raster::test_support::{
    indexed_png, jpeg_bytes, jpeg_of, png_start, webp_alpha, webp_animation, webp_chunk, webp_file,
    webp_frame, webp_header, webp_lossless, webp_lossy,
};

/// Encodes an RGBA8 buffer as PNG with the given color type so tests
/// exercise every channel-count path through `expand_to_rgba`.
fn png_bytes(width: u32, height: u32, color: png::ColorType, data: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, width, height);
    encoder.set_color(color);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().expect("png header");
    writer.write_image_data(data).expect("png data");
    writer.finish().expect("png finish");
    out
}

#[test]
fn png_gray_gray_alpha_rgb_rgba_all_expand() {
    // Grayscale (1ch): mid-gray expands to opaque gray.
    let img = decode_raster(
        RasterFormat::Png,
        &png_bytes(2, 1, png::ColorType::Grayscale, &[0x40, 0x80]),
    )
    .expect("gray");
    assert_eq!((img.width, img.height), (2, 1));
    assert_eq!(img.rgba, vec![0x40, 0x40, 0x40, 255, 0x80, 0x80, 0x80, 255]);

    // Grayscale + alpha (2ch).
    let img = decode_raster(
        RasterFormat::Png,
        &png_bytes(1, 1, png::ColorType::GrayscaleAlpha, &[0x30, 0x7f]),
    )
    .expect("gray-alpha");
    assert_eq!(img.rgba, vec![0x30, 0x30, 0x30, 0x7f]);

    // RGB (3ch) -> opaque.
    let img = decode_raster(
        RasterFormat::Png,
        &png_bytes(1, 1, png::ColorType::Rgb, &[10, 20, 30]),
    )
    .expect("rgb");
    assert_eq!(img.rgba, vec![10, 20, 30, 255]);

    // RGBA (4ch) -> passthrough.
    let img = decode_raster(
        RasterFormat::Png,
        &png_bytes(1, 1, png::ColorType::Rgba, &[10, 20, 30, 40]),
    )
    .expect("rgba");
    assert_eq!(img.rgba, vec![10, 20, 30, 40]);
}

#[test]
fn png_indexed_is_expanded_to_rgb() {
    // A paletted PNG: EXPAND must turn it into RGB samples, so the
    // channel-count path never sees an indexed type.
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, 1, 1);
    encoder.set_color(png::ColorType::Indexed);
    encoder.set_depth(png::BitDepth::Eight);
    encoder.set_palette(vec![255, 0, 0]);
    let mut writer = encoder.write_header().expect("header");
    writer.write_image_data(&[0]).expect("data");
    writer.finish().expect("finish");
    let img = decode_raster(RasterFormat::Png, &out).expect("indexed");
    assert_eq!(img.rgba, vec![255, 0, 0, 255]);
}

#[test]
fn decodes_jpeg_to_opaque_rgba() {
    let img = decode_raster(RasterFormat::Jpeg, &jpeg_bytes()).expect("jpeg");
    assert_eq!((img.width, img.height), (4, 3));
    assert_eq!(img.rgba.len(), 4 * 3 * 4);
    // Forced-RGB decode is always opaque.
    assert!(img.rgba.as_chunks::<4>().0.iter().all(|px| px[3] == 255));
    // Solid warm fill: red dominates the (lossy) output.
    let first = &img.rgba[0..3];
    assert!(first[0] > first[2], "expected reddish pixel: {first:?}");
}

fn gif_bytes() -> Vec<u8> {
    // 2x1: one red pixel, one green, via the palette.
    let mut out = Vec::new();
    {
        let palette = [255, 0, 0, 0, 255, 0];
        let mut encoder = gif::Encoder::new(&mut out, 2, 1, &palette).expect("gif encoder");
        let frame = gif::Frame {
            width: 2,
            height: 1,
            buffer: std::borrow::Cow::Borrowed(&[0, 1]),
            ..Default::default()
        };
        encoder.write_frame(&frame).expect("gif frame");
    }
    out
}

#[test]
fn decodes_gif_first_frame_to_rgba() {
    let img = decode_raster(RasterFormat::Gif, &gif_bytes()).expect("gif");
    assert_eq!((img.width, img.height), (2, 1));
    assert_eq!(&img.rgba[0..4], &[255, 0, 0, 255]);
    assert_eq!(&img.rgba[4..8], &[0, 255, 0, 255]);
}

fn webp_bytes(color: image_webp::ColorType, data: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    let encoder = image_webp::WebPEncoder::new(Cursor::new(&mut out));
    encoder.encode(data, 2, 1, color).expect("webp encode");
    out
}

#[test]
fn decodes_webp_rgb_and_rgba() {
    // Opaque (RGB) path.
    let img = decode_raster(
        RasterFormat::Webp,
        &webp_bytes(image_webp::ColorType::Rgb8, &[10, 20, 30, 40, 50, 60]),
    )
    .expect("webp rgb");
    assert_eq!((img.width, img.height), (2, 1));
    assert_eq!(&img.rgba[0..4], &[10, 20, 30, 255]);

    // Alpha path.
    let img = decode_raster(
        RasterFormat::Webp,
        &webp_bytes(
            image_webp::ColorType::Rgba8,
            &[10, 20, 30, 128, 0, 0, 0, 255],
        ),
    )
    .expect("webp rgba");
    assert_eq!(&img.rgba[0..4], &[10, 20, 30, 128]);
}

#[test]
fn every_format_rejects_junk() {
    for format in [
        RasterFormat::Png,
        RasterFormat::Jpeg,
        RasterFormat::Gif,
        RasterFormat::Webp,
    ] {
        assert!(matches!(
            decode_raster(format, b"not an image at all"),
            Err(ImageError::Bad(_))
        ));
    }
}

#[test]
fn codec_err_wraps_any_display() {
    let err = codec_err("boom");
    assert!(matches!(err, ImageError::Bad(msg) if msg == "boom"));
}

#[test]
fn expand_rejects_bad_channel_counts() {
    assert!(matches!(
        expand_to_rgba(vec![1, 2, 3, 4, 5], 0),
        Err(ImageError::Bad(_))
    ));
    assert!(matches!(
        expand_to_rgba(vec![1, 2, 3, 4, 5], 5),
        Err(ImageError::Bad(_))
    ));
}

#[test]
fn a_codec_message_is_bounded_before_it_becomes_an_engine_error() {
    // `codec_err` is the ONE place a third-party decoder's text enters an
    // engine error, and that text is derived from bytes the document chose.
    // Four codecs route through it, so bounding it here is what keeps any of
    // them from writing an unbounded — or escape-bearing — message into the
    // single `detail` arg it ends up composed into.
    let hostile = format!("\u{1b}[2J{}", "q".repeat(10_000));
    let ImageError::Bad(message) = codec_err(hostile) else {
        panic!("codec errors map to ImageError::Bad");
    };
    assert!(
        !message.chars().any(char::is_control),
        "a codec message carried a control character: {message:?}"
    );
    assert_eq!(
        message.chars().count(),
        shojiku_diagnostics::MAX_INLINE_ECHO + 1,
        "80 characters plus the truncation marker"
    );
}

#[test]
fn a_gif_frame_extending_beyond_the_logical_screen_is_not_decoded() {
    // Loading refuses this GIF first (`check_gif_first_frame`);
    // `decode_raster` called without that check refuses it too.
    let bytes = crate::raster::test_support::gif_with_frame((1, 1), (0, 0, 100, 100));
    assert!(matches!(
        decode_raster(RasterFormat::Gif, &bytes),
        Err(ImageError::Bad(_))
    ));
}

#[test]
fn a_jpeg_that_gives_its_height_after_the_pixels_is_decoded_at_that_height() {
    let whole = decode_raster(RasterFormat::Jpeg, &jpeg_bytes()).expect("jpeg");
    // The height in the header is 0, and a DNL marker before the end says 3.
    let mut bytes = jpeg_of(4, 0);
    let end = bytes.len() - 2;
    bytes.splice(end..end, [0xFF, 0xDC, 0, 4, 0, 3]);
    let image = decode_raster(RasterFormat::Jpeg, &bytes).expect("jpeg");
    assert_eq!(image, whole);
}

#[test]
fn a_buffer_of_pixels_the_allocator_refuses_is_an_error() {
    assert_eq!(zeroed(3).expect("three bytes"), [0, 0, 0]);
    let err = zeroed(usize::MAX).expect_err("no such buffer");
    assert!(matches!(err, ImageError::Allocation { bytes: usize::MAX }));
    assert_eq!(
        err.to_string(),
        format!(
            "the decoded image ({} bytes) could not be allocated",
            usize::MAX
        )
    );
}

/// Why `decode_raster` does not read these bytes.
fn refusal(format: RasterFormat, bytes: &[u8]) -> String {
    decode_raster(format, bytes)
        .expect_err("no image")
        .to_string()
}

#[test]
fn an_indexed_png_has_a_palette_of_whole_colors() {
    for colors in [1, 2, 256] {
        let palette = [10, 20, 30].repeat(colors);
        let image = decode_raster(RasterFormat::Png, &indexed_png(Some(&palette))).expect("png");
        assert_eq!(image.rgba, [10, 20, 30, 255, 10, 20, 30, 255], "{colors}");
    }
    let refused =
        "unsupported or malformed image data: the palette of the PNG is missing or damaged";
    assert_eq!(refusal(RasterFormat::Png, &indexed_png(None)), refused);
    for length in [4, 5, 767] {
        let palette = vec![0; length];
        let png = indexed_png(Some(&palette));
        assert_eq!(refusal(RasterFormat::Png, &png), refused, "{length}");
    }
}

#[test]
fn a_png_over_the_memory_its_decoder_allows_is_refused_as_such() {
    let png = png_start(16_777_217, 1, png::ColorType::Rgba);
    assert_eq!(
        refusal(RasterFormat::Png, &png),
        "unsupported or malformed image data: the image needs more memory than the PNG decoder allows"
    );
}

#[test]
fn an_animated_webp_with_an_alpha_chunk_has_a_first_frame_of_the_size_of_its_pixels() {
    let lossy = webp_chunk(b"VP8 ", &webp_lossy());
    let file = |width, height| {
        let frame = webp_frame((0, 0), (width, height), &[webp_alpha(), lossy.clone()]);
        webp_animation(4, 4, frame)
    };
    let image = decode_raster(RasterFormat::Webp, &file(3, 2)).expect("webp");
    assert_eq!((image.width, image.height), (4, 4));
    for (width, height) in [(2, 2), (4, 2), (3, 1), (3, 3)] {
        assert_eq!(
            refusal(RasterFormat::Webp, &file(width, height)),
            "unsupported or malformed image data: the first frame of the WebP is not the size of its pixels",
            "{width}x{height}"
        );
    }
}

#[test]
fn a_still_webp_is_read_whatever_an_animation_frame_in_it_says() {
    let pixels = webp_chunk(b"VP8L", &webp_lossless(3, 2));
    let lossy = webp_chunk(b"VP8 ", &webp_lossy());
    let frame = webp_frame((0, 0), (2, 2), &[webp_alpha(), lossy]);
    let file = webp_file(&[webp_header(0, 3, 2), pixels, frame]);
    let image = decode_raster(RasterFormat::Webp, &file).expect("webp");
    assert_eq!(image.rgba, [10, 20, 30, 255].repeat(6));
}

/// Why an extended WebP of this size and these chunks is not decoded.
fn webp_refusal(flags: u8, (width, height): (u32, u32), chunks: &[Vec<u8>]) -> String {
    let file = [&[webp_header(flags, width, height)], chunks].concat();
    refusal(RasterFormat::Webp, &webp_file(&file))
}

const LARGER_THAN_CANVAS: &str =
    "unsupported or malformed image data: a frame of the WebP is larger than its canvas";

#[test]
fn a_webp_with_a_lossy_frame_larger_than_its_canvas_is_refused_before_its_pixels_are_read() {
    // A frame of 3 x 2 px that ends with its header. Read, it would be an
    // error of the decoder.
    let start = webp_chunk(b"VP8 ", &webp_lossy()[..10]);
    for canvas in [(2, 2), (3, 1), (2, 40), (40, 1), (1, 1)] {
        let still = webp_refusal(0, canvas, std::slice::from_ref(&start));
        assert_eq!(still, LARGER_THAN_CANVAS, "{canvas:?}");
        let animation = webp_chunk(b"ANIM", &[0; 6]);
        let frame = webp_frame((0, 0), canvas, std::slice::from_ref(&start));
        let animated = webp_refusal(2, canvas, &[animation, frame]);
        assert_eq!(animated, LARGER_THAN_CANVAS, "{canvas:?}");
    }
    for canvas in [(3, 2), (4, 3)] {
        assert_eq!(
            webp_refusal(0, canvas, std::slice::from_ref(&start)),
            "unsupported or malformed image data: IO Error: failed to fill whole buffer",
            "{canvas:?}"
        );
    }
}

#[test]
fn the_metadata_of_a_webp_holds_no_lossy_frame_larger_than_its_canvas() {
    let file = |width, height| {
        let pixels = webp_chunk(b"VP8L", &webp_lossless(width, height));
        // At an odd place in the file.
        let other = [vec![0], webp_chunk(b"VP8 ", &webp_lossy())].concat();
        let chunks = [
            webp_header(8, width, height),
            pixels,
            webp_chunk(b"EXIF", &other),
        ];
        webp_file(&chunks)
    };
    let image = decode_raster(RasterFormat::Webp, &file(3, 2)).expect("webp");
    assert_eq!(image.rgba, [10, 20, 30, 255].repeat(6));
    assert_eq!(refusal(RasterFormat::Webp, &file(2, 2)), LARGER_THAN_CANVAS);
}

#[test]
fn a_lossless_frame_of_another_size_than_the_file_is_left_to_the_decoder() {
    let pixels = webp_chunk(b"VP8L", &webp_lossless(3, 2));
    assert_eq!(
        webp_refusal(0, (2, 2), &[pixels]),
        "unsupported or malformed image data: Inconsistent image sizes"
    );
}
