//! Unit tests for raster format sniffing, the header-only checks of an image's
//! size, and the question whether its decoder reads it.

use super::test_support::{
    WEBP_LOSSY_SCALED_HEIGHT, gif_start, gif_with_frame, indexed_png, jpeg_of, jpeg_of_components,
    jpeg_of_two_sizes, png_start, png_start_of_depth, tiny_png, webp_chunk, webp_file, webp_header,
    webp_lossless,
};
use super::*;
use crate::limits::with;

/// The limits with this cap on the pixels of a raster.
fn pixels(max: u64) -> ImageLimits {
    with("maxImagePixels", max)
}

#[test]
fn sniffs_magic_bytes() {
    assert_eq!(sniff(&tiny_png(1, 1)), Some(RasterFormat::Png));
    assert_eq!(sniff(&[0xFF, 0xD8, 0xFF, 0xE0]), Some(RasterFormat::Jpeg));
    assert_eq!(sniff(b"GIF87a rest"), Some(RasterFormat::Gif));
    assert_eq!(sniff(b"GIF89a rest"), Some(RasterFormat::Gif));
    assert_eq!(
        sniff(b"RIFF\x00\x00\x00\x00WEBPVP8 "),
        Some(RasterFormat::Webp)
    );
    assert_eq!(sniff(b"plain text"), None);
    assert_eq!(sniff(b""), None);
}

#[test]
fn reads_dimensions_from_header() {
    let png = tiny_png(3, 2);
    assert_eq!(
        checked_dimensions(&png, &pixels(1000)).expect("dims"),
        (3, 2)
    );
}

#[test]
fn enforces_pixel_cap() {
    let png = tiny_png(10, 10);
    assert!(matches!(
        checked_dimensions(&png, &pixels(99)),
        Err(ImageError::TooManyPixels {
            width: 10,
            height: 10,
            cap: 99
        })
    ));
}

#[test]
fn rejects_undecodable_headers() {
    assert!(matches!(
        checked_dimensions(b"not an image", &pixels(1000)),
        Err(ImageError::Bad(_))
    ));
}

#[test]
fn rejects_zero_dimensions() {
    // A PNG header claiming 0x0 — imagesize reads the IHDR verbatim.
    let png = tiny_png(0, 0);
    assert!(matches!(
        checked_dimensions(&png, &pixels(1000)),
        Err(ImageError::Bad(msg)) if msg.contains("zero")
    ));
}

#[test]
fn a_gif_whose_first_frame_is_the_logical_screen_is_accepted() {
    check_gif_first_frame(&gif_with_frame((4, 3), (0, 0, 4, 3)))
        .expect("the frame fills the screen");
}

#[test]
fn a_gif_whose_first_frame_differs_from_the_logical_screen_is_refused() {
    // Larger, smaller, and offset in each direction.
    for (screen, frame) in [
        ((1, 1), (0, 0, 100, 100)),
        ((100, 100), (0, 0, 1, 1)),
        ((4, 4), (1, 0, 3, 4)),
        ((4, 4), (0, 1, 4, 3)),
    ] {
        let err = check_gif_first_frame(&gif_with_frame(screen, frame))
            .expect_err("a frame other than the screen is refused");
        assert!(
            matches!(&err, ImageError::Bad(m) if m.contains("differs from the")),
            "{screen:?} {frame:?}: {err}"
        );
    }
    let err =
        check_gif_first_frame(&gif_with_frame((1, 1), (0, 0, 100, 100))).expect_err("refused");
    assert_eq!(
        err.to_string(),
        "unsupported or malformed image data: gif first frame (100x100 at 0,0) differs from the 1x1 logical screen"
    );
}

#[test]
fn a_gif_without_a_readable_first_frame_is_refused() {
    // The header ends after the screen size, before the flags byte.
    assert!(matches!(
        check_gif_first_frame(b"GIF89a\x01\x00\x01\x00"),
        Err(ImageError::Bad(_))
    ));
    // A complete header and trailer with no frame between them: the gif
    // crate reports the trailer as an unexpected end of file, so the
    // refusal carries its text rather than "gif has no frames".
    let mut empty = Vec::new();
    {
        gif::Encoder::new(&mut empty, 1, 1, &[0, 0, 0]).expect("gif encoder");
    }
    assert!(matches!(
        check_gif_first_frame(&empty),
        Err(ImageError::Bad(m)) if m.contains("Unexpected End of File")
    ));
    // An unknown block where the first frame should start.
    let mut unknown = empty.clone();
    *unknown.last_mut().expect("the trailer byte") = 0x99;
    assert!(matches!(
        check_gif_first_frame(&unknown),
        Err(ImageError::Bad(_))
    ));
}

