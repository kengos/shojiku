//! What the decoders say of an image, from `prepare` to the PDF and to the
//! preview. An image an encoder writes is drawn by both. One its decoder does
//! not read is an error when the template names it, and when the params do, a
//! warning and a document that both back ends draw without it.
//!
//! The files in `images/` are 12 x 8 px and written by the encoders people
//! use: the WebPs by libwebp 1.6.0 and the JPEGs by libjpeg-turbo 3.2.0, both
//! through Pillow; the PNGs by libpng and `plain.gif` and `interlaced.gif` by
//! ImageMagick 6.9.12; the animated PNG and the other GIFs by FFmpeg 6.1.1.

use super::*;
use crate::limits::Limits;
use crate::preview::preview_pages;
use crate::test_support::{ja_fonts, png_start, run_injected, wire};
use serde_json::{Value, json};
use shojiku_layout::LayoutItem;
use shojiku_render_pdf::render_pdf;
use shojiku_render_png::RenderPngError;
use std::collections::BTreeMap;

/// A list of files of `images/`, each with its name.
macro_rules! images {
    ($($name:literal),* $(,)?) => {
        [$(($name, include_bytes!(concat!("codec_tests/images/", $name)).as_slice())),*]
    };
}

const LOSSY: &[u8] = include_bytes!("codec_tests/images/lossy.webp");
const LOSSLESS: &[u8] = include_bytes!("codec_tests/images/lossless.webp");
const ANIMATED: &[u8] = include_bytes!("codec_tests/images/animated-lossy.webp");
const ANIMATED_ALPHA: &[u8] = include_bytes!("codec_tests/images/animated-lossy-alpha.webp");
const GIF: &[u8] = include_bytes!("codec_tests/images/plain.gif");

/// Prepares a body of one image, the injected file `image`, its source the
/// YAML line `source`.
fn one_image(source: &str, file: &[u8]) -> Result<Prepared, Diagnostics> {
    let template = format!(
        "page: {{ margin: 0 }}\nsections:\n  body:\n    type: flow\n    \
         box: {{ x: 0, y: 0, w: 500, h: 700 }}\n    items:\n      - type: image\n        \
         box: {{ w: 100, h: 100 }}\n        {source}\n"
    );
    let files = BTreeMap::from([("image".to_string(), file.to_vec())]);
    run_injected(
        &template,
        r#"{ "pic": "image" }"#,
        &files,
        &Limits::default(),
    )
}

fn in_template(file: &[u8]) -> Result<Prepared, Diagnostics> {
    one_image("src: image", file)
}

fn in_params(file: &[u8]) -> Result<Prepared, Diagnostics> {
    one_image("data: { key: pic }", file)
}

fn images(prepared: &Prepared) -> usize {
    let items = prepared.document.pages.iter().flat_map(|page| &page.items);
    items
        .filter(|item| matches!(item, LayoutItem::Image(_)))
        .count()
}

/// `file` is loaded from the template and from the params, and nothing is
/// reported.
fn assert_loaded(name: &str, file: &[u8]) -> Prepared {
    let named = in_template(file).expect(name);
    assert_eq!(
        (images(&named), wire(&named.diagnostics)),
        (1, json!([])),
        "{name}"
    );
    let bound = in_params(file).expect(name);
    assert_eq!(
        (images(&bound), wire(&bound.diagnostics)),
        (1, json!([])),
        "{name}"
    );
    bound
}

/// Whether the PDF of the document holds an image.
fn pdf_has_image(name: &str, prepared: &Prepared) -> bool {
    let pdf = render_pdf(&prepared.document, ja_fonts(), &prepared.assets).expect(name);
    assert!(pdf.starts_with(b"%PDF"), "{name}");
    let object = b"/Subtype/Image";
    pdf.windows(object.len()).any(|bytes| bytes == object)
}

fn preview(prepared: &Prepared) -> Result<Vec<Vec<u8>>, RenderPngError> {
    preview_pages(prepared, ja_fonts(), 0.25)
}

