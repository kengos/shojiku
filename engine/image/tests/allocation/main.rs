//! What `decode_raster` does when the allocator refuses one of its buffers of
//! pixels: an error with the size of the buffer, and what loading an image,
//! which decodes a WebP too, does: a warning. The allocator of this binary
//! refuses the n-th request of [`LARGE`] bytes or more on the thread that asks
//! it to; a buffer whose refusal is not handled ends the process, and so the
//! test. The pixels of a GIF are in the gif crate's own buffer, so there is
//! none here.

use shojiku_core::parse_template;
use shojiku_image::{
    AssetPolicy, ImageError, ImageLimits, RasterFormat, RgbaImage, decode_raster,
    prepare_assets_injected,
};
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::collections::BTreeMap;

/// The gray pixels of an image of 1,000 x 1,000 px.
const LARGE: usize = 1_000_000;

thread_local! {
    /// Whether requests count: only inside [`refusing`].
    static COUNTING: Cell<bool> = const { Cell::new(false) };
    /// The large requests made so far.
    static MADE: Cell<usize> = const { Cell::new(0) };
    /// The large request to refuse, counted from 1; 0 refuses none.
    static REFUSED: Cell<usize> = const { Cell::new(0) };
}

struct Refusing;

// SAFETY: every request goes to the system allocator unchanged, or is refused
// with the null pointer the trait allows. The cells hold no heap memory.
unsafe impl GlobalAlloc for Refusing {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        if COUNTING.get() && layout.size() >= LARGE {
            MADE.set(MADE.get() + 1);
            if MADE.get() == REFUSED.get() {
                return std::ptr::null_mut();
            }
        }
        // SAFETY: the caller's contract is the one `System` asks for.
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        // SAFETY: `ptr` came from `System.alloc` with this layout.
        unsafe { System.dealloc(ptr, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: Refusing = Refusing;

/// Decodes `bytes` with the `refused`-th large request refused, and returns
/// the result with the number of such requests.
fn refusing(
    format: RasterFormat,
    bytes: &[u8],
    refused: usize,
) -> (Result<RgbaImage, ImageError>, usize) {
    counting(refused, || decode_raster(format, bytes))
}

/// Runs `work` with the `refused`-th large request refused, and returns its
/// result with the number of such requests.
fn counting<T>(refused: usize, work: impl FnOnce() -> T) -> (T, usize) {
    MADE.set(0);
    REFUSED.set(refused);
    COUNTING.set(true);
    let result = work();
    COUNTING.set(false);
    (result, MADE.get())
}

/// The sizes of the refused buffers of an image that decodes, in the order
/// they are asked for.
fn refused_sizes(format: RasterFormat, bytes: &[u8]) -> Vec<usize> {
    let (decoded, requests) = refusing(format, bytes, 0);
    let image = decoded.expect("nothing is refused");
    assert_eq!((image.width, image.height), (1_000, 1_000));
    let refusals = (1..=requests).map(|refused| {
        let (result, _) = refusing(format, bytes, refused);
        match result.expect_err("one buffer is refused") {
            ImageError::Allocation { bytes } => bytes,
            err => panic!("request {refused}: {err}"),
        }
    });
    refusals.collect()
}

#[test]
fn a_refused_buffer_of_a_png_is_an_error() {
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, 1_000, 1_000);
    encoder.set_color(png::ColorType::Grayscale);
    encoder
        .write_header()
        .and_then(|mut writer| writer.write_image_data(&vec![0x55; LARGE]))
        .expect("a PNG");
    // The gray pixels, and the RGBA ones made of them.
    assert_eq!(
        refused_sizes(RasterFormat::Png, &png),
        [1_000_000, 4_000_000]
    );
}

#[test]
fn a_refused_buffer_of_a_jpeg_is_an_error() {
    // Gray, with its tables and one byte of pixels: the decoder fills in the
    // rest.
    let mut jpeg = vec![0xFF, 0xD8, 0xFF, 0xDB, 0, 0x43, 0];
    jpeg.extend([1; 64]);
    jpeg.extend(b"\xff\xc0\0\x0b\x08\x03\xe8\x03\xe8\x01\x01\x11\0");
    for table in [0, 0x10] {
        jpeg.extend([0xFF, 0xC4, 0, 0x14, table, 1]);
        jpeg.extend([0; 16]);
    }
    jpeg.extend(b"\xff\xda\0\x08\x01\x01\0\0\x3f\0\0\xff\xd9");
    // The RGB pixels, and the RGBA ones made of them.
    assert_eq!(
        refused_sizes(RasterFormat::Jpeg, &jpeg),
        [3_000_000, 4_000_000]
    );
}

/// A WebP of 1,000 x 1,000 translucent pixels.
fn webp() -> Vec<u8> {
    let mut webp = Vec::new();
    let pixels = [10, 20, 30, 40].repeat(LARGE);
    image_webp::WebPEncoder::new(&mut webp)
        .encode(&pixels, 1_000, 1_000, image_webp::ColorType::Rgba8)
        .expect("a WebP");
    webp
}

#[test]
fn a_refused_buffer_of_a_webp_is_an_error() {
    let webp = webp();
    // The pixels are RGBA already.
    assert_eq!(refused_sizes(RasterFormat::Webp, &webp), [4_000_000]);
}

#[test]
fn a_webp_whose_buffer_is_refused_when_it_is_loaded_is_left_out() {
    let template = parse_template(
        "sections:\n  body:\n    type: flow\n    box: { x: 0, y: 0, w: 100, h: 100 }\n    \
         items:\n      - type: image\n        box: { w: 50, h: 50 }\n        \
         data: { key: pic }\n",
    )
    .expect("a template");
    let params = serde_json::json!({ "pic": "image" });
    let files = BTreeMap::from([("image".to_string(), webp())]);
    let (policy, limits) = (AssetPolicy::default(), ImageLimits::default());
    let load = || prepare_assets_injected(&template, &params, &policy, &limits, &files);
    let ((store, diags), requests) = counting(0, load);
    assert_eq!((store.is_empty(), diags.len(), requests), (false, 0, 1));

    let ((store, diags), _) = counting(1, load);
    assert!(store.is_empty());
    let messages: Vec<_> = diags.iter().map(ToString::to_string).collect();
    assert_eq!(
        messages,
        [
            "warning[invalid_image_data] asset `image`: the decoded image (4000000 bytes) could not \
          be allocated (at sections.body.items[0])"
        ]
    );
}