#[test]
fn checked_dimensions_reads_a_lossy_webp_size_without_the_scaling_bits_as_decode_raster_does() {
    // imagesize reads the height field whole (16386); the decoder and the
    // PDF backend read its low 14 bits (2).
    assert_eq!(
        checked_dimensions(&WEBP_LOSSY_SCALED_HEIGHT, &pixels(6)).expect("dims"),
        (3, 2)
    );
    let image = crate::decode_raster(RasterFormat::Webp, &WEBP_LOSSY_SCALED_HEIGHT)
        .expect("the WebP decodes");
    assert_eq!((image.width, image.height), (3, 2));
}

#[test]
fn a_webp_whose_chunk_headers_cannot_be_parsed_is_refused() {
    assert!(matches!(
        checked_dimensions(b"RIFF\x04\x00\x00\x00WEBPjunk", &pixels(1000)),
        Err(ImageError::Bad(msg)) if msg.starts_with("cannot read image dimensions: ")
    ));
}

/// What [`check_decodes`] says of an image, given the size its header
/// says.
fn codec_check(bytes: &[u8]) -> Result<(), String> {
    let size = checked_dimensions(bytes, &pixels(178_956_970)).expect("dims");
    let format = sniff(bytes).expect("a raster");
    check_decodes(format, bytes, size).map_err(|e| e.to_string())
}

fn bad(reason: &str) -> Result<(), String> {
    Err(format!("unsupported or malformed image data: {reason}"))
}

#[test]
fn a_jpeg_side_of_16384_px_is_read_and_one_px_more_is_refused() {
    assert_eq!(codec_check(&jpeg_of(16_384, 10)), Ok(()));
    assert_eq!(codec_check(&jpeg_of(10, 16_384)), Ok(()));
    assert_eq!(
        codec_check(&jpeg_of(16_385, 10)),
        bad("the image is 16385x10px, more than the JPEG decoder reads")
    );
    assert_eq!(
        codec_check(&jpeg_of(10, 16_385)),
        bad("the image is 10x16385px, more than the JPEG decoder reads")
    );
}

#[test]
fn a_gif_of_12500000_px_is_read_and_one_row_more_is_refused() {
    let largest = gif_with_frame((5_000, 2_500), (0, 0, 5_000, 2_500));
    assert_eq!(codec_check(&largest), Ok(()));
    assert_eq!(
        codec_check(&gif_start(5_000, 2_501)),
        bad("the image is 5000x2501px, more than the GIF decoder reads")
    );
}

#[test]
fn the_gif_limit_is_the_one_the_gif_decoder_has() {
    // The decoder compares the size before it reads the pixels, which both
    // images lack.
    let decode = |bytes: &[u8]| {
        crate::decode_raster(RasterFormat::Gif, bytes)
            .expect_err("no pixels")
            .to_string()
    };
    let limit = "unsupported or malformed image data: Out of Memory";
    assert_ne!(decode(&gif_start(5_000, 2_500)), limit);
    assert_eq!(decode(&gif_start(5_000, 2_501)), limit);
}

#[test]
fn a_png_row_of_64_mib_is_read_and_one_px_more_is_refused() {
    let rgba = png::ColorType::Rgba;
    assert_eq!(codec_check(&png_start(16_777_216, 1, rgba)), Ok(()));
    assert_eq!(
        codec_check(&png_start(16_777_217, 1, rgba)),
        bad("the image needs more memory than the PNG decoder allows")
    );
    // The same width with one byte a pixel.
    let gray = png::ColorType::Grayscale;
    assert_eq!(codec_check(&png_start(16_777_217, 1, gray)), Ok(()));
    // Half the width with twice the bytes: the PDF keeps 16-bit pixels.
    let deep = |width| png_start_of_depth(16, width, 1, rgba);
    assert_eq!(codec_check(&deep(8_388_608)), Ok(()));
    assert_eq!(
        codec_check(&deep(8_388_609)),
        bad("the image needs more memory than the PNG decoder allows")
    );
}