/// `file` is loaded, and drawn by both back ends.
fn assert_drawn(name: &str, file: &[u8]) {
    let prepared = assert_loaded(name, file);
    assert!(pdf_has_image(name, &prepared), "{name}");
    let blank = in_params(b"not an image").expect("the image is skipped");
    let blank = preview(&blank).expect("a blank page");
    assert_ne!(preview(&prepared).expect(name), blank, "{name}");
}

fn diagnostic(severity: &str, code: &str, detail: &str) -> Value {
    json!({
        "severity": severity,
        "code": code,
        "category": "asset",
        "message": detail,
        "path": "sections.body.items[0]",
        "args": { "detail": detail },
    })
}

/// `file` is refused with `reason`, and both back ends draw the document whose
/// params name it without it.
fn assert_refused(name: &str, file: &[u8], reason: &str) {
    let detail = format!("asset `image`: unsupported or malformed image data: {reason}");
    let refused = in_template(file).expect_err(name);
    assert_eq!(
        wire(&refused),
        json!([diagnostic("error", "invalid_image_asset", &detail)]),
        "{name}"
    );
    let skipped = in_params(file).expect(name);
    assert_eq!(
        wire(&skipped.diagnostics),
        json!([
            diagnostic("warning", "invalid_image_data", &detail),
            {
                "severity": "warning",
                "code": "missing_asset",
                "category": "asset",
                "message": "image asset `dyn:pic` was not loaded; item skipped",
                "path": "sections.body.items[0]",
                "args": { "key": "dyn:pic" },
            },
        ]),
        "{name}"
    );
    assert_eq!(images(&skipped), 0, "{name}");
    assert!(!pdf_has_image(name, &skipped), "{name}");
    preview(&skipped).expect(name);
}

/// `file` with these bytes at `at`.
fn with(file: &[u8], at: usize, bytes: &[u8]) -> Vec<u8> {
    let mut out = file.to_vec();
    out[at..at + bytes.len()].copy_from_slice(bytes);
    out
}

/// A gray JPEG of this size: every table it needs, and one byte of pixels.
fn jpeg(width: u16, height: u16) -> Vec<u8> {
    jpeg_of(1, 1, width, height)
}

/// [`jpeg`] with this many components in its header, and this many scans, each
/// of the first of them.
fn jpeg_of(components: u8, scans: usize, width: u16, height: u16) -> Vec<u8> {
    let mut out = vec![0xFF, 0xD8, 0xFF, 0xDB, 0, 0x43, 0];
    out.extend([1; 64]);
    out.extend([0xFF, 0xC0, 0, 8 + 3 * components, 8]);
    out.extend(height.to_be_bytes());
    out.extend(width.to_be_bytes());
    out.push(components);
    for component in 1..=components {
        out.extend([component, 0x11, 0]);
    }
    // A DC and an AC table of one code each.
    for table in [0, 0x10] {
        out.extend([0xFF, 0xC4, 0, 0x14, table, 1]);
        out.extend([0; 16]);
    }
    out.extend([0xFF, 0xDA, 0, 8, 1, 1, 0, 0, 0x3F, 0, 0].repeat(scans));
    out.extend([0xFF, 0xD9]);
    out
}

/// A GIF of this size up to the first byte of its pixels.
fn gif_start(width: u16, height: u16) -> Vec<u8> {
    let size = [width.to_le_bytes(), height.to_le_bytes()].concat();
    let mut out = b"GIF89a".to_vec();
    out.extend(&size);
    out.extend([0x80, 0, 0, 0, 0, 0, 255, 255, 255, 0x2C, 0, 0, 0, 0]);
    out.extend(&size);
    out.extend([0, 2, 1]);
    out
}

/// An extended WebP with these flags that says it is `width` x 8 px, of these
/// chunks.
fn webp(flags: u8, width: u8, chunks: &[&[u8]]) -> Vec<u8> {
    let mut out = b"WEBPVP8X\x0a\0\0\0".to_vec();
    out.extend([flags, 0, 0, 0, width - 1, 0, 0, 7, 0, 0]);
    out.extend(chunks.concat());
    let length = (out.len() as u32).to_le_bytes();
    [&b"RIFF"[..], &length, &out].concat()
}

/// A WebP whose color profile, its last chunk, has 4 bytes and says it has
/// `length`.
fn webp_with_profile(length: u8) -> Vec<u8> {
    let profile = [b'I', b'C', b'C', b'P', length, 0, 0, 0, 0, 0, 0, 0];
    webp(0x20, 12, &[&LOSSY[12..], &profile])
}

/// A still WebP with an alpha chunk only inside its `EXIF` chunk. The chunk in
/// its animation frame says that it ends there.
fn webp_with_alpha_in_another_chunk() -> Vec<u8> {
    let frame = [&b"ANMF\x18\0\0\0"[..], &[0; 16], b"ABCD\x08\0\0\0"].concat();
    let alpha = [&b"EXIF\x6a\0\0\0ALPH\x61\0\0\0\0"[..], &[255; 97]].concat();
    webp(0x10, 12, &[&LOSSY[12..], &frame, &alpha])
}

#[test]
fn every_image_an_encoder_writes_is_drawn() {
    let written = images![
        "gray.png",
        "gray-alpha.png",
        "rgb.png",
        "rgba.png",
        "rgb-16.png",
        "rgba-16.png",
        "rgba-interlaced.png",
        "indexed-1.png",
        "indexed-2.png",
        "indexed-4.png",
        "indexed-8.png",
        "indexed-transparent.png",
        "animated.png",
        "plain.gif",
        "interlaced.gif",
        "transparent.gif",
        "animated.gif",
        "local-palette.gif",
        "lossy.webp",
        "lossless.webp",
        "lossy-alpha.webp",
        "lossless-alpha.webp",
        "lossy-profile.webp",
        "animated-lossy.webp",
        "animated-lossless.webp",
        "animated-lossy-alpha.webp",
        "gray.jpg",
        "ycbcr.jpg",
        "cmyk.jpg",
        "progressive.jpg",
    ];
    for (name, file) in written {
        assert_drawn(name, file);
    }
}

#[test]
fn an_image_at_the_edge_of_what_its_decoder_reads_is_drawn() {
    assert_drawn("a JPEG of 16,384 px a side", &jpeg(16_384, 10));
    assert_drawn("a JPEG of three components", &jpeg_of(3, 1, 4, 3));
    assert_drawn("a profile that ends with the file", &webp_with_profile(4));
}

#[test]
fn a_png_with_a_row_of_64_mib_is_loaded() {
    assert_loaded("64 MiB", &png_start(16_777_216, 1, 6));
}

#[test]
fn an_image_larger_than_its_decoder_reads_is_left_out() {
    assert_refused(
        "a JPEG side",
        &jpeg(20_000, 10),
        "the image is 20000x10px, more than the JPEG decoder reads",
    );
    assert_refused(
        "the pixels of a GIF",
        &gif_start(5_000, 2_501),
        "the image is 5000x2501px, more than the GIF decoder reads",
    );
    assert_refused(
        "a row of a PNG",
        &png_start(16_777_217, 1, 6),
        "the image needs more memory than the PNG decoder allows",
    );
}

#[test]
fn a_png_or_a_jpeg_with_a_header_its_decoder_does_not_read_is_left_out() {
    // The last byte of the checksum of the header.
    let mut png = png_start(2, 1, 0);
    png[32] ^= 1;
    assert_refused(
        "a PNG checksum",
        &png,
        "CRC error: expected 0xd1492057 have 0xd1492056 while decoding ChunkType { type: …",
    );
    assert_refused(
        "an indexed PNG without a palette",
        &png_start(2, 1, 3),
        "the palette of the PNG is missing or damaged",
    );
    // The scan is its header of 10 bytes, a byte of pixels and the end marker.
    let whole = jpeg(4, 3);
    assert_refused(
        "a JPEG that ends before its first scan",
        &whole[..whole.len() - 13],
        "I/O errors Not enough bytes, expected 1 but found 0",
    );
    assert_refused(
        "a JPEG of two components",
        &jpeg_of(2, 1, 4, 3),
        "the JPEG has a number of color components that is not read",
    );
}