#[test]
fn a_header_the_decoder_cannot_read_is_refused_with_its_reason() {
    // A PNG that ends before its pixels, and a JPEG before its first scan.
    let png = tiny_png(2, 2);
    assert_eq!(codec_check(&png[..33]), bad("unexpected end of file"));
    let jpeg = jpeg_of(4, 3);
    let scan = jpeg
        .windows(2)
        .position(|w| w == [0xFF, 0xDA])
        .expect("a scan");
    assert_eq!(
        codec_check(&jpeg[..scan]),
        bad("I/O errors Not enough bytes, expected 1 but found 0")
    );
}

#[test]
fn a_jpeg_of_one_or_three_components_is_read_and_one_of_two_is_refused() {
    assert_eq!(codec_check(&jpeg_of_components(1)), Ok(()));
    assert_eq!(codec_check(&jpeg_of_components(3)), Ok(()));
    assert_eq!(
        codec_check(&jpeg_of_components(2)),
        bad("the JPEG has a number of color components that is not read")
    );
}

#[test]
fn a_jpeg_whose_size_its_decoder_reads_as_another_is_refused() {
    assert_eq!(codec_check(&jpeg_of_two_sizes((4, 3), (4, 3))), Ok(()));
    for other in [(5, 3), (4, 5)] {
        assert_eq!(
            codec_check(&jpeg_of_two_sizes((4, 3), other)),
            bad(&format!(
                "the image is {}x{}px, but the JPEG decoder reads 4x3px",
                other.0, other.1
            ))
        );
    }
}

#[test]
fn an_indexed_png_without_a_palette_of_whole_colors_is_refused() {
    for colors in [1, 2, 256] {
        let palette = vec![0; colors * 3];
        assert_eq!(codec_check(&indexed_png(Some(&palette))), Ok(()));
    }
    let refused = bad("the palette of the PNG is missing or damaged");
    assert_eq!(codec_check(&indexed_png(None)), refused);
    for length in [4, 5] {
        let palette = vec![0; length];
        assert_eq!(codec_check(&indexed_png(Some(&palette))), refused);
    }
}

#[test]
fn a_gif_without_a_color_table_or_with_an_unknown_code_size_is_refused() {
    let reason = |bytes: &[u8]| {
        check_gif_first_frame(bytes)
            .expect_err("refused")
            .to_string()
    };
    let mut gif = gif_start(4, 3);
    let code_size = gif.len() - 2;
    gif[code_size] = 12;
    assert_eq!(
        reason(&gif),
        "unsupported or malformed image data: invalid minimal code size"
    );
    gif[code_size] = 11;
    check_gif_first_frame(&gif).expect("the largest code size");
    // The flags byte says there is no global table, and its two colors go.
    gif[10] = 0;
    gif.drain(13..19);
    assert_eq!(
        reason(&gif),
        "unsupported or malformed image data: no color table available for current frame"
    );
}

#[test]
fn a_gif_or_a_webp_is_read_with_its_pixels() {
    let gif = gif_with_frame((4, 3), (0, 0, 4, 3));
    let webp = webp_file(&[webp_chunk(b"VP8L", &webp_lossless(4, 3))]);
    for whole in [&gif, &webp] {
        assert_eq!(codec_check(whole), Ok(()));
    }
    assert_eq!(codec_check(&gif_start(4, 3)), bad("Unexpected End of File"));
    assert_eq!(
        codec_check(&webp[..webp.len() - 4]),
        bad("Corrupt bitstream")
    );
}

#[test]
fn a_webp_color_profile_is_read_to_its_end() {
    let file = |length: u32| {
        let mut profile = webp_chunk(b"ICCP", &[0; 4]);
        profile[4..8].copy_from_slice(&length.to_le_bytes());
        let pixels = webp_chunk(b"VP8L", &webp_lossless(3, 2));
        webp_file(&[webp_header(0x20, 3, 2), pixels, profile])
    };
    assert_eq!(codec_check(&file(4)), Ok(()));
    // One byte past the end of the file, and more than the whole of it.
    for length in [5, 4_000] {
        assert_eq!(
            codec_check(&file(length)),
            bad("the color profile of the WebP does not end within the file")
        );
    }
}