#[test]
fn a_gif_its_decoder_does_not_read_is_left_out() {
    assert_refused(
        "a GIF that ends in its palette",
        &GIF[..100],
        "Unexpected End of File",
    );
    assert_refused(
        "a GIF that ends in its pixels",
        &GIF[..GIF.len() - 40],
        "Unexpected End of File",
    );
    // A code that the table does not hold yet, near the start of the pixels.
    let pixels = GIF.len() - 60;
    assert_refused(
        "a GIF with damaged pixels",
        &with(GIF, pixels, &[255; 8]),
        "invalid code in LZW stream",
    );
}

#[test]
fn a_webp_its_decoder_does_not_read_is_left_out() {
    let max = u32::MAX.to_le_bytes();
    let larger = "a frame of the WebP is larger than its canvas";
    // The header of a lossy frame of 13 x 8 px, and no pixels.
    let wide = with(&LOSSY[12..30], 14, &[13]);
    let cases: [(&str, Vec<u8>, &str); 15] = [
        (
            "a lossy one that ends in its pixels",
            LOSSY[..60].to_vec(),
            "Corrupt bitstream",
        ),
        (
            "a lossless one that ends in its pixels",
            LOSSLESS[..40].to_vec(),
            "Corrupt bitstream",
        ),
        (
            "damaged lossless pixels",
            with(LOSSLESS, 25, &[255; 8]),
            "Invalid color cache bits: 15",
        ),
        (
            "lossy pixels shorter than their header",
            with(LOSSY, 16, &[9, 0]),
            "IO Error: failed to fill whole buffer",
        ),
        (
            "lossless pixels shorter than their header",
            with(LOSSLESS, 16, &[4, 0]),
            "Corrupt bitstream",
        ),
        (
            "pixels of another size than the file",
            webp(0, 13, &[&LOSSY[12..]]),
            "Inconsistent image sizes",
        ),
        (
            "a frame wider than its canvas",
            webp(0, 12, &[&wide]),
            larger,
        ),
        (
            "metadata that holds a frame wider than the canvas",
            webp(8, 12, &[&LOSSY[12..], b"EXIF\x12\0\0\0", &wide]),
            larger,
        ),
        // The canvas of the file: its width less 1 is at byte 24.
        (
            "an animation whose frame is wider than its canvas",
            with(ANIMATED, 24, &[10]),
            larger,
        ),
        (
            "no alpha chunk",
            webp(0x10, 12, &[&LOSSY[12..]]),
            "An expected chunk was missing",
        ),
        (
            "an alpha chunk that is a part of another",
            webp_with_alpha_in_another_chunk(),
            "An expected chunk was missing",
        ),
        (
            "a profile that does not end within the file",
            webp_with_profile(5),
            "the color profile of the WebP does not end within the file",
        ),
        // The first frame starts at byte 52: its width less 1 is at 58, its
        // first chunk at 68.
        (
            "a frame of another size than its pixels",
            with(ANIMATED, 58, &[10]),
            "Inconsistent image sizes",
        ),
        (
            "a frame with alpha of another size than its pixels",
            with(ANIMATED_ALPHA, 58, &[10]),
            "the first frame of the WebP is not the size of its pixels",
        ),
        (
            "a frame shorter than its chunk",
            with(&with(ANIMATED, 48, &max), 72, &max),
            "Invalid Chunk header: [56, 50, 38, 20]",
        ),
    ];
    for (name, file, reason) in &cases {
        assert_refused(name, file, reason);
    }
}

#[test]
fn a_jpeg_of_more_than_100_scans_is_in_the_pdf_and_its_preview_is_an_error() {
    let prepared = assert_loaded("101 scans", &jpeg_of(3, 101, 4, 3));
    assert!(pdf_has_image("101 scans", &prepared));
    let err = preview(&prepared).expect_err("no preview");
    assert_eq!(
        err.to_string(),
        "image asset `dyn:pic` could not be decoded: unsupported or malformed image data: \
         \"Too many scans, exceeded limit of 100\""
    );
}

/// Prepares a table of one image column under this `maxCellImages`: a row for
/// each of `rows`, its image a value of the params.
fn image_rows(limit: u64, files: &[(&str, Vec<u8>)], rows: &[Value]) -> Prepared {
    let template = "page: { margin: 0 }\nsections:\n  body:\n    type: flow\n    \
         box: { x: 0, y: 0, w: 500, h: 700 }\n    items:\n      - type: table\n        \
         data: { key: rows }\n        columns:\n          \
         - { data: { key: img }, type: image, width: 10 }\n";
    let rows: Vec<Value> = rows.iter().map(|img| json!({ "img": img })).collect();
    let files = files
        .iter()
        .map(|(name, file)| (name.to_string(), file.clone()));
    run_injected(
        template,
        &json!({ "rows": rows }).to_string(),
        &files.collect(),
        &Limits::from_pairs([("maxCellImages", limit)]).expect("limits"),
    )
    .expect("prepare")
}

/// Exactly these diagnostics and `drawn` images, and both back ends draw the
/// document.
fn assert_rows(prepared: &Prepared, diagnostics: &[Value], drawn: usize) {
    assert_eq!(wire(&prepared.diagnostics), json!(diagnostics));
    assert_eq!(images(prepared), drawn);
    assert_eq!(pdf_has_image("the table", prepared), drawn > 0);
    preview(prepared).expect("the table");
}

fn unusable(detail: &str) -> Value {
    diagnostic("warning", "invalid_image_data", detail)
}

fn capped(max: f64) -> Value {
    json!({
        "severity": "warning",
        "code": "cell_image_assets_capped",
        "category": "limits",
        "message": format!("per-element cell images exceed the {max} cap; the rest are skipped"),
        "path": "sections.body.items[0]",
        "args": { "max": max, "setting": "maxCellImages" },
    })
}

fn missing(row: usize) -> Value {
    let key = format!("dyn:rows[{row}].img");
    json!({
        "severity": "warning",
        "code": "missing_asset",
        "category": "asset",
        "message": format!("image asset `{key}` was not loaded; item skipped"),
        "path": "sections.body.items[0].columns[0]",
        "args": { "key": key },
    })
}

/// Two WebPs their decoder refuses, each for its own reason, and one it reads.
fn webps() -> [(&'static str, Vec<u8>); 3] {
    [
        ("bad-1", LOSSY[..60].to_vec()),
        ("bad-2", with(LOSSY, 16, &[9, 0])),
        ("good", LOSSY.to_vec()),
    ]
}

const BAD_WEBP_1: &str = "asset `bad-1`: unsupported or malformed image data: Corrupt bitstream";
const BAD_WEBP_2: &str = "asset `bad-2`: unsupported or malformed image data: \
     IO Error: failed to fill whole buffer";

#[test]
fn webps_their_decoder_refuses_count_toward_the_limit() {
    let rows = [json!("bad-1"), json!("bad-2"), json!("good")];
    assert_rows(
        &image_rows(2, &webps(), &rows),
        &[
            unusable(BAD_WEBP_1),
            unusable(BAD_WEBP_2),
            capped(2.0),
            missing(0),
            missing(1),
            missing(2),
        ],
        0,
    );
}

#[test]
fn gifs_their_decoder_refuses_count_toward_the_limit() {
    let rows = [json!("bad-1"), json!("bad-2"), json!("good")];
    let gifs = [
        ("bad-1", GIF[..GIF.len() - 40].to_vec()),
        ("bad-2", with(GIF, GIF.len() - 60, &[255; 8])),
        ("good", GIF.to_vec()),
    ];
    assert_rows(
        &image_rows(2, &gifs, &rows),
        &[
            unusable("asset `bad-1`: unsupported or malformed image data: Unexpected End of File"),
            unusable(
                "asset `bad-2`: unsupported or malformed image data: invalid code in LZW stream",
            ),
            capped(2.0),
            missing(0),
            missing(1),
            missing(2),
        ],
        0,
    );
}

#[test]
fn a_png_and_a_jpeg_their_decoder_refuses_count_too() {
    // The last byte of the checksum of the header.
    let mut png = png_start(2, 1, 0);
    png[32] ^= 1;
    let files = [
        ("png", png),
        ("jpeg", jpeg_of(2, 1, 4, 3)),
        ("good", LOSSY.to_vec()),
    ];
    let cases = [
        (
            "png",
            "asset `png`: unsupported or malformed image data: CRC error: expected 0xd1492057 \
             have 0xd1492056 while decoding ChunkType { type: …",
        ),
        (
            "jpeg",
            "asset `jpeg`: unsupported or malformed image data: the JPEG has a number of color \
             components that is not read",
        ),
    ];
    for (name, detail) in cases {
        assert_rows(
            &image_rows(1, &files, &[json!(name), json!("good")]),
            &[unusable(detail), capped(1.0), missing(0), missing(1)],
            0,
        );
    }
}

#[test]
fn an_image_after_the_refused_ones_is_drawn_within_the_limit() {
    let rows = [json!("bad-1"), json!("bad-2"), json!("good")];
    assert_rows(
        &image_rows(3, &webps(), &rows),
        &[
            unusable(BAD_WEBP_1),
            unusable(BAD_WEBP_2),
            missing(0),
            missing(1),
        ],
        1,
    );
}

#[test]
fn a_refused_image_that_several_rows_name_counts_once() {
    let rows = [
        json!("bad-1"),
        json!("bad-1"),
        json!("bad-1"),
        json!("good"),
    ];
    assert_rows(
        &image_rows(2, &webps(), &rows),
        &[unusable(BAD_WEBP_1), missing(0), missing(1), missing(2)],
        1,
    );
}

#[test]
fn a_cell_image_refused_before_its_decoder_is_asked_does_not_count() {
    // The first frame starts after the header and the palette of the file:
    // its width is made one less than that of the screen.
    let frame = GIF
        .windows(9)
        .position(|b| b == [0x2C, 0, 0, 0, 0, 12, 0, 8, 0]);
    let files = [
        ("broken.svg", b"<svg".to_vec()),
        ("frame.gif", with(GIF, frame.expect("a frame") + 5, &[11])),
        // Larger than its decoder reads as well.
        ("large.gif", with(&gif_start(5_000, 2_501), 24, &[0x87])),
        ("good", LOSSY.to_vec()),
    ];
    let rows = [
        json!(""),
        json!("missing.png"),
        json!("data:text/plain,x"),
        json!("broken.svg"),
        json!("frame.gif"),
        json!("large.gif"),
        Value::Null,
        json!("good"),
    ];
    assert_rows(
        &image_rows(1, &files, &rows),
        &[
            unusable("asset ``: bundled asset `` was not injected"),
            unusable("asset `missing.png`: bundled asset `missing.png` was not injected"),
            unusable(
                "inline image: unsupported or malformed image data: only base64 data URIs are \
                 supported",
            ),
            unusable(
                "asset `broken.svg`: invalid svg: xml: the document does not have a root node",
            ),
            unusable(
                "asset `frame.gif`: unsupported or malformed image data: gif first frame (11x8 at \
                 0,0) differs from the 12x8 logical screen",
            ),
            unusable(
                "asset `large.gif`: unsupported or malformed image data: gif first frame \
                 (4999x2501 at 0,0) differs from the 5000x2501 logical screen",
            ),
            missing(0),
            missing(1),
            missing(2),
            missing(3),
            missing(4),
            missing(5),
            missing(6),
        ],
        1,
    );
}
